"""
收费和支付相关路由
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from ..database import get_db, call_procedure_with_cursor
from ..auth import get_current_user, PermissionChecker
from ..schemas import (
    InvoiceCreate, InvoiceResponse,
    PaymentCreate, PaymentResponse,
    RefundCreate, RefundResponse,
    CurrentUser, RoleType
)

router = APIRouter(prefix="/billing", tags=["收费管理"])


# ==================== 费用路由 ====================

@router.get("/charges", response_model=dict)
async def list_charges(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    encounter_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("charge", "SELECT"))
):
    """获取费用列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if encounter_id:
        where_clauses.append("c.encounter_id = :encounter_id")
        params["encounter_id"] = encounter_id
    
    if status:
        where_clauses.append("c.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            c.charge_id,
            c.charge_no,
            c.encounter_id,
            e.encounter_no,
            e.patient_id,
            p.patient_name,
            c.source_type,
            c.source_id,
            c.charge_item_id,
            cc.item_code,
            cc.item_name,
            cc.category,
            c.quantity,
            c.unit_price,
            c.amount,
            c.charged_at,
            c.status
        FROM charge c
        JOIN encounter e ON e.encounter_id = c.encounter_id
        JOIN patient p ON p.patient_id = e.patient_id
        JOIN charge_catalog cc ON cc.charge_item_id = c.charge_item_id
        WHERE {where_clause}
        ORDER BY c.charged_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    charges = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": charges,
        "total": len(charges),
        "page": page,
        "page_size": page_size
    }


@router.get("/charges/unbilled/{encounter_id}", response_model=dict)
async def get_unbilled_charges(
    encounter_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("charge", "SELECT"))
):
    """获取就诊的未开票费用"""
    query = text("""
        SELECT 
            c.charge_id,
            c.charge_no,
            cc.item_name,
            c.quantity,
            c.unit_price,
            c.amount,
            c.charged_at
        FROM charge c
        JOIN charge_catalog cc ON cc.charge_item_id = c.charge_item_id
        WHERE c.encounter_id = :encounter_id AND c.status = 'UNBILLED'
        ORDER BY c.charged_at
    """)
    
    result = db.execute(query, {"encounter_id": encounter_id})
    charges = [dict(row._mapping) for row in result.fetchall()]
    
    total = sum(float(c["amount"]) for c in charges)
    
    return {"items": charges, "total_amount": total}


# ==================== 发票路由 ====================

@router.get("/invoices", response_model=dict)
async def list_invoices(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    patient_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取发票列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if current_user.role == RoleType.PATIENT:
        where_clauses.append("i.patient_id = (SELECT patient_id FROM user_account WHERE user_account_id = :user_id)")
        params["user_id"] = current_user.user_id
    elif patient_id:
        where_clauses.append("i.patient_id = :patient_id")
        params["patient_id"] = patient_id
    
    if status:
        where_clauses.append("i.status = :status")
        params["status"] = status
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            i.invoice_id,
            i.invoice_no,
            i.patient_id,
            p.patient_name,
            i.encounter_id,
            i.issued_at,
            i.status,
            i.total_amount,
            i.paid_amount,
            (i.total_amount - i.paid_amount) as outstanding_amount,
            i.note
        FROM invoice i
        JOIN patient p ON p.patient_id = i.patient_id
        WHERE {where_clause}
        ORDER BY i.issued_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    invoices = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": invoices,
        "total": len(invoices),
        "page": page,
        "page_size": page_size
    }


@router.get("/invoices/{invoice_id}", response_model=dict)
async def get_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user)
):
    """获取发票详情"""
    query = text("""
        SELECT 
            i.invoice_id,
            i.invoice_no,
            i.patient_id,
            p.patient_name,
            i.encounter_id,
            i.issued_at,
            i.status,
            i.total_amount,
            i.paid_amount,
            (i.total_amount - i.paid_amount) as outstanding_amount,
            i.note
        FROM invoice i
        JOIN patient p ON p.patient_id = i.patient_id
        WHERE i.invoice_id = :id
    """)
    
    result = db.execute(query, {"id": invoice_id})
    invoice = result.fetchone()
    
    if not invoice:
        raise HTTPException(status_code=404, detail="发票不存在")
    
    # 获取发票明细
    lines_query = text("""
        SELECT 
            il.invoice_line_id,
            c.charge_id,
            c.charge_no,
            cc.item_name,
            c.quantity,
            c.unit_price,
            c.amount
        FROM invoice_line il
        JOIN charge c ON c.charge_id = il.charge_id
        JOIN charge_catalog cc ON cc.charge_item_id = c.charge_item_id
        WHERE il.invoice_id = :id
    """)
    
    lines_result = db.execute(lines_query, {"id": invoice_id})
    lines = [dict(row._mapping) for row in lines_result.fetchall()]
    
    invoice_data = dict(invoice._mapping)
    invoice_data["lines"] = lines
    
    return invoice_data


