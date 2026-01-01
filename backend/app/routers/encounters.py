"""
就诊和诊断相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from ..database import get_db
from ..auth import get_current_user, PermissionChecker
from ..schemas import (
    EncounterResponse, EncounterUpdate,
    DiagnosisCreate, DiagnosisResponse,
    CurrentUser, RoleType
)

router = APIRouter(prefix="/encounters", tags=["就诊管理"])


@router.get("/", response_model=dict)
async def list_encounters(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    patient_id: Optional[int] = None,
    doctor_id: Optional[int] = None,
    status: Optional[str] = None,
    encounter_type: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取就诊列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    # 根据角色过滤
    if current_user.role == RoleType.PATIENT:
        where_clauses.append("e.patient_id = (SELECT patient_id FROM user_account WHERE user_account_id = :user_id)")
        params["user_id"] = current_user.user_id
    elif current_user.role == RoleType.DOCTOR and current_user.staff_id:
        where_clauses.append("e.doctor_id = :staff_id")
        params["staff_id"] = current_user.staff_id
    
    if patient_id:
        where_clauses.append("e.patient_id = :patient_id")
        params["patient_id"] = patient_id
    
    if doctor_id:
        where_clauses.append("e.doctor_id = :doctor_id")
        params["doctor_id"] = doctor_id
    
    if status:
        where_clauses.append("e.status = :status")
        params["status"] = status
    
    if encounter_type:
        where_clauses.append("e.encounter_type = :encounter_type")
        params["encounter_type"] = encounter_type
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            e.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            e.department_id,
            d.department_name,
            e.doctor_id,
            s.staff_name as doctor_name,
            e.encounter_type,
            e.started_at,
            e.ended_at,
            e.status,
            e.note
        FROM encounter e
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN department d ON d.department_id = e.department_id
        JOIN staff s ON s.staff_id = e.doctor_id
        WHERE {where_clause}
        ORDER BY e.started_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    encounters = [dict(row._mapping) for row in result.fetchall()]
    
    count_query = text(f"SELECT COUNT(*) as cnt FROM encounter e WHERE {where_clause}")
    count_result = db.execute(count_query, params)
    total = count_result.fetchone().cnt
    
    return {
        "items": encounters,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.get("/{encounter_id}", response_model=dict)
async def get_encounter(
    encounter_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取就诊详情"""
    query = text("""
        SELECT 
            e.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            p.gender,
            p.birth_date,
            p.blood_type,
            p.allergy_history,
            e.department_id,
            d.department_name,
            e.doctor_id,
            s.staff_name as doctor_name,
            e.registration_id,
            e.encounter_type,
            e.started_at,
            e.ended_at,
            e.status,
            e.note
        FROM encounter e
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN department d ON d.department_id = e.department_id
        JOIN staff s ON s.staff_id = e.doctor_id
        WHERE e.encounter_id = :id
    """)
    
    result = db.execute(query, {"id": encounter_id})
    encounter = result.fetchone()
    
    if not encounter:
        raise HTTPException(status_code=404, detail="就诊记录不存在")
    
    return dict(encounter._mapping)


@router.put("/{encounter_id}", response_model=dict)
async def update_encounter(
    encounter_id: int,
    encounter: EncounterUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("encounter", "UPDATE"))
):
    """更新就诊信息"""
    update_data = encounter.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="没有要更新的数据")
    
    set_clauses = []
    params = {"id": encounter_id}
    for key, value in update_data.items():
        set_clauses.append(f"{key} = :{key}")
        params[key] = value
    
    query = text(f"UPDATE encounter SET {', '.join(set_clauses)} WHERE encounter_id = :id")
    
    try:
        db.execute(query, params)
        db.commit()
        return {"success": True, "message": "就诊信息更新成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"更新失败: {str(e)}")


@router.put("/{encounter_id}/close", response_model=dict)
async def close_encounter(
    encounter_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("encounter", "UPDATE"))
):
    """结束就诊"""
    try:
        db.execute(
            text("UPDATE encounter SET status = 'CLOSED', ended_at = NOW(3) WHERE encounter_id = :id AND status = 'OPEN'"),
            {"id": encounter_id}
        )
        db.commit()
        return {"success": True, "message": "就诊已结束"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"操作失败: {str(e)}")


@router.post("/{encounter_id}/finish", response_model=dict)
async def finish_encounter(
    encounter_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("encounter", "UPDATE"))
):
    """结束就诊（别名）"""
    try:
        db.execute(
            text("UPDATE encounter SET status = 'CLOSED', ended_at = NOW(3) WHERE encounter_id = :id AND status = 'OPEN'"),
            {"id": encounter_id}
        )
        db.commit()
        return {"success": True, "message": "就诊已结束"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"操作失败: {str(e)}")


# ==================== 诊断路由（嵌套在encounters下）====================


@router.get("/{encounter_id}/diagnoses", response_model=dict)
async def list_diagnoses(
    encounter_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取指定就诊的诊断列表"""
    query = text("""
        SELECT 
            dg.diagnosis_id,
            dg.encounter_id,
            dg.doctor_id,
            s.staff_name as doctor_name,
            dg.diagnosis_code,
            dg.diagnosis_name,
            dg.diagnosis_type,
            dg.diagnosed_at,
            dg.note
        FROM diagnosis dg
        JOIN staff s ON s.staff_id = dg.doctor_id
        WHERE dg.encounter_id = :encounter_id
        ORDER BY dg.diagnosis_type = 'PRIMARY' DESC, dg.diagnosed_at
    """)
    
    result = db.execute(query, {"encounter_id": encounter_id})
    diagnoses = [dict(row._mapping) for row in result.fetchall()]
    
    return {"diagnoses": diagnoses}


@router.post("/{encounter_id}/diagnoses", response_model=dict)
async def create_diagnosis(
    encounter_id: int,
    diagnosis: DiagnosisCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("diagnosis", "INSERT"))
):
    """创建诊断"""
    # 获取当前用户的staff_id作为doctor_id
    doctor_id = diagnosis.doctor_id or current_user.staff_id
    if not doctor_id:
        raise HTTPException(status_code=400, detail="无法确定诊断医生ID")
    
    try:
        result = db.execute(
            text("""
                INSERT INTO diagnosis 
                (encounter_id, doctor_id, diagnosis_code, diagnosis_name, diagnosis_type, note)
                VALUES (:encounter_id, :doctor_id, :diagnosis_code, :diagnosis_name, :diagnosis_type, :note)
            """),
            {
                "encounter_id": encounter_id,
                "doctor_id": doctor_id,
                "diagnosis_code": diagnosis.diagnosis_code,
                "diagnosis_name": diagnosis.diagnosis_name,
                "diagnosis_type": diagnosis.diagnosis_type or "SECONDARY",
                "note": diagnosis.note
            }
        )
        db.commit()
        return {"success": True, "message": "诊断创建成功", "diagnosis_id": result.lastrowid}
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "primary" in error_msg.lower():
            raise HTTPException(status_code=400, detail="每次就诊只能有一个主诊断")
        raise HTTPException(status_code=400, detail=f"创建失败: {error_msg}")


@router.delete("/diagnoses/{diagnosis_id}", response_model=dict)
async def delete_diagnosis(
    diagnosis_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("diagnosis", "DELETE"))
):
    """删除诊断"""
    try:
        db.execute(text("DELETE FROM diagnosis WHERE diagnosis_id = :id"), {"id": diagnosis_id})
        db.commit()
        return {"success": True, "message": "诊断已删除"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"删除失败: {str(e)}")
