# 社区医院门诊管理系统

本项目是一个完整的医院门诊管理系统，包含后端 API 和前端 Web 应用。

## 系统架构

- **后端**: Python FastAPI + SQLAlchemy ORM
- **前端**: React + Ant Design + Vite
- **数据库**: MySQL 9.x

## 功能特性

### 角色与权限

系统支持 8 种角色，每种角色有不同的权限：

| 角色 | 说明 | 主要权限 |
|------|------|----------|
| admin | 超级管理员 | 所有权限，可直接执行SQL |
| doctor | 医生 | 就诊、处方、检验开单 |
| nurse | 护士 | 患者管理、住院护理 |
| pharmacist | 药剂师 | 处方发药 |
| lab_tech | 检验师 | 检验结果录入和审核 |
| cashier | 收银员 | 收费、开票、退款 |
| reception | 导诊台 | 患者登记、排班查询、挂号 |
| patient | 患者 | 查看自己的就诊信息 |

### 功能模块

1. **用户认证** - 登录、角色选择、权限验证
2. **患者管理** - 患者信息增删查改
3. **排班管理** - 医生排班设置
4. **挂号管理** - 挂号、签到、取消
5. **就诊管理** - 就诊记录、诊断管理
6. **处方管理** - 开处方、发药
7. **检验管理** - 检验开单、结果录入、审核
8. **收费管理** - 费用、发票、支付、退款
9. **住院管理** - 入院、床位、出院
10. **管理员功能** - 数据库直接操作、SQL执行

### 技术亮点

- ✅ 使用 SQLAlchemy ORM 实现数据库交互
- ✅ 支持调用存储过程和游标
- ✅ 基于 JWT 的角色权限认证
- ✅ 只读字段展示修改失败标识
- ✅ 超级管理员可直接执行SQL

---

## 安装与运行（Windows）

### 前置要求

