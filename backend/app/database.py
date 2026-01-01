"""
数据库连接模块
使用SQLAlchemy ORM连接MySQL数据库
"""
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.ext.declarative import declarative_base
from typing import Generator
from .config import get_settings

settings = get_settings()

# 创建数据库引擎
engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=3600,
    echo=False
)

# 创建Session工厂
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# 创建Base类
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """获取数据库会话依赖"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_admin_db() -> Generator[Session, None, None]:
    """获取管理员数据库会话（用于超级管理员直接操作）"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def execute_raw_sql(db: Session, sql: str, params: dict = None):
    """执行原始SQL语句"""
    result = db.execute(text(sql), params or {})
    return result


def call_procedure(db: Session, procedure_name: str, params: list):
    """
    调用存储过程
    
    Args:
        db: 数据库会话
        procedure_name: 存储过程名称
        params: 参数列表，包含IN参数和OUT参数的占位
    
    Returns:
        存储过程的输出参数
    """
    # 构建CALL语句
    placeholders = ', '.join(['@p{}'.format(i) for i in range(len(params))])
    
    # 设置IN参数
    for i, param in enumerate(params):
        if param is not None:
            db.execute(text(f"SET @p{i} = :val"), {"val": param})
        else:
            db.execute(text(f"SET @p{i} = NULL"))
    
    # 调用存储过程
    db.execute(text(f"CALL {procedure_name}({placeholders})"))
    
    # 获取OUT参数
    result = db.execute(text(f"SELECT {placeholders}"))
    row = result.fetchone()
    db.commit()
    
    return row


def call_procedure_with_cursor(db: Session, procedure_name: str, in_params: list, out_count: int):
    """
    调用带游标的存储过程
    
    Args:
        db: 数据库会话
        procedure_name: 存储过程名称
        in_params: IN参数列表
        out_count: OUT参数数量
    
    Returns:
        tuple: (输出参数元组)
    """
    # 设置IN参数
    for i, param in enumerate(in_params):
        if param is not None:
            db.execute(text(f"SET @in{i} = :val"), {"val": param})
        else:
            db.execute(text(f"SET @in{i} = NULL"))
    
    # 设置OUT参数占位符
    for i in range(out_count):
        db.execute(text(f"SET @out{i} = NULL"))
    
    # 构建参数列表
    in_placeholders = ', '.join([f'@in{i}' for i in range(len(in_params))])
    out_placeholders = ', '.join([f'@out{i}' for i in range(out_count)])
    all_placeholders = f"{in_placeholders}, {out_placeholders}" if in_params else out_placeholders
    
    # 调用存储过程
    db.execute(text(f"CALL {procedure_name}({all_placeholders})"))
    
    # 获取OUT参数值
    result = db.execute(text(f"SELECT {out_placeholders}"))
    row = result.fetchone()
    db.commit()
    
    return row
