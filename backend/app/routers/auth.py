"""
认证路由
处理登录、登出等认证相关的API
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text
from datetime import timedelta
from ..database import get_db
from ..auth import (
    verify_password, 
    create_access_token, 
    get_password_hash,
    get_current_user
)
from ..schemas import LoginRequest, LoginResponse, CurrentUser, RoleType, ResponseBase
from ..config import get_settings

router = APIRouter(prefix="/auth", tags=["认证"])
settings = get_settings()


@router.post("/login", response_model=LoginResponse)
async def login(request: LoginRequest, db: Session = Depends(get_db)):
    """
    用户登录
    
    支持的角色:
    - admin: 超级管理员（使用配置的管理员账号）
    - doctor, nurse, pharmacist, lab_tech, cashier, reception: 员工角色
    - patient: 患者角色
    """
    
    # 超级管理员登录（直接使用数据库root账号）
    if request.role == RoleType.ADMIN:
        # 管理员使用预设账号
        if request.username == "admin" and request.password == "admin123":
            token_data = {
                "sub": request.username,
                "role": request.role.value,
                "user_id": 0,
                "staff_id": None,
                "patient_id": None,
                "display_name": "系统管理员"
            }
            access_token = create_access_token(
                data=token_data,
                expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
            )
            return LoginResponse(
                access_token=access_token,
                role=request.role,
                user_id=0,
                username=request.username,
                display_name="系统管理员"
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="管理员账号或密码错误"
            )
    
    # 从数据库验证用户
    result = db.execute(
        text("""
            SELECT 
                ua.user_account_id,
                ua.username,
                ua.password_hash,
                ua.staff_id,
                ua.patient_id,
                ua.is_active,
                COALESCE(s.staff_name, p.patient_name) as display_name,
                s.title as staff_title
            FROM user_account ua
            LEFT JOIN staff s ON s.staff_id = ua.staff_id
            LEFT JOIN patient p ON p.patient_id = ua.patient_id
            WHERE ua.username = :username AND ua.is_active = 1
        """),
        {"username": request.username}
    )
    user = result.fetchone()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误"
        )
    
    # 验证密码
    if not verify_password(request.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误"
        )
    
    # 验证角色
    if request.role == RoleType.PATIENT:
        if user.patient_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="该账号不是患者账号"
            )
    else:
        if user.staff_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="该账号不是员工账号"
            )
    
    # 生成令牌
    token_data = {
        "sub": user.username,
        "role": request.role.value,
        "user_id": user.user_account_id,
        "staff_id": user.staff_id,
        "patient_id": user.patient_id,
        "display_name": user.display_name or user.username
    }
    
    access_token = create_access_token(
        data=token_data,
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    
    # 更新最后登录时间
    db.execute(
        text("UPDATE user_account SET last_login_at = NOW(3) WHERE user_account_id = :id"),
        {"id": user.user_account_id}
    )
    db.commit()
    
    return LoginResponse(
        access_token=access_token,
        role=request.role,
        user_id=user.user_account_id,
        username=user.username,
        display_name=user.display_name or user.username
    )


@router.get("/me", response_model=CurrentUser)
async def get_me(current_user: CurrentUser = Depends(get_current_user)):
    """获取当前登录用户信息"""
    return current_user


@router.get("/roles")
async def get_available_roles():
    """获取可用的角色列表"""
    return {
        "roles": [
            {"value": "admin", "label": "超级管理员", "description": "拥有所有权限，直接操作数据库"},
            {"value": "doctor", "label": "医生", "description": "诊疗、开处方、开检验单"},
            {"value": "nurse", "label": "护士", "description": "住院管理、床位分配"},
            {"value": "pharmacist", "label": "药剂师", "description": "药品管理、发药"},
            {"value": "lab_tech", "label": "检验技师", "description": "检验结果录入"},
            {"value": "cashier", "label": "收费员", "description": "收费、开票、支付"},
            {"value": "reception", "label": "前台", "description": "挂号、患者登记"},
            {"value": "patient", "label": "患者", "description": "查看个人就诊信息"},
        ]
    }


@router.get("/demo-accounts")
async def get_demo_accounts():
    """获取演示账号列表"""
    return {
        "accounts": [
            {"username": "admin", "password": "admin123", "role": "admin", "name": "系统管理员"},
            {"username": "doctor1", "password": "doctor123", "role": "doctor", "name": "医生1"},
            {"username": "nurse1", "password": "nurse123", "role": "nurse", "name": "护士1"},
            {"username": "pharmacist1", "password": "pharm123", "role": "pharmacist", "name": "药剂师1"},
            {"username": "labtech1", "password": "lab123", "role": "lab_tech", "name": "检验师1"},
            {"username": "cashier1", "password": "cash123", "role": "cashier", "name": "收费员1"},
            {"username": "reception1", "password": "recep123", "role": "reception", "name": "前台1"},
            {"username": "patient1", "password": "patient123", "role": "patient", "name": "患者1"},
        ]
    }


@router.post("/init-demo-accounts")
async def init_demo_accounts(db: Session = Depends(get_db)):
    """
    初始化演示账号（创建带正确bcrypt哈希的用户）
    
    创建各角色的测试账号
    """
    try:
        demo_accounts = [
            {"username": "doctor1", "password": "doctor123", "role": "doctor", "staff_index": 1},
            {"username": "nurse1", "password": "nurse123", "role": "nurse", "staff_index": 61},
            {"username": "pharmacist1", "password": "pharm123", "role": "pharmacist", "staff_index": 61},
            {"username": "labtech1", "password": "lab123", "role": "lab_tech", "staff_index": 81},
            {"username": "cashier1", "password": "cash123", "role": "cashier", "staff_index": 101},
            {"username": "reception1", "password": "recep123", "role": "reception", "staff_index": 121},
        ]
        
        patient_accounts = [
            {"username": "patient1", "password": "patient123", "patient_index": 1},
        ]
        
        created = []
        
        # 创建员工账号
        for acc in demo_accounts:
            # 先查找是否有该员工
            staff_result = db.execute(
                text("SELECT staff_id, staff_name FROM staff WHERE staff_id = :id AND is_active = 1"),
                {"id": acc["staff_index"]}
            ).fetchone()
            
            if not staff_result:
                # 使用第一个可用的员工
                staff_result = db.execute(
                    text("SELECT staff_id, staff_name FROM staff WHERE is_active = 1 ORDER BY staff_id LIMIT 1")
                ).fetchone()
            
            if staff_result:
                password_hash = get_password_hash(acc["password"])
                # 检查用户名是否已存在
                existing = db.execute(
                    text("SELECT user_account_id FROM user_account WHERE username = :username"),
                    {"username": acc["username"]}
                ).fetchone()
                
                if existing:
                    # 更新密码
                    db.execute(
                        text("UPDATE user_account SET password_hash = :hash, staff_id = :staff_id WHERE username = :username"),
                        {"hash": password_hash, "staff_id": staff_result.staff_id, "username": acc["username"]}
                    )
                else:
                    # 插入新用户
                    db.execute(
                        text("""INSERT INTO user_account (username, password_hash, staff_id, is_active) 
                                VALUES (:username, :hash, :staff_id, 1)"""),
                        {"username": acc["username"], "hash": password_hash, "staff_id": staff_result.staff_id}
                    )
                
                created.append({
                    "username": acc["username"],
                    "password": acc["password"],
                    "role": acc["role"],
                    "name": staff_result.staff_name
                })
        
        # 创建患者账号
        for acc in patient_accounts:
            patient_result = db.execute(
                text("SELECT patient_id, patient_name FROM patient WHERE patient_id = :id AND is_active = 1"),
                {"id": acc["patient_index"]}
            ).fetchone()
            
            if not patient_result:
                patient_result = db.execute(
                    text("SELECT patient_id, patient_name FROM patient WHERE is_active = 1 ORDER BY patient_id LIMIT 1")
                ).fetchone()
            
            if patient_result:
                password_hash = get_password_hash(acc["password"])
                existing = db.execute(
                    text("SELECT user_account_id FROM user_account WHERE username = :username"),
                    {"username": acc["username"]}
                ).fetchone()
                
                if existing:
                    db.execute(
                        text("UPDATE user_account SET password_hash = :hash, patient_id = :patient_id WHERE username = :username"),
                        {"hash": password_hash, "patient_id": patient_result.patient_id, "username": acc["username"]}
                    )
                else:
                    db.execute(
                        text("""INSERT INTO user_account (username, password_hash, patient_id, is_active) 
                                VALUES (:username, :hash, :patient_id, 1)"""),
                        {"username": acc["username"], "hash": password_hash, "patient_id": patient_result.patient_id}
                    )
                
                created.append({
                    "username": acc["username"],
                    "password": acc["password"],
                    "role": "patient",
                    "name": patient_result.patient_name
                })
        
        db.commit()
        
        # 添加管理员信息
        created.insert(0, {
            "username": "admin",
            "password": "admin123",
            "role": "admin",
            "name": "系统管理员 (内置账号，无需初始化)"
        })
        
        return {
            "success": True,
            "message": f"成功创建/更新 {len(created)-1} 个演示账号",
            "accounts": created
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"创建演示账号失败: {str(e)}")
