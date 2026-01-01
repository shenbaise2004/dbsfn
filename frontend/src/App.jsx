import React, { useState, useEffect, createContext, useContext } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Layout, Menu, message, Spin, Avatar, Dropdown, Space } from 'antd';
import {
  UserOutlined,
  TeamOutlined,
  CalendarOutlined,
  MedicineBoxOutlined,
  ExperimentOutlined,
  DollarOutlined,
  HomeOutlined,
  SettingOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from '@ant-design/icons';

// 页面组件
import Login from './pages/Login';
import RoleSelect from './pages/RoleSelect';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
import Schedules from './pages/Schedules';
import Registrations from './pages/Registrations';
import Encounters from './pages/Encounters';
import Prescriptions from './pages/Prescriptions';
import Lab from './pages/Lab';
import Billing from './pages/Billing';
import Inpatient from './pages/Inpatient';
import Admin from './pages/Admin';

const { Header, Sider, Content } = Layout;

// 用户上下文
export const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

// 角色对应的菜单项
const roleMenus = {
  admin: ['dashboard', 'patients', 'schedules', 'registrations', 'encounters', 'prescriptions', 'lab', 'billing', 'inpatient', 'admin'],
  doctor: ['dashboard', 'schedules', 'encounters', 'prescriptions', 'lab'],
  nurse: ['dashboard', 'patients', 'encounters', 'inpatient'],
  pharmacist: ['dashboard', 'prescriptions'],
  lab_tech: ['dashboard', 'lab'],
  cashier: ['dashboard', 'billing'],
  reception: ['dashboard', 'patients', 'schedules', 'registrations'],
  patient: ['dashboard', 'registrations', 'encounters', 'billing'],
};

// 菜单项配置
const menuItems = [
  { key: 'dashboard', icon: <HomeOutlined />, label: '首页', path: '/dashboard' },
  { key: 'patients', icon: <UserOutlined />, label: '患者管理', path: '/patients' },
  { key: 'schedules', icon: <CalendarOutlined />, label: '排班管理', path: '/schedules' },
  { key: 'registrations', icon: <TeamOutlined />, label: '挂号管理', path: '/registrations' },
  { key: 'encounters', icon: <MedicineBoxOutlined />, label: '就诊管理', path: '/encounters' },
  { key: 'prescriptions', icon: <MedicineBoxOutlined />, label: '处方管理', path: '/prescriptions' },
  { key: 'lab', icon: <ExperimentOutlined />, label: '检验管理', path: '/lab' },
  { key: 'billing', icon: <DollarOutlined />, label: '收费管理', path: '/billing' },
  { key: 'inpatient', icon: <HomeOutlined />, label: '住院管理', path: '/inpatient' },
  { key: 'admin', icon: <SettingOutlined />, label: '系统管理', path: '/admin' },
];

// 主布局组件
function MainLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useUser();
  const navigate = useNavigate();

  // 获取当前角色可见的菜单
  const visibleMenus = user ? roleMenus[user.role] || [] : [];
  const filteredMenuItems = menuItems.filter(item => visibleMenus.includes(item.key));

  const handleMenuClick = ({ key }) => {
    const item = menuItems.find(m => m.key === key);
    if (item) {
      navigate(item.path);
    }
  };

  const userMenuItems = [
    {
      key: 'role',
      label: `当前角色: ${user?.roleName || user?.role}`,
      disabled: true,
    },
    { type: 'divider' },
    {
      key: 'switch-role',
      label: '切换角色',
      onClick: () => navigate('/role-select'),
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: logout,
    },
  ];

  return (
    <Layout className="app-layout">
      <Sider trigger={null} collapsible collapsed={collapsed}>
        <div className="logo">
          {collapsed ? '医院' : '门诊管理系统'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname.slice(1) || 'dashboard']}
          items={filteredMenuItems.map(item => ({
            key: item.key,
            icon: item.icon,
            label: item.label,
          }))}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header style={{ padding: '0 16px', background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {React.createElement(collapsed ? MenuUnfoldOutlined : MenuFoldOutlined, {
            className: 'trigger',
            onClick: () => setCollapsed(!collapsed),
            style: { fontSize: 18, cursor: 'pointer' }
          })}
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar icon={<UserOutlined />} />
              <span>{user?.username || '用户'}</span>
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ margin: '24px 16px', padding: 24, background: '#fff', minHeight: 280 }}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}

// 受保护的路由
function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useUser();

  if (loading) {
    return <Spin size="large" style={{ display: 'block', margin: '100px auto' }} />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    message.error('您没有权限访问此页面');
    return <Navigate to="/dashboard" replace />;
  }

  return <MainLayout>{children}</MainLayout>;
}

// 主应用组件
function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    // 检查本地存储的用户信息
    const storedUser = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    
    if (storedUser && token) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
      }
    }
    setLoading(false);
  }, []);

  const login = (userData, token) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    navigate('/login');
    message.success('已退出登录');
  };

  const updateRole = (role, roleName) => {
    const newUser = { ...user, role, roleName };
    localStorage.setItem('user', JSON.stringify(newUser));
    setUser(newUser);
  };

  return (
    <UserContext.Provider value={{ user, loading, login, logout, updateRole }}>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
        <Route path="/role-select" element={user ? <RoleSelect /> : <Navigate to="/login" />} />
        
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/patients" element={<ProtectedRoute><Patients /></ProtectedRoute>} />
        <Route path="/schedules" element={<ProtectedRoute><Schedules /></ProtectedRoute>} />
        <Route path="/registrations" element={<ProtectedRoute><Registrations /></ProtectedRoute>} />
        <Route path="/encounters" element={<ProtectedRoute><Encounters /></ProtectedRoute>} />
        <Route path="/prescriptions" element={<ProtectedRoute><Prescriptions /></ProtectedRoute>} />
        <Route path="/lab" element={<ProtectedRoute><Lab /></ProtectedRoute>} />
        <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
        <Route path="/inpatient" element={<ProtectedRoute><Inpatient /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><Admin /></ProtectedRoute>} />
        
        <Route path="/" element={<Navigate to={user ? "/dashboard" : "/login"} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </UserContext.Provider>
  );
}

export default App;