1. **Python 3.10+** - [下载地址](https://www.python.org/downloads/)
2. **Node.js 18+** - [下载地址](https://nodejs.org/)
3. **MySQL 9.x** - [下载地址](https://dev.mysql.com/downloads/mysql/)

### 步骤一：初始化数据库

1. 确保 MySQL 服务正在运行

2. 执行数据库初始化脚本：

```powershell
# 进入项目目录
cd d:\Desktop\Junior\1\dbsfn-main\dbsfn-main

# 连接 MySQL 并执行脚本（按顺序执行）
mysql -u root -p < database\schema.sql
mysql -u root -p < database\triggers.sql
mysql -u root -p < database\routines.sql
mysql -u root -p < database\security.sql
mysql -u root -p < database\seed.sql
```
mysql -u root -p --default-character-set=utf8mb4 hospital_test < seed.sql
或者一次性执行：

```powershell
mysql -u root -p -e "source database/schema.sql; source database/triggers.sql; source database/routines.sql; source database/security.sql; source database/seed.sql;"
```

### 步骤二：配置后端

1. 进入后端目录：

```powershell
cd backend
```

2. 创建 Python 虚拟环境（推荐）：

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

3. 安装依赖：

```powershell
pip install -r requirements.txt
```

4. 创建环境配置文件：

```powershell
copy .env.example .env
```

5. 编辑 `.env` 文件，配置数据库连接：

```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=hospital_test
DB_USER=root
DB_PASSWORD=your_password
SECRET_KEY=your_secret_key_here
```

6. 启动后端服务：

```powershell
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

后端服务将运行在 http://localhost:8000

### 步骤三：配置前端

1. 打开新的终端，进入前端目录：

```powershell
cd frontend
```

2. 安装依赖：

```powershell
npm install
```

3. 启动开发服务器：

```powershell
npm run dev
```

前端服务将运行在 http://localhost:3000

---

## 使用说明

### 访问系统

1. 打开浏览器访问 http://localhost:3000

2. 使用以下演示账号登录：

| 角色 | 用户名 | 密码 |
|------|--------|------|
| 超级管理员 | admin | admin123 |
| 医生 | doctor1 | doctor123 |
| 护士 | nurse1 | nurse123 |
| 药剂师 | pharmacist1 | pharm123 |
| 检验师 | labtech1 | lab123 |
| 收银员 | cashier1 | cash123 |
| 导诊台 | reception1 | recep123 |
| 患者 | patient1 | patient123 |

### API 文档

后端启动后，访问以下地址查看 API 文档：

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

### 存储过程调用示例

系统支持通过 API 调用数据库存储过程。以下是主要存储过程：

| 存储过程 | 说明 |
|----------|------|
| sp_patient_create | 创建患者 |
| sp_outpatient_register | 门诊挂号 |
| sp_prescription_create | 创建处方 |
| sp_dispense_prescription | 处方发药 |
| sp_invoice_create_for_encounter | 创建发票 |
| sp_payment_create | 创建支付 |
| sp_refund_create | 创建退款 |
| sp_lab_order_create | 创建检验单 |
| sp_lab_result_upsert | 录入检验结果 |
| sp_inpatient_admit | 入院登记 |
| sp_inpatient_discharge | 出院办理 |

管理员可在"系统管理"页面直接调用存储过程。

---

## 项目结构

```
dbsfn-main/
├── backend/                    # 后端项目
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py            # FastAPI 入口
│   │   ├── config.py          # 配置管理
│   │   ├── database.py        # 数据库连接
│   │   ├── models.py          # ORM 模型
│   │   ├── schemas.py         # Pydantic 模式
│   │   ├── auth.py            # 认证与权限
│   │   └── routers/           # API 路由
│   │       ├── auth.py        # 认证路由
│   │       ├── patients.py    # 患者管理
│   │       ├── schedules.py   # 排班管理
│   │       ├── encounters.py  # 就诊管理
│   │       ├── prescriptions.py # 处方管理
│   │       ├── lab.py         # 检验管理
│   │       ├── billing.py     # 收费管理
│   │       ├── inpatient.py   # 住院管理
│   │       └── admin.py       # 管理员功能
│   ├── requirements.txt       # Python 依赖
│   └── .env.example           # 环境变量示例
│
├── frontend/                   # 前端项目
│   ├── src/
│   │   ├── main.jsx           # React 入口
│   │   ├── App.jsx            # 主应用组件
│   │   ├── api.js             # API 封装
│   │   ├── index.css          # 全局样式
│   │   └── pages/             # 页面组件
│   │       ├── Login.jsx      # 登录页
│   │       ├── RoleSelect.jsx # 角色选择
│   │       ├── Dashboard.jsx  # 首页
│   │       ├── Patients.jsx   # 患者管理
│   │       ├── Schedules.jsx  # 排班管理
│   │       ├── Registrations.jsx # 挂号管理
│   │       ├── Encounters.jsx # 就诊管理
│   │       ├── Prescriptions.jsx # 处方管理
│   │       ├── Lab.jsx        # 检验管理
│   │       ├── Billing.jsx    # 收费管理
│   │       ├── Inpatient.jsx  # 住院管理
│   │       └── Admin.jsx      # 系统管理
│   ├── package.json           # npm 配置
│   ├── vite.config.js         # Vite 配置
│   └── index.html             # HTML 模板
│
└── database/                   # 数据库脚本
    ├── schema.sql             # 表结构
    ├── triggers.sql           # 触发器
    ├── routines.sql           # 存储过程
    ├── security.sql           # 安全配置
    └── seed.sql               # 测试数据
```

---

## 权限设计说明

### 只读字段

系统中某些字段被设置为只读，不同角色有不同的只读字段限制：

- `patient_id`, `created_at`, `created_by` - 所有角色只读
- 主键字段 - 创建后不可修改
- 审计字段 - 自动填充，不可手动修改

当用户尝试修改只读字段时，前端会显示锁定图标提示。

### 角色权限矩阵

```
功能模块        admin  doctor  nurse  pharmacist  lab_tech  cashier  reception  patient
─────────────────────────────────────────────────────────────────────────────────────────
患者管理        CRUD   R       RU     R           R         R        CRU        R(自己)
排班管理        CRUD   R       R      -           -         R        R          R
挂号管理        CRUD   R       R      -           -         R        CRU        CR(自己)
就诊管理        CRUD   RU      R      -           -         R        R          R(自己)
处方管理        CRUD   CRU     R      RU          -         R        -          R(自己)
检验管理        CRUD   CRU     R      -           RU        R        -          R(自己)
收费管理        CRUD   R       R      -           -         CRUD     R          R(自己)
住院管理        CRUD   RU      RU     -           -         -        R          R(自己)
系统管理        CRUD   -       -      -           -         -        -          -
```

C=Create, R=Read, U=Update, D=Delete

---

## 常见问题

### Q: 后端启动报错 "ModuleNotFoundError"

确保已激活虚拟环境并安装了所有依赖：

```powershell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### Q: 数据库连接失败

1. 检查 MySQL 服务是否运行
2. 检查 `.env` 文件中的数据库配置
3. 确保数据库 `hospital_test` 已创建

### Q: 前端启动报错

```powershell
# 删除 node_modules 后重新安装
Remove-Item -Recurse -Force node_modules
npm install
```

### Q: CORS 跨域问题

开发模式下，后端已配置允许所有来源。生产环境请修改 `main.py` 中的 CORS 配置。

---

## 开发说明

### 添加新的 API 路由

1. 在 `backend/app/routers/` 下创建新的路由文件
2. 在 `backend/app/main.py` 中注册路由
3. 在 `frontend/src/api.js` 中添加对应的 API 方法
4. 创建对应的页面组件

### 调用存储过程

使用 `database.py` 中的 `call_procedure_with_cursor` 函数：

```python
from ..database import call_procedure_with_cursor

result = call_procedure_with_cursor(
    db,                    # 数据库会话
    "sp_procedure_name",   # 存储过程名
    [param1, param2],      # 输入参数
    2                      # OUT 参数数量
)
# result 为元组，包含所有 OUT 参数的值
```

---

## 许可证

MIT License