@router.post("/invoices", response_model=dict)
async def create_invoice(
    invoice: InvoiceCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("invoice", "INSERT"))
):
    """
    创建发票
    
    调用存储过程 sp_invoice_create_for_encounter
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_invoice_create_for_encounter",
            [invoice.encounter_id, invoice.note],
            3  # o_invoice_id, o_invoice_no, o_line_count
        )
        
        return {
            "success": True,
            "message": "发票创建成功",
            "data": {
                "invoice_id": result[0],
                "invoice_no": result[1],
                "line_count": result[2]
            }
        }
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "no unbilled charges" in error_msg.lower():
            raise HTTPException(status_code=400, detail="没有未开票的费用")
        raise HTTPException(status_code=400, detail=f"创建发票失败: {error_msg}")


@router.post("/invoices/{invoice_id}/void", response_model=dict)
async def void_invoice(
    invoice_id: int,
    reason: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("invoice", "UPDATE"))
):
    """
    作废发票
    
    调用存储过程 sp_invoice_void
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_invoice_void",
            [invoice_id, reason],
            1  # o_detached_count
        )
        
        return {
            "success": True,
            "message": "发票已作废",
            "data": {
                "detached_count": result[0]
            }
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"作废失败: {str(e)}")


# ==================== 支付路由 ====================

@router.get("/payments", response_model=dict)
async def list_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    invoice_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("payment", "SELECT"))
):
    """获取支付记录列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if invoice_id:
        where_clauses.append("pay.invoice_id = :invoice_id")
        params["invoice_id"] = invoice_id
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            pay.payment_id,
            pay.payment_no,
            pay.invoice_id,
            i.invoice_no,
            p.patient_name,
            pay.method,
            pay.amount,
            pay.paid_at,
            pay.status,
            pay.transaction_ref
        FROM payment pay
        JOIN invoice i ON i.invoice_id = pay.invoice_id
        JOIN patient p ON p.patient_id = i.patient_id
        WHERE {where_clause}
        ORDER BY pay.paid_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    payments = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": payments,
        "total": len(payments),
        "page": page,
        "page_size": page_size
    }


@router.post("/payments", response_model=dict)
async def create_payment(
    payment: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("payment", "INSERT"))
):
    """
    创建支付
    
    调用存储过程 sp_payment_create
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_payment_create",
            [payment.invoice_id, payment.method, float(payment.amount), payment.transaction_ref],
            2  # o_payment_id, o_payment_no
        )
        
        return {
            "success": True,
            "message": "支付成功",
            "data": {
                "payment_id": result[0],
                "payment_no": result[1]
            }
        }
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "exceeds" in error_msg.lower():
            raise HTTPException(status_code=400, detail="支付金额超过应付金额")
        raise HTTPException(status_code=400, detail=f"支付失败: {error_msg}")


# ==================== 退款路由 ====================

@router.get("/refunds", response_model=dict)
async def list_refunds(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    payment_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("refund", "SELECT"))
):
    """获取退款记录列表"""
    offset = (page - 1) * page_size
    
    where_clauses = ["1=1"]
    params = {"offset": offset, "limit": page_size}
    
    if payment_id:
        where_clauses.append("r.payment_id = :payment_id")
        params["payment_id"] = payment_id
    
    where_clause = " AND ".join(where_clauses)
    
    query = text(f"""
        SELECT 
            r.refund_id,
            r.refund_no,
            r.payment_id,
            pay.payment_no,
            r.amount,
            r.refunded_at,
            r.reason,
            r.status
        FROM refund r
        JOIN payment pay ON pay.payment_id = r.payment_id
        WHERE {where_clause}
        ORDER BY r.refunded_at DESC
        LIMIT :limit OFFSET :offset
    """)
    
    result = db.execute(query, params)
    refunds = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "items": refunds,
        "total": len(refunds),
        "page": page,
        "page_size": page_size
    }


@router.post("/refunds", response_model=dict)
async def create_refund(
    refund: RefundCreate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(PermissionChecker("refund", "INSERT"))
):
    """
    创建退款
    
    调用存储过程 sp_refund_create
    """
    try:
        result = call_procedure_with_cursor(
            db,
            "sp_refund_create",
            [refund.payment_id, float(refund.amount), refund.reason],
            2  # o_refund_id, o_refund_no
        )
        
        return {
            "success": True,
            "message": "退款成功",
            "data": {
                "refund_id": result[0],
                "refund_no": result[1]
            }
        }
    except Exception as e:
        db.rollback()
        error_msg = str(e)
        if "exceeds" in error_msg.lower():
            raise HTTPException(status_code=400, detail="退款金额超过可退金额")
        raise HTTPException(status_code=400, detail=f"退款失败: {error_msg}")
