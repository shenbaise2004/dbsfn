"""
认证和授权模块
包含JWT令牌生成、验证和角色权限管理
"""
from datetime import datetime, timedelta
from typing import Optional, Dict, List, Set
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import text
from .database import get_db
from .config import get_settings
from .schemas import RoleType, CurrentUser

settings = get_settings()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()


# ==================== 角色权限定义 ====================

# 定义每个角色可以访问的表和操作权限
ROLE_PERMISSIONS: Dict[RoleType, Dict[str, Set[str]]] = {
    RoleType.ADMIN: {
        # 管理员拥有所有权限
        "*": {"SELECT", "INSERT", "UPDATE", "DELETE"}
    },
    RoleType.RECEPTION: {
        "patient": {"SELECT", "INSERT", "UPDATE"},
        "registration": {"SELECT", "INSERT", "UPDATE"},
        "doctor_schedule": {"SELECT"},
        "department": {"SELECT"},
        "staff": {"SELECT"},
        "encounter": {"SELECT"},
        "v_schedule_public": {"SELECT"},
        "v_patient_public": {"SELECT"},
        "v_patient_reception": {"SELECT"},
        "v_registration_detail": {"SELECT"},
    },
    RoleType.DOCTOR: {
        "patient": {"SELECT"},
        "encounter": {"SELECT", "INSERT", "UPDATE"},
        "diagnosis": {"SELECT", "INSERT", "UPDATE"},
        "prescription": {"SELECT", "INSERT", "UPDATE"},
        "prescription_item": {"SELECT", "INSERT", "UPDATE"},
        "lab_order": {"SELECT", "INSERT", "UPDATE"},
        "lab_order_item": {"SELECT", "INSERT", "UPDATE"},
        "drug": {"SELECT"},
        "lab_test": {"SELECT"},
        "doctor_schedule": {"SELECT"},
        "department": {"SELECT"},
        "staff": {"SELECT"},
        "registration": {"SELECT"},
        "v_patient_clinical": {"SELECT"},
        "v_encounter_detail": {"SELECT"},
        "v_prescription_detail": {"SELECT"},
        "v_lab_result_detail": {"SELECT"},
    },
    RoleType.NURSE: {
        "patient": {"SELECT"},
        "admission": {"SELECT", "INSERT", "UPDATE"},
        "bed_assignment": {"SELECT", "INSERT", "UPDATE"},
        "bed": {"SELECT"},
        "ward": {"SELECT"},
        "department": {"SELECT"},
        "staff": {"SELECT"},
        "encounter": {"SELECT"},
        "v_inpatient_current": {"SELECT"},
        "v_bed_occupancy": {"SELECT"},
    },
    RoleType.PHARMACIST: {
        "drug": {"SELECT", "INSERT", "UPDATE"},
        "prescription": {"SELECT", "UPDATE"},
        "prescription_item": {"SELECT"},
        "dispense": {"SELECT", "INSERT", "UPDATE"},
        "patient": {"SELECT"},
        "encounter": {"SELECT"},
        "v_pharmacy_dispense_queue": {"SELECT"},
        "v_pharmacy_dispense_detail": {"SELECT"},
    },
    RoleType.LAB_TECH: {
        "lab_order": {"SELECT", "UPDATE"},
        "lab_order_item": {"SELECT"},
        "lab_result": {"SELECT", "INSERT", "UPDATE"},
        "lab_test": {"SELECT"},
        "patient": {"SELECT"},
        "encounter": {"SELECT"},
        "v_lab_worklist": {"SELECT"},
        "v_lab_result_detail": {"SELECT"},
    },
    RoleType.CASHIER: {
        "charge": {"SELECT", "INSERT", "UPDATE"},
        "charge_catalog": {"SELECT"},
        "invoice": {"SELECT", "INSERT", "UPDATE"},
        "invoice_line": {"SELECT", "INSERT", "UPDATE"},
        "payment": {"SELECT", "INSERT", "UPDATE"},
        "refund": {"SELECT", "INSERT", "UPDATE"},
        "patient": {"SELECT"},
        "encounter": {"SELECT"},
        "v_invoice_summary": {"SELECT"},
        "v_invoice_detail": {"SELECT"},
        "v_charge_detail": {"SELECT"},
        "v_payment_refund_detail": {"SELECT"},
    },
    RoleType.PATIENT: {
        # 患者只能查看自己的信息（通过视图限制行级权限）
        "v_current_patient": {"SELECT"},
        "v_patient_my_encounters": {"SELECT"},
        "v_patient_my_prescriptions": {"SELECT"},
        "v_patient_my_lab_results": {"SELECT"},
        "v_patient_my_invoices": {"SELECT"},
        "v_patient_my_invoice_details": {"SELECT"},
        "v_schedule_public": {"SELECT"},
    },
}

