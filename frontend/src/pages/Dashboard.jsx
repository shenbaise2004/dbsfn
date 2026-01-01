import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Statistic, Typography, Spin, message } from 'antd';
import {
  UserOutlined,
  TeamOutlined,
  CalendarOutlined,
  MedicineBoxOutlined,
  DollarOutlined,
  ExperimentOutlined,
} from '@ant-design/icons';
import { useUser } from '../App';
import { adminApi } from '../api';

const { Title } = Typography;

function Dashboard() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchStats();
    }
  }, [user]);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getStats();
      setStats(data);
    } catch (error) {
      console.error('获取统计数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const roleDescriptions = {
    admin: '超级管理员，拥有系统所有权限，可以管理所有模块和数据',
    doctor: '医生角色，可以查看排班、接诊患者、开具处方和检验单',
    nurse: '护士角色，可以管理患者信息和协助医疗护理工作',
    pharmacist: '药剂师角色，可以处理处方和发药操作',
    lab_tech: '检验师角色，可以处理检验工作台和录入检验结果',
    cashier: '收银员角色，可以处理收费、开票和退款业务',
    reception: '导诊台角色，可以管理患者信息、排班查询和挂号登记',
    patient: '患者角色，可以查看自己的挂号、就诊记录和账单',
  };

  return (
    <div>
      <Title level={2}>欢迎使用社区医院门诊管理系统</Title>
      
      <Card style={{ marginBottom: 24 }}>
        <Title level={4}>当前登录信息</Title>
        <p><strong>用户名:</strong> {user?.username}</p>
        <p><strong>当前角色:</strong> {user?.roleName || user?.role}</p>
        <p><strong>角色说明:</strong> {roleDescriptions[user?.role]}</p>
      </Card>

      {user?.role === 'admin' && (
        <Spin spinning={loading}>
          {stats && (
            <>
              <Title level={4} style={{ marginBottom: 16 }}>今日统计</Title>
              <Row gutter={16} style={{ marginBottom: 24 }}>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="今日挂号"
                      value={stats.today?.registrations || 0}
                      prefix={<CalendarOutlined />}
                      valueStyle={{ color: '#1890ff' }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="今日就诊"
                      value={stats.today?.encounters || 0}
                      prefix={<MedicineBoxOutlined />}
                      valueStyle={{ color: '#52c41a' }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="今日收入"
                      value={stats.today?.revenue || 0}
                      prefix={<DollarOutlined />}
                      precision={2}
                      valueStyle={{ color: '#fa8c16' }}
                    />
                  </Card>
                </Col>
              </Row>

              <Title level={4} style={{ marginBottom: 16 }}>系统数据概览</Title>
              <Row gutter={16}>
                <Col span={6}>
                  <Card>
                    <Statistic
                      title="患者总数"
                      value={stats.patient || 0}
                      prefix={<UserOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={6}>
                  <Card>
                    <Statistic
                      title="员工总数"
                      value={stats.staff || 0}
                      prefix={<TeamOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={6}>
                  <Card>
                    <Statistic
                      title="就诊记录"
                      value={stats.encounter || 0}
                      prefix={<MedicineBoxOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={6}>
                  <Card>
                    <Statistic
                      title="发票数量"
                      value={stats.invoice || 0}
                      prefix={<DollarOutlined />}
                    />
                  </Card>
                </Col>
              </Row>
            </>
          )}
        </Spin>
      )}

      {user?.role !== 'admin' && (
        <Card>
          <Title level={4}>快捷操作</Title>
          <p>请使用左侧菜单导航到您需要操作的功能模块。</p>
          <ul>
            {user?.role === 'doctor' && (
              <>
                <li>就诊管理 - 查看和处理待诊患者</li>
                <li>处方管理 - 开具处方</li>
                <li>检验管理 - 开具检验单</li>
              </>
            )}
            {user?.role === 'reception' && (
              <>
                <li>患者管理 - 登记新患者</li>
                <li>挂号管理 - 为患者挂号</li>
              </>
            )}
            {user?.role === 'pharmacist' && (
              <li>处方管理 - 处理和发放处方药品</li>
            )}
            {user?.role === 'lab_tech' && (
              <li>检验管理 - 录入和审核检验结果</li>
            )}
            {user?.role === 'cashier' && (
              <li>收费管理 - 处理收费和开票</li>
            )}
            {user?.role === 'patient' && (
              <>
                <li>挂号管理 - 查看挂号记录</li>
                <li>就诊管理 - 查看就诊历史</li>
                <li>收费管理 - 查看账单</li>
              </>
            )}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default Dashboard;
