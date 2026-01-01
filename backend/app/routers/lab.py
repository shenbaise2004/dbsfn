"""
检验管理相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker
from ..schemas import (
    LabTestCreate, LabTestResponse,
    LabOrderCreate, LabOrderResponse,
    LabResultCreate, LabResultResponse,
    CurrentUser, RoleType
)

router = APIRouter(prefix="/lab", tags=["检验管理"])


# ==================== 检验项目目录 ====================

@router.get("/tests", response_model=dict)
async def list_lab_tests(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取检验项目列表"""
    offset = (page - 1) * page_size
    
    where_clause = "is_active = 1"
    params = {"offset": offset, "limit": page_size}
    
    if search:
        where_clause += " AND (test_name LIKE :search OR test_code LIKE :search)"
        params["search"] = f"%{search}%"
    
    if category:
        where_clause += " AND category = :category"
        params["category"] = category
    
    query = text(f"""
        SELECT * FROM lab_test
        WHERE {where_clause}
        ORDER BY test_name
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    tests = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": tests,
        "total": len(tests),
        "page": page,
        "page_size": page_size
    }


# ==================== 检验开单 ====================

@router.get("/orders", response_model=dict)
async def list_lab_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    encounter_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取检验单列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if current_user.role == RoleType.PATIENT:
        where_clauses.append("e.patient_id = (SELECT patient_id FROM user_account WHERE user_account_id = :user_id)")
        params["user_id"] = current_user.user_id
    
    if encounter_id:
        where_clauses.append("lo.encounter_id = :encounter_id")
        params["encounter_id"] = encounter_id
    
    if status:
        where_clauses.append("lo.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            lo.lab_order_id,
            lo.lab_order_no,
            lo.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            lo.doctor_id,
            s.staff_name as doctor_name,
            lo.ordered_at,
            lo.status,
            lo.total_amount,
            lo.note
        FROM lab_order lo
        JOIN encounter e ON e.encounter_id = lo.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN staff s ON s.staff_id = lo.doctor_id
        WHERE {where_clause}
        ORDER BY lo.ordered_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    orders = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": orders,
        "total": len(orders),
        "page": page,
        "page_size": page_size
    }


@router.get("/orders/{lab_order_id}", response_model=dict)
async def get_lab_order(
    lab_order_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取检验单详情（包含项目和结果）"""
    query = text("""
        SELECT 
            lo.lab_order_id,
            lo.lab_order_no,
            lo.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            lo.doctor_id,
            s.staff_name as doctor_name,
            lo.ordered_at,
            lo.status,
            lo.total_amount,
            lo.note
        FROM lab_order lo
        JOIN encounter e ON e.encounter_id = lo.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN staff s ON s.staff_id = lo.doctor_id
        WHERE lo.lab_order_id = :id
    """)
    
    result = db.execute(query, {"id": lab_order_id})
    order = result.fetchone()
    
    if not order:
        raise HTTPException(status_code=404, detail="检验单不存在")
    
    # 获取检验项目和结果
    items_query = text("""
        SELECT 
            li.lab_order_item_id,
            li.lab_test_id,
            lt.test_code,
            lt.test_name,
            lt.unit,
            lt.reference_range,
            li.quantity,
            li.unit_price,
            li.amount,
            lr.lab_result_id,
            lr.result_value,
            lr.result_text,
            lr.result_flag,
            lr.result_at,
            lr.technician_id,
            ts.staff_name as technician_name,
            lr.verified_by,
            vs.staff_name as verifier_name,
            lr.verified_at
        FROM lab_order_item li
        JOIN lab_test lt ON lt.lab_test_id = li.lab_test_id
        LEFT JOIN lab_result lr ON lr.lab_order_item_id = li.lab_order_item_id
        LEFT JOIN staff ts ON ts.staff_id = lr.technician_id
        LEFT JOIN staff vs ON vs.staff_id = lr.verified_by
        WHERE li.lab_order_id = :id
    """)
    
    items_result = db.execute(items_query, {"id": lab_order_id})
    items = [dict(row._mapping) for row in items_result.fetchall()]
    
    order_data = dict(order._mapping)
    order_data["items"] = items
    
    return order_data


@router.post("/orders", response_model=dict)
async def create_lab_order(
    order: LabOrderCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("lab_order", "INSERT"))
):
    """
    创建检验单
    
    调用存储过程 sp_lab_order_create 和 sp_lab_order_add_item
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_lab_order_create",
            [order.encounter_id, order.doctor_id, "ORDERED", order.note],
            2  # o_lab_order_id, o_lab_order_no
        )
        
        lab_order_id = result[0]
        lab_order_no = result[1]
        
        # 添加检验项目
        for item in order.items:
            call_procedure_with_cursor(
                db,
                "sp_lab_order_add_item",
                [lab_order_id, item.lab_test_id, item.quantity],
                1  # o_lab_order_item_id
            )
        
        return {
            "success": True,
            "message": "检验单创建成功",
            "data": {
                "lab_order_id": lab_order_id,
                "lab_order_no": lab_order_no
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"创建检验单失败: {str(e)}")


@router.post("/orders/{lab_order_id}/collect", response_model=dict)
async def mark_collected(
    lab_order_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("lab_order", "UPDATE"))
):
    """
    标记已采样
    
    调用存储过程 sp_lab_order_mark_collected
    """
    try:
        call_procedure_with_cursor(
            db,
            "sp_lab_order_mark_collected",
            [lab_order_id],
            0
        )
        
        return {"success": True, "message": "已标记为已采样"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"操作失败: {str(e)}")


# ==================== 检验结果 ====================

@router.get("/worklist", response_model=dict)
async def get_lab_worklist(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("lab_order", "SELECT"))
):
    """获取检验工作台（待处理项目）"""
    where_clauses = ["lo.status IN ('ORDERED', 'COLLECTED')"]
    params = {}
    
    if status:
        where_clauses.append("lo.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            lo.lab_order_id,
            lo.lab_order_no,
            lo.status as order_status,
            lo.ordered_at,
            e.encounter_no,
            p.patient_name,
            li.lab_order_item_id,
            lt.test_code,
            lt.test_name,
            lr.lab_result_id,
            lr.result_value,
            lr.result_flag
        FROM lab_order lo
        JOIN encounter e ON e.encounter_id = lo.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN lab_order_item li ON li.lab_order_id = lo.lab_order_id
        JOIN lab_test lt ON lt.lab_test_id = li.lab_test_id
        LEFT JOIN lab_result lr ON lr.lab_order_item_id = li.lab_order_item_id
        WHERE {where_clause}
        ORDER BY lo.ordered_at
    """)
    
    result = db.execute(query, params)
    items = [dict(row._mapping) for row in result.fetchall()]
    
    return {"items": items, "total": len(items)}