# 只读字段定义（这些字段不允许通过API修改）
READONLY_FIELDS: Dict[str, Set[str]] = {
    "patient": {"patient_id", "patient_no", "created_at", "created_by"},
    "staff": {"staff_id", "staff_no", "created_at", "created_by"},
    "department": {"department_id", "created_at", "created_by"},
    "registration": {"registration_id", "registration_no", "registered_at", "created_at", "created_by"},
    "encounter": {"encounter_id", "encounter_no", "started_at", "created_at", "created_by"},
    "prescription": {"prescription_id", "prescription_no", "issued_at", "total_amount", "created_at", "created_by"},
    "invoice": {"invoice_id", "invoice_no", "issued_at", "total_amount", "paid_amount", "created_at", "created_by"},
    "payment": {"payment_id", "payment_no", "paid_at", "created_at", "created_by"},
    "refund": {"refund_id", "refund_no", "refunded_at", "created_at", "created_by"},
}


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """验证密码"""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """生成密码哈希"""
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """创建JWT访问令牌"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> dict:
    """解码JWT令牌"""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="无效的认证令牌",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> CurrentUser:
    """获取当前登录用户"""
    token = credentials.credentials
    payload = decode_token(token)
    
    username = payload.get("sub")
    role = payload.get("role")
    user_id = payload.get("user_id")
    staff_id = payload.get("staff_id")
    patient_id = payload.get("patient_id")
    display_name = payload.get("display_name", username)
    
    if username is None or role is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="无效的认证令牌",
        )
    
    return CurrentUser(
        user_id=user_id,
        username=username,
        role=RoleType(role),
        staff_id=staff_id,
        patient_id=patient_id,
        display_name=display_name
    )


def check_permission(role: RoleType, table: str, operation: str) -> bool:
    """检查角色是否有权限执行某表的某操作"""
    permissions = ROLE_PERMISSIONS.get(role, {})
    
    # 管理员拥有所有权限
    if "*" in permissions:
        return operation in permissions["*"]
    
    # 检查特定表权限
    if table in permissions:
        return operation in permissions[table]
    
    return False


def get_readonly_fields(table: str) -> Set[str]:
    """获取表的只读字段"""
    return READONLY_FIELDS.get(table, set())


def check_readonly_violation(table: str, update_data: dict) -> List[str]:
    """检查更新数据是否包含只读字段"""
    readonly = get_readonly_fields(table)
    violations = []
    for field in update_data.keys():
        if field in readonly:
            violations.append(field)
    return violations


class PermissionChecker:
    """权限检查依赖类"""
    
    def __init__(self, table: str, operation: str):
        self.table = table
        self.operation = operation
    
    def __call__(self, current_user: CurrentUser = Depends(get_current_user)):
        if not check_permission(current_user.role, self.table, self.operation):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"权限不足：{current_user.role.value} 角色无法对 {self.table} 执行 {self.operation} 操作"
            )
        return current_user


def require_admin(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """要求管理员权限"""
    if current_user.role != RoleType.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="需要管理员权限"
        )
    return current_user


def require_roles(*roles: RoleType):
    """要求特定角色"""
    def checker(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"需要以下角色之一: {', '.join([r.value for r in roles])}"
            )
        return current_user
    return checker
