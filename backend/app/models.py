"""
数据模型定义
使用SQLAlchemy ORM映射数据库表
"""
from sqlalchemy import (
    Column, BigInteger, String, Date, DateTime, Enum, 
    DECIMAL, Integer, Text, ForeignKey, Boolean, Time
)
from sqlalchemy.orm import relationship
from .database import Base
import enum


# ==================== 枚举类型 ====================

class Gender(str, enum.Enum):
    M = "M"
    F = "F"
    U = "U"


class BloodType(str, enum.Enum):
    A = "A"
    B = "B"
    AB = "AB"
    O = "O"
    U = "U"


class RegistrationStatus(str, enum.Enum):
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"


class EncounterType(str, enum.Enum):
    OUTPATIENT = "OUTPATIENT"
    INPATIENT = "INPATIENT"


class EncounterStatus(str, enum.Enum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"
    CANCELLED = "CANCELLED"


class DiagnosisType(str, enum.Enum):
    PRIMARY = "PRIMARY"
    SECONDARY = "SECONDARY"


class PrescriptionStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    ISSUED = "ISSUED"
    DISPENSED = "DISPENSED"
    CANCELLED = "CANCELLED"


class LabOrderStatus(str, enum.Enum):
    ORDERED = "ORDERED"
    COLLECTED = "COLLECTED"
    REPORTED = "REPORTED"
    CANCELLED = "CANCELLED"


class ChargeStatus(str, enum.Enum):
    UNBILLED = "UNBILLED"
    BILLED = "BILLED"
    CANCELLED = "CANCELLED"


class InvoiceStatus(str, enum.Enum):
    OPEN = "OPEN"
    PARTIALLY_PAID = "PARTIALLY_PAID"
    PAID = "PAID"
    VOID = "VOID"


class PaymentMethod(str, enum.Enum):
    CASH = "CASH"
    CARD = "CARD"
    WECHAT = "WECHAT"
    ALIPAY = "ALIPAY"
    TRANSFER = "TRANSFER"
    OTHER = "OTHER"


class PaymentStatus(str, enum.Enum):
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class BedStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    MAINTENANCE = "MAINTENANCE"
    DISABLED = "DISABLED"


class AdmissionStatus(str, enum.Enum):
    ADMITTED = "ADMITTED"
    DISCHARGED = "DISCHARGED"
    CANCELLED = "CANCELLED"


class ResultFlag(str, enum.Enum):
    NORMAL = "NORMAL"
    HIGH = "HIGH"
    LOW = "LOW"
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"
    ABNORMAL = "ABNORMAL"
    UNKNOWN = "UNKNOWN"


class ChargeSourceType(str, enum.Enum):
    REGISTRATION = "REGISTRATION"
    PRESCRIPTION = "PRESCRIPTION"
    LAB = "LAB"
    MANUAL = "MANUAL"


class DispenseStatus(str, enum.Enum):
    DISPENSED = "DISPENSED"
    CANCELLED = "CANCELLED"


# ==================== 数据模型 ====================

class Department(Base):
    """部门/科室表"""
    __tablename__ = "department"
    
    department_id = Column(BigInteger, primary_key=True, autoincrement=True)
    department_code = Column(String(32), unique=True, nullable=False)
    department_name = Column(String(100), nullable=False)
    parent_department_id = Column(BigInteger, ForeignKey("department.department_id"))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Staff(Base):
    """员工/医护人员表"""
    __tablename__ = "staff"
    
    staff_id = Column(BigInteger, primary_key=True, autoincrement=True)
    staff_no = Column(String(32), unique=True, nullable=False)
    staff_name = Column(String(100), nullable=False)
    gender = Column(Enum(Gender), default=Gender.U)
    phone = Column(String(32))
    email = Column(String(200))
    id_card_no = Column(String(32), unique=True)
    title = Column(String(50))
    hire_date = Column(Date)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class StaffDepartment(Base):
    """员工与部门多对多关系表"""
    __tablename__ = "staff_department"
    
    staff_department_id = Column(BigInteger, primary_key=True, autoincrement=True)
    staff_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    department_id = Column(BigInteger, ForeignKey("department.department_id"), nullable=False)
    is_primary = Column(Boolean, default=False)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Patient(Base):
    """患者信息表"""
    __tablename__ = "patient"
    
    patient_id = Column(BigInteger, primary_key=True, autoincrement=True)
    patient_no = Column(String(32), unique=True, nullable=False)
    patient_name = Column(String(100), nullable=False)
    gender = Column(Enum(Gender), default=Gender.U)
    birth_date = Column(Date)
    id_card_no = Column(String(32), unique=True)
    phone = Column(String(32))
    address = Column(String(300))
    emergency_contact_name = Column(String(100))
    emergency_contact_phone = Column(String(32))
    blood_type = Column(Enum(BloodType), default=BloodType.U)
    allergy_history = Column(String(500))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class UserAccount(Base):
    """用户账号表"""
    __tablename__ = "user_account"
    
    user_account_id = Column(BigInteger, primary_key=True, autoincrement=True)
    username = Column(String(128), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    staff_id = Column(BigInteger, ForeignKey("staff.staff_id"))
    patient_id = Column(BigInteger, ForeignKey("patient.patient_id"))
    is_active = Column(Boolean, default=True)
    last_login_at = Column(DateTime(3))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class DoctorSchedule(Base):
    """医生排班表"""
    __tablename__ = "doctor_schedule"
    
    schedule_id = Column(BigInteger, primary_key=True, autoincrement=True)
    doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    department_id = Column(BigInteger, ForeignKey("department.department_id"), nullable=False)
    schedule_date = Column(Date, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    quota = Column(Integer, nullable=False)
    registration_fee = Column(DECIMAL(10, 2), default=0.00)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Registration(Base):
    """门诊挂号表"""
    __tablename__ = "registration"
    
    registration_id = Column(BigInteger, primary_key=True, autoincrement=True)
    registration_no = Column(String(40), unique=True, nullable=False)
    patient_id = Column(BigInteger, ForeignKey("patient.patient_id"), nullable=False)
    schedule_id = Column(BigInteger, ForeignKey("doctor_schedule.schedule_id"), nullable=False)
    registered_at = Column(DateTime(3))
    status = Column(Enum(RegistrationStatus), default=RegistrationStatus.CONFIRMED)
    chief_complaint = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Encounter(Base):
    """就诊记录表"""
    __tablename__ = "encounter"
    
    encounter_id = Column(BigInteger, primary_key=True, autoincrement=True)
    encounter_no = Column(String(40), unique=True, nullable=False)
    patient_id = Column(BigInteger, ForeignKey("patient.patient_id"), nullable=False)
    department_id = Column(BigInteger, ForeignKey("department.department_id"), nullable=False)
    doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    registration_id = Column(BigInteger, ForeignKey("registration.registration_id"))
    encounter_type = Column(Enum(EncounterType), default=EncounterType.OUTPATIENT)
    started_at = Column(DateTime(3))
    ended_at = Column(DateTime(3))
    status = Column(Enum(EncounterStatus), default=EncounterStatus.OPEN)
    note = Column(String(1000))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Diagnosis(Base):
    """就诊诊断表"""
    __tablename__ = "diagnosis"
    
    diagnosis_id = Column(BigInteger, primary_key=True, autoincrement=True)
    encounter_id = Column(BigInteger, ForeignKey("encounter.encounter_id"), nullable=False)
    doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    diagnosis_code = Column(String(32))
    diagnosis_name = Column(String(200), nullable=False)
    diagnosis_type = Column(Enum(DiagnosisType), default=DiagnosisType.SECONDARY)
    diagnosed_at = Column(DateTime(3))
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Drug(Base):
    """药品目录表"""
    __tablename__ = "drug"
    
    drug_id = Column(BigInteger, primary_key=True, autoincrement=True)
    drug_code = Column(String(32), unique=True, nullable=False)
    drug_name = Column(String(200), nullable=False)
    specification = Column(String(200))
    dosage_form = Column(String(50))
    unit = Column(String(20), nullable=False)
    manufacturer = Column(String(200))
    unit_price = Column(DECIMAL(10, 2), default=0.00)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Prescription(Base):
    """处方表"""
    __tablename__ = "prescription"
    
    prescription_id = Column(BigInteger, primary_key=True, autoincrement=True)
    prescription_no = Column(String(40), unique=True, nullable=False)
    encounter_id = Column(BigInteger, ForeignKey("encounter.encounter_id"), nullable=False)
    doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    issued_at = Column(DateTime(3))
    status = Column(Enum(PrescriptionStatus), default=PrescriptionStatus.ISSUED)
    total_amount = Column(DECIMAL(12, 2), default=0.00)
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class PrescriptionItem(Base):
    """处方明细表"""
    __tablename__ = "prescription_item"
    
    prescription_item_id = Column(BigInteger, primary_key=True, autoincrement=True)
    prescription_id = Column(BigInteger, ForeignKey("prescription.prescription_id"), nullable=False)
    drug_id = Column(BigInteger, ForeignKey("drug.drug_id"), nullable=False)
    quantity = Column(DECIMAL(12, 2), nullable=False)
    unit_price = Column(DECIMAL(10, 2))
    amount = Column(DECIMAL(12, 2), default=0.00)
    usage_instructions = Column(String(200))
    frequency = Column(String(50))
    days = Column(Integer)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Ward(Base):
    """住院病区表"""
    __tablename__ = "ward"
    
    ward_id = Column(BigInteger, primary_key=True, autoincrement=True)
    ward_code = Column(String(32), unique=True, nullable=False)
    ward_name = Column(String(100), nullable=False)
    department_id = Column(BigInteger, ForeignKey("department.department_id"), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Bed(Base):
    """床位表"""
    __tablename__ = "bed"
    
    bed_id = Column(BigInteger, primary_key=True, autoincrement=True)
    ward_id = Column(BigInteger, ForeignKey("ward.ward_id"), nullable=False)
    bed_no = Column(String(32), nullable=False)
    status = Column(Enum(BedStatus), default=BedStatus.AVAILABLE)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Admission(Base):
    """入院记录表"""
    __tablename__ = "admission"
    
    admission_id = Column(BigInteger, primary_key=True, autoincrement=True)
    admission_no = Column(String(40), unique=True, nullable=False)
    patient_id = Column(BigInteger, ForeignKey("patient.patient_id"), nullable=False)
    department_id = Column(BigInteger, ForeignKey("department.department_id"), nullable=False)
    attending_doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    admitted_at = Column(DateTime(3))
    discharged_at = Column(DateTime(3))
    status = Column(Enum(AdmissionStatus), default=AdmissionStatus.ADMITTED)
    note = Column(String(1000))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class BedAssignment(Base):
    """床位分配表"""
    __tablename__ = "bed_assignment"
    
    bed_assignment_id = Column(BigInteger, primary_key=True, autoincrement=True)
    admission_id = Column(BigInteger, ForeignKey("admission.admission_id"), nullable=False)
    bed_id = Column(BigInteger, ForeignKey("bed.bed_id"), nullable=False)
    start_at = Column(DateTime(3))
    end_at = Column(DateTime(3))
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class LabTest(Base):
    """检验项目目录表"""
    __tablename__ = "lab_test"
    
    lab_test_id = Column(BigInteger, primary_key=True, autoincrement=True)
    test_code = Column(String(32), unique=True, nullable=False)
    test_name = Column(String(200), nullable=False)
    category = Column(String(100))
    specimen = Column(String(100))
    unit = Column(String(50))
    reference_range = Column(String(200))
    unit_price = Column(DECIMAL(10, 2), default=0.00)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class LabOrder(Base):
    """检验开单表"""
    __tablename__ = "lab_order"
    
    lab_order_id = Column(BigInteger, primary_key=True, autoincrement=True)
    lab_order_no = Column(String(40), unique=True, nullable=False)
    encounter_id = Column(BigInteger, ForeignKey("encounter.encounter_id"), nullable=False)
    doctor_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    ordered_at = Column(DateTime(3))
    status = Column(Enum(LabOrderStatus), default=LabOrderStatus.ORDERED)
    total_amount = Column(DECIMAL(12, 2), default=0.00)
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class LabOrderItem(Base):
    """检验开单明细表"""
    __tablename__ = "lab_order_item"
    
    lab_order_item_id = Column(BigInteger, primary_key=True, autoincrement=True)
    lab_order_id = Column(BigInteger, ForeignKey("lab_order.lab_order_id"), nullable=False)
    lab_test_id = Column(BigInteger, ForeignKey("lab_test.lab_test_id"), nullable=False)
    quantity = Column(Integer, default=1)
    unit_price = Column(DECIMAL(10, 2))
    amount = Column(DECIMAL(12, 2), default=0.00)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class LabResult(Base):
    """检验结果表"""
    __tablename__ = "lab_result"
    
    lab_result_id = Column(BigInteger, primary_key=True, autoincrement=True)
    lab_order_item_id = Column(BigInteger, ForeignKey("lab_order_item.lab_order_item_id"), nullable=False)
    result_value = Column(String(200))
    result_text = Column(String(1000))
    result_flag = Column(Enum(ResultFlag), default=ResultFlag.UNKNOWN)
    result_at = Column(DateTime(3))
    technician_id = Column(BigInteger, ForeignKey("staff.staff_id"))
    verified_by = Column(BigInteger, ForeignKey("staff.staff_id"))
    verified_at = Column(DateTime(3))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class ChargeCatalog(Base):
    """收费项目目录表"""
    __tablename__ = "charge_catalog"
    
    charge_item_id = Column(BigInteger, primary_key=True, autoincrement=True)
    item_code = Column(String(32), unique=True, nullable=False)
    item_name = Column(String(200), nullable=False)
    category = Column(String(100))
    unit = Column(String(20))
    unit_price = Column(DECIMAL(10, 2), default=0.00)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Charge(Base):
    """费用明细表"""
    __tablename__ = "charge"
    
    charge_id = Column(BigInteger, primary_key=True, autoincrement=True)
    charge_no = Column(String(40), unique=True, nullable=False)
    encounter_id = Column(BigInteger, ForeignKey("encounter.encounter_id"), nullable=False)
    source_type = Column(Enum(ChargeSourceType), default=ChargeSourceType.MANUAL)
    source_id = Column(BigInteger)
    charge_item_id = Column(BigInteger, ForeignKey("charge_catalog.charge_item_id"), nullable=False)
    quantity = Column(DECIMAL(12, 2), default=1.00)
    unit_price = Column(DECIMAL(10, 2))
    amount = Column(DECIMAL(12, 2), default=0.00)
    charged_at = Column(DateTime(3))
    status = Column(Enum(ChargeStatus), default=ChargeStatus.UNBILLED)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Invoice(Base):
    """发票表"""
    __tablename__ = "invoice"
    
    invoice_id = Column(BigInteger, primary_key=True, autoincrement=True)
    invoice_no = Column(String(40), unique=True, nullable=False)
    patient_id = Column(BigInteger, ForeignKey("patient.patient_id"), nullable=False)
    encounter_id = Column(BigInteger, ForeignKey("encounter.encounter_id"))
    issued_at = Column(DateTime(3))
    status = Column(Enum(InvoiceStatus), default=InvoiceStatus.OPEN)
    total_amount = Column(DECIMAL(12, 2), default=0.00)
    paid_amount = Column(DECIMAL(12, 2), default=0.00)
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class InvoiceLine(Base):
    """发票与费用关联明细表"""
    __tablename__ = "invoice_line"
    
    invoice_line_id = Column(BigInteger, primary_key=True, autoincrement=True)
    invoice_id = Column(BigInteger, ForeignKey("invoice.invoice_id"), nullable=False)
    charge_id = Column(BigInteger, ForeignKey("charge.charge_id"), nullable=False)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Payment(Base):
    """支付记录表"""
    __tablename__ = "payment"
    
    payment_id = Column(BigInteger, primary_key=True, autoincrement=True)
    payment_no = Column(String(40), unique=True, nullable=False)
    invoice_id = Column(BigInteger, ForeignKey("invoice.invoice_id"), nullable=False)
    method = Column(Enum(PaymentMethod), default=PaymentMethod.CASH)
    amount = Column(DECIMAL(12, 2), nullable=False)
    paid_at = Column(DateTime(3))
    status = Column(Enum(PaymentStatus), default=PaymentStatus.SUCCESS)
    transaction_ref = Column(String(100))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Refund(Base):
    """退款记录表"""
    __tablename__ = "refund"
    
    refund_id = Column(BigInteger, primary_key=True, autoincrement=True)
    refund_no = Column(String(40), unique=True, nullable=False)
    payment_id = Column(BigInteger, ForeignKey("payment.payment_id"), nullable=False)
    amount = Column(DECIMAL(12, 2), nullable=False)
    refunded_at = Column(DateTime(3))
    reason = Column(String(300))
    status = Column(Enum(PaymentStatus), default=PaymentStatus.SUCCESS)
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))


class Dispense(Base):
    """处方发药记录表"""
    __tablename__ = "dispense"
    
    dispense_id = Column(BigInteger, primary_key=True, autoincrement=True)
    prescription_id = Column(BigInteger, ForeignKey("prescription.prescription_id"), nullable=False)
    pharmacist_id = Column(BigInteger, ForeignKey("staff.staff_id"), nullable=False)
    dispensed_at = Column(DateTime(3))
    status = Column(Enum(DispenseStatus), default=DispenseStatus.DISPENSED)
    note = Column(String(500))
    created_at = Column(DateTime(3))
    updated_at = Column(DateTime(3))
    created_by = Column(String(128))
    updated_by = Column(String(128))
