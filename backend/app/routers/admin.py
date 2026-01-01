"""
管理员专用路由
超级管理员直接操作数据库，具备所有权限
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional, Any, List
from ..database import get_db, call_procedure_with_cursor
from ..auth import require_admin
from ..schemas import CurrentUser, ProcedureCallRequest, ProcedureCallResponse

router = APIRouter(prefix="/admin", tags=["管理员"])


@router.get("/tables", response_model=dict)
async def list_tables(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取所有数据表列表"""
    result = db.execute(text("SHOW TABLES"))
    tables = [row[0] for row in result.fetchall()]
    
    # 获取每个表的记录数
    table_info = []
    for table in tables:
        try:
            count_result = db.execute(text(f"SELECT COUNT(*) as cnt FROM `{table}`"))
            count = count_result.fetchone().cnt
            table_info.append({"name": table, "count": count})
        except:
            table_info.append({"name": table, "count": 0})
    
    return {"tables": table_info}


@router.get("/tables/{table_name}", response_model=dict)
async def get_table_data(
    table_name: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取表数据"""
    offset = (page - 1) * page_size
    
    # 防止SQL注入 - 验证表名
    tables_result = db.execute(text("SHOW TABLES"))
    valid_tables = [row[0] for row in tables_result.fetchall()]
    if table_name not in valid_tables:
        raise HTTPException(status_code=404, detail="表不存在")
    
    # 获取数据
    query = text(f"SELECT * FROM `{table_name}` LIMIT :limit OFFSET :offset")
    result = db.execute(query, {"limit": page_size, "offset": offset})
    rows = [dict(row._mapping) for row in result.fetchall()]
    
    # 获取总数
    count_result = db.execute(text(f"SELECT COUNT(*) as cnt FROM `{table_name}`"))
    total = count_result.fetchone().cnt
    
    # 获取列信息
    columns_result = db.execute(text(f"DESCRIBE `{table_name}`"))
    columns = []
    for row in columns_result.fetchall():
        columns.append({
            "name": row[0],
            "type": row[1],
            "nullable": row[2] == "YES",
            "key": row[3],
            "default": row[4]
        })
    
    return {
        "table_name": table_name,
        "columns": columns,
        "rows": rows,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.get("/views", response_model=dict)
async def list_views(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取所有视图列表"""
    result = db.execute(text("SHOW FULL TABLES WHERE Table_type = 'VIEW'"))
    views = [row[0] for row in result.fetchall()]
    return {"views": views}


@router.get("/views/{view_name}", response_model=dict)
async def get_view_data(
    view_name: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取视图数据"""
    offset = (page - 1) * page_size
    
    # 验证视图名
    views_result = db.execute(text("SHOW FULL TABLES WHERE Table_type = 'VIEW'"))
    valid_views = [row[0] for row in views_result.fetchall()]
    if view_name not in valid_views:
        raise HTTPException(status_code=404, detail="视图不存在")
    
    query = text(f"SELECT * FROM `{view_name}` LIMIT :limit OFFSET :offset")
    result = db.execute(query, {"limit": page_size, "offset": offset})
    rows = [dict(row._mapping) for row in result.fetchall()]
    
    return {
        "view_name": view_name,
        "rows": rows,
        "page": page,
        "page_size": page_size
    }


@router.get("/procedures", response_model=dict)
async def list_procedures(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取所有存储过程列表"""
    result = db.execute(text("""
        SELECT ROUTINE_NAME, ROUTINE_TYPE, CREATED, LAST_ALTERED
        FROM INFORMATION_SCHEMA.ROUTINES
        WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE'
        ORDER BY ROUTINE_NAME
    """))
    
    procedures = []
    for row in result.fetchall():
        procedures.append({
            "name": row[0],
            "type": row[1],
            "created": str(row[2]) if row[2] else None,
            "last_altered": str(row[3]) if row[3] else None
        })
    
    return {"procedures": procedures}


@router.get("/procedures/{procedure_name}", response_model=dict)
async def get_procedure_info(
    procedure_name: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取存储过程详情"""
    # 获取参数信息
    params_result = db.execute(text("""
        SELECT PARAMETER_NAME, DATA_TYPE, PARAMETER_MODE, CHARACTER_MAXIMUM_LENGTH
        FROM INFORMATION_SCHEMA.PARAMETERS
        WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = :name
        ORDER BY ORDINAL_POSITION
    """), {"name": procedure_name})
    
    parameters = []
    for row in params_result.fetchall():
        parameters.append({
            "name": row[0],
            "data_type": row[1],
            "mode": row[2],  # IN, OUT, INOUT
            "max_length": row[3]
        })
    
    # 获取定义
    try:
        create_result = db.execute(text(f"SHOW CREATE PROCEDURE `{procedure_name}`"))
        create_row = create_result.fetchone()
        definition = create_row[2] if create_row else None
    except:
        definition = None
    
    return {
        "name": procedure_name,
        "parameters": parameters,
        "definition": definition
    }


@router.post("/procedures/call", response_model=dict)
async def call_procedure(
    request: ProcedureCallRequest,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """
    调用存储过程
    
    示例请求:
    {
        "procedure_name": "sp_patient_create",
        "params": ["张三", "M", "1990-01-01", null, "13800138000", null, null, null, "A", null]
    }
    """
    try:
        # 获取存储过程参数信息
        params_result = db.execute(text("""
            SELECT PARAMETER_NAME, PARAMETER_MODE
            FROM INFORMATION_SCHEMA.PARAMETERS
            WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = :name
            ORDER BY ORDINAL_POSITION
        """), {"name": request.procedure_name})
        
        param_info = params_result.fetchall()
        
        # 计算IN和OUT参数数量
        in_params = []
        out_count = 0
        param_idx = 0
        
        for p in param_info:
            if p[1] == "OUT":
                out_count += 1
            else:  # IN or INOUT
                if param_idx < len(request.params):
                    in_params.append(request.params[param_idx])
                else:
                    in_params.append(None)
                param_idx += 1
        
        # 调用存储过程
        result = call_procedure_with_cursor(
            db,
            request.procedure_name,
            in_params,
            out_count
        )
        
        return {
            "success": True,
            "message": "存储过程执行成功",
            "result": list(result) if result else None
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"执行失败: {str(e)}")


@router.post("/sql/execute", response_model=dict)
async def execute_sql(
    sql: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """
    执行SQL语句（仅管理员）
    
    警告：此接口具有完全数据库访问权限，请谨慎使用
    """
    try:
        result = db.execute(text(sql))
        
        # 判断是查询还是修改
        if sql.strip().upper().startswith("SELECT") or sql.strip().upper().startswith("SHOW"):
            rows = [dict(row._mapping) for row in result.fetchall()]
            return {"success": True, "type": "query", "rows": rows, "count": len(rows)}
        else:
            db.commit()
            return {"success": True, "type": "execute", "affected_rows": result.rowcount}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"SQL执行失败: {str(e)}")


@router.get("/stats", response_model=dict)
async def get_statistics(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取系统统计信息"""
    stats = {}
    
    # 各表记录数
    tables = ["department", "staff", "patient", "doctor_schedule", "registration", 
              "encounter", "prescription", "lab_order", "invoice", "payment", "admission"]
    
    for table in tables:
        try:
            result = db.execute(text(f"SELECT COUNT(*) as cnt FROM `{table}`"))
            stats[table] = result.fetchone().cnt
        except:
            stats[table] = 0
    
    # 今日统计
    result = db.execute(text("""
        SELECT 
            (SELECT COUNT(*) FROM registration WHERE DATE(registered_at) = CURDATE()) as today_registrations,
            (SELECT COUNT(*) FROM encounter WHERE DATE(started_at) = CURDATE()) as today_encounters,
            (SELECT COALESCE(SUM(amount), 0) FROM payment WHERE DATE(paid_at) = CURDATE() AND status = 'SUCCESS') as today_revenue
    """))
    today = result.fetchone()
    stats["today"] = {
        "registrations": today[0],
        "encounters": today[1],
        "revenue": float(today[2])
    }
    
    return stats


@router.get("/departments", response_model=dict)
async def list_departments(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取部门列表"""
    result = db.execute(text("""
        SELECT d.*, pd.department_name as parent_name
        FROM department d
        LEFT JOIN department pd ON pd.department_id = d.parent_department_id
        ORDER BY d.department_id
    """))
    departments = [dict(row._mapping) for row in result.fetchall()]
    return {"items": departments}


@router.get("/staff", response_model=dict)
async def list_staff(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_admin)
):
    """获取员工列表"""
    offset = (page - 1) * page_size
    
    result = db.execute(text("""
        SELECT s.*, d.department_name
        FROM staff s
        LEFT JOIN staff_department sd ON sd.staff_id = s.staff_id AND sd.is_primary = 1
        LEFT JOIN department d ON d.department_id = sd.department_id
        ORDER BY s.staff_id DESC
        LIMIT :limit OFFSET :offset
    """), {"limit": page_size, "offset": offset})
    
    staff = [dict(row._mapping) for row in result.fetchall()]
    
    count_result = db.execute(text("SELECT COUNT(*) as cnt FROM staff"))
    total = count_result.fetchone().cnt
    
    return {"items": staff, "total": total, "page": page, "page_size": page_size}
