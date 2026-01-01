"""
处方和药品相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker
from ..schemas import (
    DrugCreate, DrugUpdate, DrugResponse,
    PrescriptionCreate, PrescriptionResponse,
    CurrentUser, RoleType
)

router = APIRouter(prefix="/prescriptions", tags=["处方管理"])


# ==================== 药品管理 ====================

@router.get("/drugs", response_model=dict)
async def list_drugs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取药品列表"""
    offset = (page - 1) * page_size
    
    where_clause = "is_active = 1"
    params = {"offset": offset, "limit": page_size}
    
    if search:
        where_clause += " AND (drug_name LIKE :search OR drug_code LIKE :search)"
        params["search"] = f"%{search}%"
    
    query = text(f"""
        SELECT * FROM drug
        WHERE {where_clause}
        ORDER BY drug_id DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    drugs = [dict(row._mapping) for row in result.fetchall()]
    
    count_query = text(f"SELECT COUNT(*) as cnt FROM drug WHERE {where_clause}")
    count_result = db.execute(count_query, params)
    total = count_result.fetchone().cnt
    
    return {
        "items": drugs,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.post("/drugs", response_model=dict)
async def create_drug(
    drug: DrugCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("drug", "INSERT"))
):
    """创建药品"""
    try:
        result = db.execute(
            text("""
                INSERT INTO drug 
                (drug_code, drug_name, specification, dosage_form, unit, manufacturer, unit_price, is_active)
                VALUES (:drug_code, :drug_name, :specification, :dosage_form, :unit, :manufacturer, :unit_price, :is_active)
            """),
            {
                "drug_code": drug.drug_code,
                "drug_name": drug.drug_name,
                "specification": drug.specification,
                "dosage_form": drug.dosage_form,
                "unit": drug.unit,
                "manufacturer": drug.manufacturer,
                "unit_price": float(drug.unit_price),
                "is_active": drug.is_active
            }
        )
        db.commit()
        return {"success": True, "message": "药品创建成功", "drug_id": result.lastrowid}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"创建失败: {str(e)}")


@router.put("/drugs/{drug_id}", response_model=dict)
async def update_drug(
    drug_id: int,
    drug: DrugUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("drug", "UPDATE"))
):
    """更新药品"""
    update_data = drug.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="没有要更新的数据")
    
    set_clauses = []
    params = {"id": drug_id}
    for key, value in update_data.items():
        set_clauses.append(f"{key} = :{key}")
        params[key] = float(value) if key == "unit_price" else value
    
    query = text(f"UPDATE drug SET {', '.join(set_clauses)} WHERE drug_id = :id")
    
    try:
        db.execute(query, params)
        db.commit()
        return {"success": True, "message": "药品更新成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"更新失败: {str(e)}")


# ==================== 处方管理 ====================


@router.get("/", response_model=dict)
async def list_prescriptions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    encounter_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取处方列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if current_user.role == RoleType.PATIENT:
        where_clauses.append("""
            e.patient_id = (SELECT patient_id FROM user_account WHERE user_account_id = :user_id)
        """)
        params["user_id"] = current_user.user_id
    elif current_user.role == RoleType.DOCTOR and current_user.staff_id:
        where_clauses.append("pr.doctor_id = :staff_id")
        params["staff_id"] = current_user.staff_id
    
    if encounter_id:
        where_clauses.append("pr.encounter_id = :encounter_id")
        params["encounter_id"] = encounter_id
    
    if status:
        where_clauses.append("pr.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            pr.prescription_id,
            pr.prescription_no,
            pr.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            pr.doctor_id,
            s.staff_name as doctor_name,
            pr.issued_at,
            pr.status,
            pr.total_amount,
            pr.note
        FROM prescription pr
        JOIN encounter e ON e.encounter_id = pr.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN staff s ON s.staff_id = pr.doctor_id
        WHERE {where_clause}
        ORDER BY pr.issued_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    prescriptions = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": prescriptions,
        "total": len(prescriptions),
        "page": page,
        "page_size": page_size
    }


@router.get("/{prescription_id}", response_model=dict)
async def get_prescription(
    prescription_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取处方详情（包含明细）"""
    # 获取处方主信息
    query = text("""
        SELECT 
            pr.prescription_id,
            pr.prescription_no,
            pr.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            pr.doctor_id,
            s.staff_name as doctor_name,
            pr.issued_at,
            pr.status,
            pr.total_amount,
            pr.note
        FROM prescription pr
        JOIN encounter e ON e.encounter_id = pr.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN staff s ON s.staff_id = pr.doctor_id
        WHERE pr.prescription_id = :id
    """)
    
    result = db.execute(query, {"id": prescription_id})
    prescription = result.fetchone()
    
    if not prescription:
        raise HTTPException(status_code=404, detail="处方不存在")
    
    # 获取处方明细
    items_query = text("""
        SELECT 
            pi.prescription_item_id,
            pi.drug_id,
            d.drug_code,
            d.drug_name,
            d.specification,
            d.unit,
            pi.quantity,
            pi.unit_price,
            pi.amount,
            pi.usage_instructions,
            pi.frequency,
            pi.days
        FROM prescription_item pi
        JOIN drug d ON d.drug_id = pi.drug_id
        WHERE pi.prescription_id = :id
    """)
    
    items_result = db.execute(items_query, {"id": prescription_id})
    items = [dict(row._mapping) for row in items_result.fetchall()]
    
    prescription_data = dict(prescription._mapping)
    prescription_data["items"] = items
    
    return prescription_data


@router.post("/", response_model=dict)
async def create_prescription(
    prescription: PrescriptionCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("prescription", "INSERT"))
):
    """
    创建处方
    
    调用存储过程 sp_prescription_create 和 sp_prescription_add_item
    """
    try:
        # 创建处方主单
        result = call_procedure_with_cursor(
            db,
            "sp_prescription_create",
            [prescription.encounter_id, prescription.doctor_id, "ISSUED", prescription.note],
            2  # o_prescription_id, o_prescription_no
        )
        
        prescription_id = result[0]
        prescription_no = result[1]
        
        # 添加处方明细
        for item in prescription.items:
            call_procedure_with_cursor(
                db,
                "sp_prescription_add_item",
                [
                    prescription_id,
                    item.drug_id,
                    float(item.quantity),
                    item.usage_instructions,
                    item.frequency,
                    item.days
                ],
                1  # o_prescription_item_id
            )
        
        return {
            "success": True,
            "message": "处方创建成功",
            "data": {
                "prescription_id": prescription_id,
                "prescription_no": prescription_no
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"创建处方失败: {str(e)}")


# ==================== 发药管理 ====================


@router.get("/dispense/queue", response_model=dict)
async def get_dispense_queue(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("prescription", "SELECT"))
):
    """获取待发药队列"""
    query = text("""
        SELECT 
            pr.prescription_id,
            pr.prescription_no,
            pr.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            pr.doctor_id,
            s.staff_name as doctor_name,
            pr.issued_at,
            pr.status,
            pr.total_amount
        FROM prescription pr
        JOIN encounter e ON e.encounter_id = pr.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN staff s ON s.staff_id = pr.doctor_id
        LEFT JOIN dispense dp ON dp.prescription_id = pr.prescription_id AND dp.status = 'DISPENSED'
        WHERE pr.status = 'ISSUED' AND dp.dispense_id IS NULL
        ORDER BY pr.issued_at
    """)
    
    result = db.execute(query)
    queue = [dict(row._mapping) for row in result.fetchall()]
    
    return {"items": queue, "total": len(queue)}


@router.post("/{prescription_id}/dispense", response_model=dict)
async def dispense_prescription(
    prescription_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("dispense", "INSERT"))
):
    """
    发药
    
    调用存储过程 sp_dispense_prescription
    """
    try:
        pharmacist_id = current_user.staff_id
        if not pharmacist_id:
            raise HTTPException(status_code=400, detail="当前用户不是员工")
        
        result = call_procedure_with_cursor(
            db,
            "sp_dispense_prescription",
            [prescription_id, pharmacist_id],
            2  # o_dispense_id, o_charge_id
        )
        
        return {
            "success": True,
            "message": "发药成功",
            "data": {
                "dispense_id": result[0],
                "charge_id": result[1]
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"发药失败: {str(e)}")