@router.post("/results", response_model=dict)
async def create_or_update_result(
    result_data: LabResultCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("lab_result", "INSERT"))
):
    """
    录入/更新检验结果
    
    调用存储过程 sp_lab_result_upsert
    """
    try:
        technician_id = result_data.technician_id or current_user.staff_id
        
        result = call_procedure_with_cursor(
            db,
            "sp_lab_result_upsert",
            [
                result_data.lab_order_item_id,
                result_data.result_value,
                result_data.result_text,
                result_data.result_flag,
                technician_id
            ],
            1  # o_lab_result_id
        )
        
        return {
            "success": True,
            "message": "结果录入成功",
            "data": {
                "lab_result_id": result[0]
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"录入失败: {str(e)}")


@router.post("/results/{lab_result_id}/verify", response_model=dict)
async def verify_result(
    lab_result_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("lab_result", "UPDATE"))
):
    """
    审核检验结果
    
    调用存储过程 sp_lab_result_verify
    """
    try:
        verifier_id = current_user.staff_id
        if not verifier_id:
            raise HTTPException(status_code=400, detail="当前用户不是员工")
        
        call_procedure_with_cursor(
            db,
            "sp_lab_result_verify",
            [lab_result_id, verifier_id],
            0
        )
        
        return {"success": True, "message": "审核成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"审核失败: {str(e)}")
