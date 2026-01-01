import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Card, Typography, message, Select, Divider, Alert } from 'antd';
import { UserOutlined, LockOutlined, SettingOutlined } from '@ant-design/icons';
import { useUser } from '../App';
import { authApi } from '../api';

const { Title, Text } = Typography;

// 角色选项
const roleOptions = [
  { value: 'admin', label: '超级管理员' },
  { value: 'doctor', label: '医生' },
  { value: 'nurse', label: '护士' },
  { value: 'pharmacist', label: '药剂师' },
  { value: 'lab_tech', label: '检验师' },
  { value: 'cashier', label: '收银员' },
  { value: 'reception', label: '导诊台' },
  { value: 'patient', label: '患者' },
];

function Login() {
  const [loading, setLoading] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const { login } = useUser();
  const navigate = useNavigate();

  const onFinish = async (values) => {
    setLoading(true);
    try {
      const response = await authApi.login(values);
      
      const userData = {
        userId: response.user_id,
        username: values.username,
        role: values.role,
        roleName: roleOptions.find(r => r.value === values.role)?.label || values.role,
        staffId: response.staff_id,
        patientId: response.patient_id,
        displayName: response.display_name,
      };
      
      login(userData, response.access_token);
      message.success('登录成功');
      navigate('/dashboard');
    } catch (error) {
      console.error('Login error:', error);
      message.error(typeof error === 'string' ? error : '登录失败，请检查用户名和密码');
    } finally {
      setLoading(false);
    }
  };

  // 初始化演示账号
  const initDemoAccounts = async () => {
    setInitLoading(true);
    try {
      const response = await authApi.initDemoAccounts();
      message.success(response.message || '演示账号初始化成功');
      setInitialized(true);
    } catch (error) {
      console.error('Init error:', error);
      message.error(typeof error === 'string' ? error : '初始化失败');
    } finally {
      setInitLoading(false);
    }
  };

  // 演示账号快速登录
  const demoLogin = async (role) => {
    const demoCredentials = {
      admin: { username: 'admin', password: 'admin123' },
      doctor: { username: 'doctor1', password: 'doctor123' },
      nurse: { username: 'nurse1', password: 'nurse123' },
      pharmacist: { username: 'pharmacist1', password: 'pharm123' },
      lab_tech: { username: 'labtech1', password: 'lab123' },
      cashier: { username: 'cashier1', password: 'cash123' },
      reception: { username: 'reception1', password: 'recep123' },
      patient: { username: 'patient1', password: 'patient123' },
    };

    const creds = demoCredentials[role];
    if (creds) {
      await onFinish({ ...creds, role });
    }
  };

  return (
    <div className="login-container">
      <Card className="login-card">
        <Title level={2} className="login-title">
          社区医院门诊管理系统
        </Title>
        
        <Form
          name="login"
          initialValues={{ role: 'admin' }}
          onFinish={onFinish}
          size="large"
        >
          <Form.Item
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="用户名" />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="密码" />
          </Form.Item>

          <Form.Item
            name="role"
            rules={[{ required: true, message: '请选择登录角色' }]}
          >
            <Select
              placeholder="选择登录角色"
              options={roleOptions}
            />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit" loading={loading} block>
              登录
            </Button>
          </Form.Item>
        </Form>

        <div style={{ marginTop: 24 }}>
          <Divider />
          
          {!initialized && (
            <Alert
              message="首次使用提示"
              description="如果演示账号无法登录，请先点击下方按钮初始化演示账号"
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
            />
          )}
          
          <Button
            icon={<SettingOutlined />}
            onClick={initDemoAccounts}
            loading={initLoading}
            block
            style={{ marginBottom: 16 }}
          >
            初始化演示账号（首次使用请点击）
          </Button>
          
          <Title level={5} style={{ textAlign: 'center', marginBottom: 16 }}>
            演示账号快速登录
          </Title>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {roleOptions.map(role => (
              <Button
                key={role.value}
                size="small"
                onClick={() => demoLogin(role.value)}
              >
                {role.label}
              </Button>
            ))}
          </div>
          
          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              管理员账号: admin / admin123（无需初始化）
            </Text>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default Login;
