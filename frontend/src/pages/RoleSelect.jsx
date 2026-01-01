import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Typography, message } from 'antd';
import {
  UserOutlined,
  MedicineBoxOutlined,
  HeartOutlined,
  ExperimentOutlined,
  DollarOutlined,
  TeamOutlined,
  SettingOutlined,
  IdcardOutlined,
} from '@ant-design/icons';
import { useUser } from '../App';

const { Title } = Typography;

const roles = [
  { key: 'admin', name: '超级管理员', icon: <SettingOutlined />, color: '#722ed1' },
  { key: 'doctor', name: '医生', icon: <MedicineBoxOutlined />, color: '#1890ff' },
  { key: 'nurse', name: '护士', icon: <HeartOutlined />, color: '#eb2f96' },
  { key: 'pharmacist', name: '药剂师', icon: <MedicineBoxOutlined />, color: '#52c41a' },
  { key: 'lab_tech', name: '检验师', icon: <ExperimentOutlined />, color: '#faad14' },
  { key: 'cashier', name: '收银员', icon: <DollarOutlined />, color: '#13c2c2' },
  { key: 'reception', name: '导诊台', icon: <TeamOutlined />, color: '#fa8c16' },
  { key: 'patient', name: '患者', icon: <IdcardOutlined />, color: '#2f54eb' },
];

function RoleSelect() {
  const { updateRole } = useUser();
  const navigate = useNavigate();

  const handleRoleSelect = (role) => {
    updateRole(role.key, role.name);
    message.success(`已切换到${role.name}角色`);
    navigate('/dashboard');
  };

  return (
    <div className="role-select-container">
      <Title level={2} style={{ color: 'white', marginBottom: 24 }}>
        选择登录角色
      </Title>
      <div className="role-grid">
        {roles.map(role => (
          <Card
            key={role.key}
            className="role-card"
            hoverable
            onClick={() => handleRoleSelect(role)}
          >
            <div className="role-icon" style={{ color: role.color }}>
              {role.icon}
            </div>
            <div className="role-name">{role.name}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default RoleSelect;
