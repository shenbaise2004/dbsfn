import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, InputNumber
} from 'antd';
import { PlusOutlined, CheckOutlined, CloseOutlined, SearchOutlined } from '@ant-design/icons';
import { registrationApi, scheduleApi } from '../api';
import { useUser } from '../App';

const { Title } = Typography;

function Registrations() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [registrations, setRegistrations] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [modalVisible, setModalVisible] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [form] = Form.useForm();
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canCreate = ['admin', 'reception', 'patient'].includes(user?.role);
  const canCheckin = ['admin', 'reception'].includes(user?.role);
  const canCancel = ['admin', 'reception'].includes(user?.role);

  useEffect(() => {
    fetchRegistrations();
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchRegistrations = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await registrationApi.list(params);
      setRegistrations(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取挂号列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchSchedules = async () => {
    try {
      const data = await scheduleApi.list({ page: 1, page_size: 100 });
      setSchedules(data.items.filter(s => s.status === 'OPEN'));
    } catch (error) {
      console.error('获取排班失败');
    }
  };

  const handleAdd = () => {
    fetchSchedules();
    form.resetFields();
    setModalVisible(true);
  };

  const handleCheckin = async (id) => {
    try {
      await registrationApi.checkin(id);
      message.success('签到成功');
      fetchRegistrations();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '签到失败');
    }
  };

  const handleCancel = async (id) => {
    try {
      await registrationApi.cancel(id);
      message.success('取消成功');
      fetchRegistrations();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '取消失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      await registrationApi.create(values);
      message.success('挂号成功');
      setModalVisible(false);
      fetchRegistrations();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '挂号失败');
    }
  };

  const statusConfig = {
    CONFIRMED: { color: 'blue', text: '已确认' },
    COMPLETED: { color: 'green', text: '已完成' },
    CANCELLED: { color: 'default', text: '已取消' },
  };

  const columns = [
    { title: 'ID', dataIndex: 'registration_id', key: 'registration_id', width: 80 },
    { title: '挂号单号', dataIndex: 'registration_no', key: 'registration_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { title: '科室', dataIndex: 'department_name', key: 'department_name' },
    { title: '排班日期', dataIndex: 'schedule_date', key: 'schedule_date' },
    { 
      title: '序号', 
      dataIndex: 'queue_number', 
      key: 'queue_number',
      render: (val) => <Tag color="blue">{val}</Tag>
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const config = statusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { title: '挂号时间', dataIndex: 'registered_at', key: 'registered_at' },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space>
          {canCheckin && record.status === 'CONFIRMED' && (
            <Button 
              type="link" 
              icon={<CheckOutlined />} 
              onClick={() => handleCheckin(record.registration_id)}
            >
              签到
            </Button>
          )}
          {canCancel && record.status === 'CONFIRMED' && (
            <Button 
              type="link" 
              danger
              icon={<CloseOutlined />} 
              onClick={() => handleCancel(record.registration_id)}
            >
              取消
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={3}>挂号管理</Title>
      
      <Card style={{ marginBottom: 16 }}>
        <Space style={{ marginBottom: 16 }}>
          <Select
            placeholder="筛选状态"
            style={{ width: 150 }}
            allowClear
            value={statusFilter}
            onChange={setStatusFilter}
          >
            {Object.entries(statusConfig).map(([key, val]) => (
              <Select.Option key={key} value={key}>{val.text}</Select.Option>
            ))}
          </Select>
          <Button icon={<SearchOutlined />} onClick={fetchRegistrations}>
            搜索
          </Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增挂号
            </Button>
          )}
        </Space>

        <Table
          columns={columns}
          dataSource={registrations}
          rowKey="registration_id"
          loading={loading}
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条`,
            onChange: (page, pageSize) => {
              setPagination({ ...pagination, current: page, pageSize });
            },
          }}
        />
      </Card>

      <Modal
        title="新增挂号"
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={500}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="patient_id"
            label="患者ID"
            rules={[{ required: true, message: '请输入患者ID' }]}
          >
            <InputNumber style={{ width: '100%' }} placeholder="输入患者ID" />
          </Form.Item>
          <Form.Item
            name="schedule_id"
            label="选择排班"
            rules={[{ required: true, message: '请选择排班' }]}
          >
            <Select placeholder="选择可用排班">
              {schedules.map(s => (
                <Select.Option key={s.schedule_id} value={s.schedule_id}>
                  {s.schedule_date} | {s.doctor_name} | {s.department_name} | 
                  剩余: {s.max_patients - (s.booked || 0)}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Registrations;
