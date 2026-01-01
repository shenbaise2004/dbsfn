"""
住院管理相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker
from ..schemas import AdmissionCreate, AdmissionResponse, CurrentUser, RoleType

router = APIRouter(prefix="/inpatient", tags=["住院管理"])


@router.get("/admissions", response_model=dict)
async def list_admissions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取住院列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if status:
        where_clauses.append("a.status = :status")
        params["status"] = status
    
    if department_id:
        where_clauses.append("a.department_id = :department_id")
        params["department_id"] = department_id
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            a.admission_id,
            a.admission_no,
            a.patient_id,
            p.patient_name,
            a.department_id,
            d.department_name,
            a.attending_doctor_id,
            s.staff_name as doctor_name,
            a.admitted_at,
            a.discharged_at,
            a.status,
            a.note,
            ba.bed_assignment_id,
            b.bed_no,
            w.ward_name
        FROM admission a
        JOIN patient p ON p.patient_id = a.patient_id
        JOIN department d ON d.department_id = a.department_id
        JOIN staff s ON s.staff_id = a.attending_doctor_id
        LEFT JOIN bed_assignment ba ON ba.admission_id = a.admission_id AND ba.end_at IS NULL
        LEFT JOIN bed b ON b.bed_id = ba.bed_id
        LEFT JOIN ward w ON w.ward_id = b.ward_id
        WHERE {where_clause}
        ORDER BY a.admitted_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    admissions = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": admissions,
        "total": len(admissions),
        "page": page,
        "page_size": page_size
    }


@router.get("/current", response_model=dict)
async def get_current_inpatients(
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("admission", "SELECT"))
):
    """获取在院患者列表"""
    where_clauses = ["a.status = 'ADMITTED'"]
    params = {}
    
    if department_id:
        where_clauses.append("a.department_id = :department_id")
        params["department_id"] = department_id
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            a.admission_id,
            a.admission_no,
            a.patient_id,
            p.patient_name,
            p.gender,
            a.department_id,
            d.department_name,
            a.attending_doctor_id,
            s.staff_name as doctor_name,
            a.admitted_at,
            a.note,
            b.bed_id,
            b.bed_no,
            w.ward_id,
            w.ward_name
        FROM admission a
        JOIN patient p ON p.patient_id = a.patient_id
        JOIN department d ON d.department_id = a.department_id
        JOIN staff s ON s.staff_id = a.attending_doctor_id
        LEFT JOIN bed_assignment ba ON ba.admission_id = a.admission_id AND ba.end_at IS NULL
        LEFT JOIN bed b ON b.bed_id = ba.bed_id
        LEFT JOIN ward w ON w.ward_id = b.ward_id
        WHERE {where_clause}
        ORDER BY w.ward_name, b.bed_no
    """)
    
    result = db.execute(query, params)
    inpatients = [dict(row._mapping) for row in result.fetchall()]
    
    return {"items": inpatients, "total": len(inpatients)}


@router.post("/admit", response_model=dict)
async def admit_patient(
    admission: AdmissionCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("admission", "INSERT"))
):
    """
    办理入院
    
    调用存储过程 sp_inpatient_admit
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_inpatient_admit",
            [
                admission.patient_id,
                admission.department_id,
                admission.attending_doctor_id,
                admission.ward_id,
                admission.bed_id,
                admission.note
            ],
            6  # 6个OUT参数
        )
        
        return {
            "success": True,
            "message": "入院办理成功",
            "data": {
                "encounter_id": result[0],
                "encounter_no": result[1],
                "admission_id": result[2],
                "admission_no": result[3],
                "bed_assignment_id": result[4],
                "assigned_bed_id": result[5]
            }
        }
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "no available bed" in error_msg.lower():
            raise HTTPException(status_code=400, detail="没有可用床位")
        raise HTTPException(status_code=400, detail=f"入院办理失败: {error_msg}")


@router.post("/discharge/{admission_id}", response_model=dict)
async def discharge_patient(
    admission_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("admission", "UPDATE"))
):
    """
    办理出院
    
    调用存储过程 sp_inpatient_discharge
    """
    try:
        call_procedure_with_cursor(
            db,
            "sp_inpatient_discharge",
            [admission_id],
            0
        )
        
        return {"success": True, "message": "出院办理成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"出院办理失败: {str(e)}")


# ==================== 床位管理 ====================

@router.get("/beds", response_model=dict)
async def list_beds(
    ward_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("bed", "SELECT"))
):
    """获取床位列表"""
    where_clauses = ["1=1"]
    params = {}
    
    if ward_id:
        where_clauses.append("b.ward_id = :ward_id")
        params["ward_id"] = ward_id
    
    if status:
        where_clauses.append("b.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            b.bed_id,
            b.bed_no,
            b.status as bed_status,
            w.ward_id,
            w.ward_name,
            d.department_id,
            d.department_name,
            ba.bed_assignment_id,
            a.admission_id,
            a.admission_no,
            p.patient_id,
            p.patient_name,
            a.status as admission_status
        FROM bed b
        JOIN ward w ON w.ward_id = b.ward_id
        JOIN department d ON d.department_id = w.department_id
        LEFT JOIN bed_assignment ba ON ba.bed_id = b.bed_id AND ba.end_at IS NULL
        LEFT JOIN admission a ON a.admission_id = ba.admission_id
        LEFT JOIN patient p ON p.patient_id = a.patient_id
        WHERE {where_clause}
        ORDER BY w.ward_name, b.bed_no
    """)
    
    result = db.execute(query, params)
    beds = [dict(row._mapping) for row in result.fetchall()]
    
    return {"items": beds, "total": len(beds)}


@router.get("/wards", response_model=dict)
async def list_wards(
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取病区列表"""
    where_clauses = ["w.is_active = 1"]
    params = {}
    
    if department_id:
        where_clauses.append("w.department_id = :department_id")
        params["department_id"] = department_id
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            w.ward_id,
            w.ward_code,
            w.ward_name,
            w.department_id,
            d.department_name,
            (SELECT COUNT(*) FROM bed b WHERE b.ward_id = w.ward_id) as total_beds,
            (SELECT COUNT(*) FROM bed b WHERE b.ward_id = w.ward_id AND b.status = 'AVAILABLE' 
             AND NOT EXISTS (SELECT 1 FROM bed_assignment ba WHERE ba.bed_id = b.bed_id AND ba.end_at IS NULL)) as available_beds
        FROM ward w
        JOIN department d ON d.department_id = w.department_id
        WHERE {where_clause}
        ORDER BY w.ward_name
    """)
    
    result = db.execute(query, params)
    wards = [dict(row._mapping) for row in result.fetchall()]
    
    return {"items": wards, "total": len(wards)}


@router.post("/transfer-bed", response_model=dict)
async def transfer_bed(
    admission_id: int,
    new_bed_id: int,
    note: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("bed_assignment", "INSERT"))
):
    """
    床位转换
    
    调用存储过程 sp_bed_assignment_transfer
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_bed_assignment_transfer",
            [admission_id, new_bed_id, note],
            1  # o_new_bed_assignment_id
        )
        
        return {
            "success": True,
            "message": "床位转换成功",
            "data": {
                "new_bed_assignment_id": result[0]
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"床位转换失败: {str(e)}")
