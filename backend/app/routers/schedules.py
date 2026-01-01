"""
排班和挂号相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from datetime import date
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker
from ..schemas import (
    ScheduleCreate, ScheduleUpdate, ScheduleResponse,
    RegistrationCreate, RegistrationResponse,
    CurrentUser, RoleType
)

router = APIRouter(prefix="/schedules", tags=["排班管理"])


@router.get("/", response_model=dict)
async def list_schedules(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    department_id: Optional[int] = None,
    doctor_id: Optional[int] = None,
    schedule_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取排班列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["s.is_active = 1"]
    params = {"offset": offset, "limit": page_size}
    
    if department_id:
        where_clauses.append("s.department_id = :department_id")
        params["department_id"] = department_id
    
    if doctor_id:
        where_clauses.append("s.doctor_id = :doctor_id")
        params["doctor_id"] = doctor_id
    
    if schedule_date:
        where_clauses.append("s.schedule_date = :schedule_date")
        params["schedule_date"] = schedule_date
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            s.schedule_id,
            s.doctor_id,
            st.staff_name as doctor_name,
            s.department_id,
            d.department_name,
            s.schedule_date,
            s.start_time,
            s.end_time,
            s.quota,
            s.registration_fee,
            s.is_active,
            (SELECT COUNT(*) FROM registration r 
             WHERE r.schedule_id = s.schedule_id AND r.status IN ('CONFIRMED','COMPLETED')) as used_quota
        FROM doctor_schedule s
        JOIN staff st ON st.staff_id = s.doctor_id
        JOIN department d ON d.department_id = s.department_id
        WHERE {where_clause}
        ORDER BY s.schedule_date DESC, s.start_time
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    schedules = [dict(row._mapping) for row in result.fetchall()]
    
    # 获取总数
    count_query = text(f"""
        SELECT COUNT(*) as cnt FROM doctor_schedule s WHERE {where_clause}
    """)
    count_result = db.execute(count_query, params)
    total = count_result.fetchone().cnt
    
    return {
        "items": schedules,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.post("/", response_model=dict)
async def create_schedule(
    schedule: ScheduleCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("doctor_schedule", "INSERT"))
):
    """创建排班"""
    try:
        result = db.execute(
            text("""
                INSERT INTO doctor_schedule 
                (doctor_id, department_id, schedule_date, start_time, end_time, quota, registration_fee, is_active)
                VALUES (:doctor_id, :department_id, :schedule_date, :start_time, :end_time, :quota, :registration_fee, :is_active)
            """),
            {
                "doctor_id": schedule.doctor_id,
                "department_id": schedule.department_id,
                "schedule_date": schedule.schedule_date,
                "start_time": schedule.start_time,
                "end_time": schedule.end_time,
                "quota": schedule.quota,
                "registration_fee": float(schedule.registration_fee),
                "is_active": schedule.is_active
            }
        )
        db.commit()
        return {"success": True, "message": "排班创建成功", "schedule_id": result.lastrowid}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"创建失败: {str(e)}")


@router.put("/{schedule_id}", response_model=dict)
async def update_schedule(
    schedule_id: int,
    schedule: ScheduleUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("doctor_schedule", "UPDATE"))
):
    """更新排班"""
    update_data = schedule.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="没有要更新的数据")
    
    set_clauses = []
    params = {"id": schedule_id}
    for key, value in update_data.items():
        set_clauses.append(f"{key} = :{key}")
        params[key] = float(value) if key == "registration_fee" else value
    
    query = text(f"UPDATE doctor_schedule SET {', '.join(set_clauses)} WHERE schedule_id = :id")
    
    try:
        db.execute(query, params)
        db.commit()
        return {"success": True, "message": "排班更新成功"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"更新失败: {str(e)}")


# ==================== 挂号路由 ====================

# 挂号使用 /schedules/registrations 作为路径
@router.get("/registrations", response_model=dict)
async def list_registrations(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    patient_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取挂号列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    # 患者只能看自己的挂号
    if current_user.role == RoleType.PATIENT:
        where_clauses.append("r.patient_id = (SELECT patient_id FROM user_account WHERE user_account_id = :user_id)")
        params["user_id"] = current_user.user_id
    elif patient_id:
        where_clauses.append("r.patient_id = :patient_id")
        params["patient_id"] = patient_id
    
    if status:
        where_clauses.append("r.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            r.registration_id,
            r.registration_no,
            r.patient_id,
            p.patient_name,
            r.schedule_id,
            s.schedule_date,
            s.start_time,
            s.end_time,
            st.staff_name as doctor_name,
            d.department_name,
            r.registered_at,
            r.status,
            r.chief_complaint
        FROM registration r
        JOIN patient p ON p.patient_id = r.patient_id
        JOIN doctor_schedule s ON s.schedule_id = r.schedule_id
        JOIN staff st ON st.staff_id = s.doctor_id
        JOIN department d ON d.department_id = s.department_id
        WHERE {where_clause}
        ORDER BY r.registered_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    registrations = [dict(row._mapping) for row in result.fetchall()]
    
    count_query = text(f"SELECT COUNT(*) as cnt FROM registration r WHERE {where_clause}")
    count_result = db.execute(count_query, params)
    total = count_result.fetchone().cnt
    
    return {
        "items": registrations,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.post("/register", response_model=dict)
async def create_registration(
    registration: RegistrationCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("registration", "INSERT"))
):
    """
    创建挂号
    
    调用存储过程 sp_outpatient_register
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_outpatient_register",
            [
                registration.patient_id,
                registration.schedule_id,
                registration.chief_complaint
            ],
            5  # 5个OUT参数
        )
        
        return {
            "success": True,
            "message": "挂号成功",
            "data": {
                "registration_id": result[0],
                "registration_no": result[1],
                "encounter_id": result[2],
                "encounter_no": result[3],
                "charge_id": result[4]
            }
        }
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "quota exceeded" in error_msg.lower():
            raise HTTPException(status_code=400, detail="号源已满")
        raise HTTPException(status_code=400, detail=f"挂号失败: {error_msg}")


@router.post("/registrations/{registration_id}/cancel", response_model=dict)
async def cancel_registration(
    registration_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("registration", "UPDATE"))
):
    """取消挂号"""
    try:
        db.execute(
            text("UPDATE registration SET status = 'CANCELLED' WHERE registration_id = :id AND status = 'CONFIRMED'"),
            {"id": registration_id}
        )
        db.commit()
        return {"success": True, "message": "挂号已取消"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"取消失败: {str(e)}")
