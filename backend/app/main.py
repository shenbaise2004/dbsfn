"""
医院门诊管理系统 - FastAPI 后端入口
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging

from .database import engine, Base
from .routers import (
    auth,
    patients,
    schedules,
    encounters,
    prescriptions,
    billing,
    inpatient,
    lab,
    admin
)

# 配置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    logger.info("医院门诊管理系统启动中...")
    # 启动时可以进行数据库连接测试等
    yield
    logger.info("医院门诊管理系统关闭")


# 创建FastAPI应用
app = FastAPI(
    title="社区医院门诊管理系统",
    description="""
## 系统简介

本系统为社区医院门诊管理系统，提供完整的门诊业务管理功能。

## 功能模块

* **用户认证** - 登录、角色选择、权限管理
* **患者管理** - 患者信息增删查改
* **排班管理** - 医生排班、挂号管理
* **就诊管理** - 就诊记录、诊断管理
* **处方管理** - 开处方、发药管理
* **检验管理** - 检验开单、结果录入
* **收费管理** - 费用、发票、支付、退款
* **住院管理** - 入院、床位、出院管理
* **管理员功能** - 数据库直接操作、统计报表

## 角色权限

* **admin** - 超级管理员，具备所有权限
* **doctor** - 医生，可查看和处理就诊相关业务
* **nurse** - 护士，可处理部分医嘱和护理任务
* **pharmacist** - 药剂师，可处理处方和发药
* **lab_tech** - 检验师，可处理检验结果
* **cashier** - 收银员，可处理收费和退款
* **reception** - 导诊台，可处理挂号和预约
* **patient** - 患者，可查看自己的就诊信息
    """,
    version="1.0.0",
    lifespan=lifespan
)

# 配置CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 开发环境允许所有来源
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# 全局异常处理
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"全局异常: {exc}")
    return JSONResponse(
        status_code=500,
        content={"success": False, "message": f"服务器内部错误: {str(exc)}"}
    )


# 注册路由
app.include_router(auth.router)
app.include_router(patients.router)
app.include_router(schedules.router)
app.include_router(encounters.router)
app.include_router(prescriptions.router)
app.include_router(billing.router)
app.include_router(inpatient.router)
app.include_router(lab.router)
app.include_router(admin.router)


@app.get("/", tags=["系统"])
async def root():
    """系统欢迎页"""
    return {
        "message": "欢迎使用社区医院门诊管理系统",
        "version": "1.0.0",
        "docs": "/docs",
        "redoc": "/redoc"
    }


@app.get("/health", tags=["系统"])
async def health_check():
    """健康检查"""
    return {"status": "healthy", "message": "系统运行正常"}


@app.get("/api/info", tags=["系统"])
async def api_info():
    """API信息"""
    return {
        "title": "社区医院门诊管理系统 API",
        "version": "1.0.0",
        "modules": [
            {"name": "auth", "description": "用户认证", "prefix": "/auth"},
            {"name": "patients", "description": "患者管理", "prefix": "/patients"},
            {"name": "schedules", "description": "排班挂号", "prefix": "/schedules"},
            {"name": "encounters", "description": "就诊管理", "prefix": "/encounters"},
            {"name": "prescriptions", "description": "处方管理", "prefix": "/prescriptions"},
            {"name": "billing", "description": "收费管理", "prefix": "/billing"},
            {"name": "inpatient", "description": "住院管理", "prefix": "/inpatient"},
            {"name": "lab", "description": "检验管理", "prefix": "/lab"},
            {"name": "admin", "description": "管理员", "prefix": "/admin"}
        ],
        "roles": [
            {"code": "admin", "name": "超级管理员"},
            {"code": "doctor", "name": "医生"},
            {"code": "nurse", "name": "护士"},
            {"code": "pharmacist", "name": "药剂师"},
            {"code": "lab_tech", "name": "检验师"},
            {"code": "cashier", "name": "收银员"},
            {"code": "reception", "name": "导诊台"},
            {"code": "patient", "name": "患者"}
        ]
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
