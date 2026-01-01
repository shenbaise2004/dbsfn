"""
Pydantic 数据模式定义
用于API请求/响应数据验证
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import date, datetime, time
from decimal import Decimal
from enum import Enum


# ==================== 通用响应模式 ====================

class ResponseBase(BaseModel):
    """通用响应基类"""
    success: bool = True
    message: str = "操作成功"
    data: Optional[Any] = None


class PaginatedResponse(BaseModel):
    """分页响应"""
    items: List[Any]
    total: int
    page: int
    page_size: int
    total_pages: int


# ==================== 用户认证相关 ====================

class RoleType(str, Enum):
    """角色类型"""
    ADMIN = "admin"
    DOCTOR = "doctor"
    NURSE = "nurse"
    PHARMACIST = "pharmacist"
    LAB_TECH = "lab_tech"
    CASHIER = "cashier"
    RECEPTION = "reception"
    PATIENT = "patient"


class LoginRequest(BaseModel):
    """登录请求"""
    username: str
    password: str
    role: RoleType


class LoginResponse(BaseModel):
    """登录响应"""
    access_token: str
    token_type: str = "bearer"
    role: RoleType
    user_id: int
    username: str
    display_name: str


class CurrentUser(BaseModel):
    """当前用户信息"""
    user_id: int
    username: str
    role: RoleType
    staff_id: Optional[int] = None
    patient_id: Optional[int] = None
    display_name: str


# ==================== 部门相关 ====================

class DepartmentBase(BaseModel):
    department_code: str
    department_name: str
    parent_department_id: Optional[int] = None
    is_active: bool = True


class DepartmentCreate(DepartmentBase):
    pass


class DepartmentUpdate(BaseModel):
    department_code: Optional[str] = None
    department_name: Optional[str] = None
    parent_department_id: Optional[int] = None
    is_active: Optional[bool] = None


class DepartmentResponse(DepartmentBase):
    department_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


# ==================== 员工相关 ====================

class StaffBase(BaseModel):
    staff_no: str
    staff_name: str
    gender: Optional[str] = "U"
    phone: Optional[str] = None
    email: Optional[str] = None
    id_card_no: Optional[str] = None
    title: Optional[str] = None
    hire_date: Optional[date] = None
    is_active: bool = True


class StaffCreate(StaffBase):
    pass


class StaffUpdate(BaseModel):
    staff_name: Optional[str] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    title: Optional[str] = None
    is_active: Optional[bool] = None


class StaffResponse(StaffBase):
    staff_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


# ==================== 患者相关 ====================

class PatientBase(BaseModel):
    patient_name: str
    gender: Optional[str] = "U"
    birth_date: Optional[date] = None
    id_card_no: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    blood_type: Optional[str] = "U"
    allergy_history: Optional[str] = None


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    patient_name: Optional[str] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    allergy_history: Optional[str] = None


class PatientResponse(PatientBase):
    patient_id: int
    patient_no: str
    is_active: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


# ==================== 排班相关 ====================

class ScheduleBase(BaseModel):
    doctor_id: int
    department_id: int
    schedule_date: date
    start_time: time
    end_time: time
    quota: int
    registration_fee: Decimal = Decimal("0.00")
    is_active: bool = True


class ScheduleCreate(ScheduleBase):
    pass


class ScheduleUpdate(BaseModel):
    quota: Optional[int] = None
    registration_fee: Optional[Decimal] = None
    is_active: Optional[bool] = None


class ScheduleResponse(BaseModel):
    schedule_id: int
    doctor_id: int
    doctor_name: Optional[str] = None
    department_id: int
    department_name: Optional[str] = None
    schedule_date: date
    start_time: time
    end_time: time
    quota: int
    registration_fee: Decimal
    is_active: bool
    
    class Config:
        from_attributes = True


# ==================== 挂号相关 ====================

class RegistrationCreate(BaseModel):
    patient_id: int
    schedule_id: int
    chief_complaint: Optional[str] = None


class RegistrationResponse(BaseModel):
    registration_id: int
    registration_no: str
    patient_id: int
    patient_name: Optional[str] = None
    schedule_id: int
    registered_at: Optional[datetime] = None
    status: str
    chief_complaint: Optional[str] = None
    
    class Config:
        from_attributes = True


# ==================== 就诊相关 ====================

class EncounterResponse(BaseModel):
    encounter_id: int
    encounter_no: str
    patient_id: int
    patient_name: Optional[str] = None
    department_id: int
    department_name: Optional[str] = None
    doctor_id: int
    doctor_name: Optional[str] = None
    encounter_type: str
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    status: str
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


class EncounterUpdate(BaseModel):
    status: Optional[str] = None
    note: Optional[str] = None
    ended_at: Optional[datetime] = None


# ==================== 诊断相关 ====================

class DiagnosisCreate(BaseModel):
    doctor_id: Optional[int] = None  # 可从当前用户获取
    diagnosis_code: Optional[str] = None
    diagnosis_name: str
    diagnosis_type: Optional[str] = "SECONDARY"
    note: Optional[str] = None


class DiagnosisResponse(BaseModel):
    diagnosis_id: int
    encounter_id: int
    doctor_id: int
    diagnosis_code: Optional[str] = None
    diagnosis_name: str
    diagnosis_type: str
    diagnosed_at: Optional[datetime] = None
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


# ==================== 药品相关 ====================

class DrugBase(BaseModel):
    drug_code: str
    drug_name: str
    specification: Optional[str] = None
    dosage_form: Optional[str] = None
    unit: str
    manufacturer: Optional[str] = None
    unit_price: Decimal = Decimal("0.00")
    is_active: bool = True


class DrugCreate(DrugBase):
    pass


class DrugUpdate(BaseModel):
    drug_name: Optional[str] = None
    specification: Optional[str] = None
    unit_price: Optional[Decimal] = None
    is_active: Optional[bool] = None


class DrugResponse(DrugBase):
    drug_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


# ==================== 处方相关 ====================

class PrescriptionItemCreate(BaseModel):
    drug_id: int
    quantity: Decimal
    usage_instructions: Optional[str] = None
    frequency: Optional[str] = None
    days: Optional[int] = None


class PrescriptionCreate(BaseModel):
    encounter_id: int
    doctor_id: int
    note: Optional[str] = None
    items: List[PrescriptionItemCreate] = []


class PrescriptionResponse(BaseModel):
    prescription_id: int
    prescription_no: str
    encounter_id: int
    doctor_id: int
    issued_at: Optional[datetime] = None
    status: str
    total_amount: Decimal
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


# ==================== 检验相关 ====================

class LabTestBase(BaseModel):
    test_code: str
    test_name: str
    category: Optional[str] = None
    specimen: Optional[str] = None
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    unit_price: Decimal = Decimal("0.00")
    is_active: bool = True


class LabTestCreate(LabTestBase):
    pass


class LabTestResponse(LabTestBase):
    lab_test_id: int
    
    class Config:
        from_attributes = True


class LabOrderItemCreate(BaseModel):
    lab_test_id: int
    quantity: int = 1


class LabOrderCreate(BaseModel):
    encounter_id: int
    doctor_id: int
    note: Optional[str] = None
    items: List[LabOrderItemCreate] = []


class LabOrderResponse(BaseModel):
    lab_order_id: int
    lab_order_no: str
    encounter_id: int
    doctor_id: int
    ordered_at: Optional[datetime] = None
    status: str
    total_amount: Decimal
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


class LabResultCreate(BaseModel):
    lab_order_item_id: int
    result_value: Optional[str] = None
    result_text: Optional[str] = None
    result_flag: str = "UNKNOWN"
    technician_id: Optional[int] = None


class LabResultResponse(BaseModel):
    lab_result_id: int
    lab_order_item_id: int
    result_value: Optional[str] = None
    result_text: Optional[str] = None
    result_flag: str
    result_at: Optional[datetime] = None
    technician_id: Optional[int] = None
    verified_by: Optional[int] = None
    verified_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


# ==================== 发票和支付相关 ====================

class InvoiceCreate(BaseModel):
    encounter_id: int
    note: Optional[str] = None


class InvoiceResponse(BaseModel):
    invoice_id: int
    invoice_no: str
    patient_id: int
    patient_name: Optional[str] = None
    encounter_id: Optional[int] = None
    issued_at: Optional[datetime] = None
    status: str
    total_amount: Decimal
    paid_amount: Decimal
    outstanding_amount: Optional[Decimal] = None
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


class PaymentCreate(BaseModel):
    invoice_id: int
    method: str = "CASH"
    amount: Decimal
    transaction_ref: Optional[str] = None


class PaymentResponse(BaseModel):
    payment_id: int
    payment_no: str
    invoice_id: int
    method: str
    amount: Decimal
    paid_at: Optional[datetime] = None
    status: str
    transaction_ref: Optional[str] = None
    
    class Config:
        from_attributes = True


class RefundCreate(BaseModel):
    payment_id: int
    amount: Decimal
    reason: Optional[str] = None


class RefundResponse(BaseModel):
    refund_id: int
    refund_no: str
    payment_id: int
    amount: Decimal
    refunded_at: Optional[datetime] = None
    reason: Optional[str] = None
    status: str
    
    class Config:
        from_attributes = True


# ==================== 住院相关 ====================

class AdmissionCreate(BaseModel):
    patient_id: int
    department_id: int
    attending_doctor_id: int
    ward_id: Optional[int] = None
    bed_id: Optional[int] = None
    note: Optional[str] = None


class AdmissionResponse(BaseModel):
    admission_id: int
    admission_no: str
    patient_id: int
    patient_name: Optional[str] = None
    department_id: int
    department_name: Optional[str] = None
    attending_doctor_id: int
    doctor_name: Optional[str] = None
    admitted_at: Optional[datetime] = None
    discharged_at: Optional[datetime] = None
    status: str
    bed_no: Optional[str] = None
    ward_name: Optional[str] = None
    note: Optional[str] = None
    
    class Config:
        from_attributes = True


# ==================== 存储过程调用相关 ====================

class ProcedureCallRequest(BaseModel):
    """存储过程调用请求"""
    procedure_name: str
    params: List[Any] = []


class ProcedureCallResponse(BaseModel):
    """存储过程调用响应"""
    success: bool
    message: str
    result: Optional[List[Any]] = None
