"""
患者相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional, List
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker, check_readonly_violation
from ..schemas import (
    PatientCreate, PatientUpdate, PatientResponse, 
    CurrentUser, RoleType, ResponseBase
)

router = APIRouter(prefix="/patients", tags=["患者管理"])


@router.get("/", response_model=dict)
async def list_patients(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("patient", "SELECT"))
):
    """获取患者列表"""
    offset = (page - 1) * page_size
    
    # 根据角色选择不同的视图/查询
    if current_user.role == RoleType.PATIENT:
        # 患者只能看自己
        query = text("""
            SELECT p.* FROM patient p
            JOIN user_account ua ON ua.patient_id = p.patient_id
            WHERE ua.user_account_id = :user_id AND p.is_active = 1
        """)
        result = db.execute(query, {"user_id": current_user.user_id})
        patients = [dict(row._mapping) for row in result.fetchall()]
        return {"items": patients, "total": len(patients), "page": 1, "page_size": page_size}
    
    # 构建查询
    where_clause = "WHERE p.is_active = 1"
    params = {"offset": offset, "limit": page_size}
    
    if search:
        where_clause += " AND (p.patient_name LIKE :search OR p.patient_no LIKE :search OR p.phone LIKE :search)"
        params["search"] = f"%{search}%"
    
    # 根据角色选择视图
    if current_user.role in [RoleType.DOCTOR, RoleType.NURSE, RoleType.LAB_TECH]:
        # 临床视图
        query = text(f"""
            SELECT p.patient_id, p.patient_no, p.patient_name, p.gender, 
                   p.birth_date, p.phone, p.blood_type, p.allergy_history, p.is_active
            FROM patient p {where_clause}
            ORDER BY p.patient_id DESC
            LIMIT :limit OFFSET :offset
        """)
    else:
        # 完整信息
        query = text(f"""
            SELECT * FROM patient p {where_clause}
            ORDER BY p.patient_id DESC
            LIMIT :limit OFFSET :offset
        """)
    
    result = db.execute(query, params)
    patients = [dict(row._mapping) for row in result.fetchall()]
    
    # 获取总数
    count_query = text(f"SELECT COUNT(*) as cnt FROM patient p {where_clause}")
    count_result = db.execute(count_query, params)
    total = count_result.fetchone().cnt
    
    return {
        "items": patients,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size
    }


@router.get("/{patient_id}", response_model=dict)
async def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("patient", "SELECT"))
):
    """获取患者详情"""
    # 患者只能查看自己
    if current_user.role == RoleType.PATIENT:
        result = db.execute(
            text("""
                SELECT p.* FROM patient p
                JOIN user_account ua ON ua.patient_id = p.patient_id
                WHERE p.patient_id = :id AND ua.user_account_id = :user_id
            """),
            {"id": patient_id, "user_id": current_user.user_id}
        )
    else:
        result = db.execute(
            text("SELECT * FROM patient WHERE patient_id = :id"),
            {"id": patient_id}
        )
    
    patient = result.fetchone()
    if not patient:
        raise HTTPException(status_code=404, detail="患者不存在")
    
    return dict(patient._mapping)


@router.post("/", response_model=dict)
async def create_patient(
    patient: PatientCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("patient", "INSERT"))
):
    """
    创建患者
    
    调用存储过程 sp_patient_create
    """
    try:
        # 调用存储过程
        result = call_procedure_with_cursor(
            db,
            "sp_patient_create",
            [
                patient.patient_name,
                patient.gender,
                patient.birth_date,
                patient.id_card_no,
                patient.phone,
                patient.address,
                patient.emergency_contact_name,
                patient.emergency_contact_phone,
                patient.blood_type,
                patient.allergy_history
            ],
            2  # 2个OUT参数: o_patient_id, o_patient_no
        )
        
        return {
            "success": True,
            "message": "患者创建成功",
            "data": {
                "patient_id": result[0],
                "patient_no": result[1]
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"创建患者失败: {str(e)}")


@router.put("/{patient_id}", response_model=dict)
async def update_patient(
    patient_id: int,
    patient: PatientUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("patient", "UPDATE"))
):
    """更新患者信息"""
    # 检查只读字段
    update_data = patient.model_dump(exclude_unset=True)
    readonly_violations = check_readonly_violation("patient", update_data)
    if readonly_violations:
        return {
            "success": False,
            "message": f"以下字段为只读，无法修改: {', '.join(readonly_violations)}",
            "readonly_fields": readonly_violations
        }
    
    if not update_data:
        raise HTTPException(status_code=400, detail="没有要更新的数据")
    
    # 如果只更新联系信息，使用存储过程
    contact_fields = {"phone", "address", "emergency_contact_name", "emergency_contact_phone"}
    if set(update_data.keys()).issubset(contact_fields):
        try:
            call_procedure_with_cursor(
                db,
                "sp_patient_update_contact",
                [
                    patient_id,
                    update_data.get("phone"),
                    update_data.get("address"),
                    update_data.get("emergency_contact_name"),
                    update_data.get("emergency_contact_phone")
                ],
                0
            )
            return {"success": True, "message": "患者信息更新成功"}
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=400, detail=f"更新失败: {str(e)}")
    
    # 构建更新SQL
    set_clauses = []
    params = {"id": patient_id}
    for key, value in update_data.items():
        set_clauses.append(f"{key} = :{key}")
        params[key] = value
    
    query = text(f"UPDATE patient SET {', '.join(set_clauses)} WHERE patient_id = :id")
    
    try:
        db.execute(query, params)
        db.commit()
        return {"success": True, "message": "患者信息更新成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"更新失败: {str(e)}")


@router.delete("/{patient_id}", response_model=dict)
async def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("patient", "DELETE"))
):
    """删除患者（软删除）"""
    try:
        db.execute(
            text("UPDATE patient SET is_active = 0 WHERE patient_id = :id"),
            {"id": patient_id}
        )
        db.commit()
        return {"success": True, "message": "患者已停用"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"删除失败: {str(e)}")
