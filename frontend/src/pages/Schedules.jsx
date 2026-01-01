import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, DatePicker, TimePicker,
  message, Card, Typography, Tag, InputNumber
} from 'antd';
import { PlusOutlined, EditOutlined, SearchOutlined } from '@ant-design/icons';
import { scheduleApi } from '../api';
import { useUser } from '../App';
import dayjs from 'dayjs';

const { Title } = Typography;

function Schedules() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [form] = Form.useForm();
  const [filters, setFilters] = useState({ date: null, department_id: null });

  // 权限检查
  const canCreate = ['admin', 'reception'].includes(user?.role);
  const canEdit = ['admin', 'reception'].includes(user?.role);

  useEffect(() => {
    fetchSchedules();
  }, [pagination.current, pagination.pageSize, filters]);

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        schedule_date: filters.date?.format('YYYY-MM-DD'),
        department_id: filters.department_id,
      };
      const data = await scheduleApi.list(params);
      setSchedules(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取排班列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingSchedule(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (record) => {
    setEditingSchedule(record);
    form.setFieldsValue({
      ...record,
      schedule_date: record.schedule_date ? dayjs(record.schedule_date) : null,
      start_time: record.start_time ? dayjs(record.start_time, 'HH:mm:ss') : null,
      end_time: record.end_time ? dayjs(record.end_time, 'HH:mm:ss') : null,
    });
    setModalVisible(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data = {
        ...values,
        schedule_date: values.schedule_date?.format('YYYY-MM-DD'),
        start_time: values.start_time?.format('HH:mm:ss'),
        end_time: values.end_time?.format('HH:mm:ss'),
      };

      if (editingSchedule) {
        await scheduleApi.update(editingSchedule.schedule_id, data);
        message.success('更新成功');
      } else {
        await scheduleApi.create(data);
        message.success('创建成功');
      }
      setModalVisible(false);
      fetchSchedules();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '操作失败');
    }
  };

  const columns = [
    { title: 'ID', dataIndex: 'schedule_id', key: 'schedule_id', width: 80 },
    { title: '日期', dataIndex: 'schedule_date', key: 'schedule_date' },
    { title: '医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { title: '科室', dataIndex: 'department_name', key: 'department_name' },
    { 
      title: '时间段', 
      key: 'time_period',
      render: (_, record) => `${record.start_time || ''} - ${record.end_time || ''}`
    },
    { 
      title: '号源',
      key: 'quota',
      render: (_, record) => (
        <span>
          已挂 <Tag color="blue">{record.booked || 0}</Tag> / 
          总数 <Tag>{record.max_patients || 0}</Tag>
        </span>
      )
    },
    { 
      title: '挂号费', 
      dataIndex: 'registration_fee', 
      key: 'registration_fee',
      render: (val) => `¥${val || 0}`
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const colors = { OPEN: 'green', CLOSED: 'default', FULL: 'red' };
        const labels = { OPEN: '开放', CLOSED: '关闭', FULL: '已满' };
        return <Tag color={colors[status]}>{labels[status] || status}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_, record) => (
        <Space>
          {canEdit && (
            <Button 
              type="link" 
              icon={<EditOutlined />} 
              onClick={() => handleEdit(record)}
            >
              编辑
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={3}>排班管理</Title>
      
      <Card style={{ marginBottom: 16 }}>
        <Space style={{ marginBottom: 16 }}>
          <DatePicker
            placeholder="选择日期"
            value={filters.date}
            onChange={(date) => setFilters({ ...filters, date })}
          />
          <Button icon={<SearchOutlined />} onClick={fetchSchedules}>
            搜索
          </Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增排班
            </Button>
          )}
        </Space>

        <Table
          columns={columns}
          dataSource={schedules}
          rowKey="schedule_id"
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
        title={editingSchedule ? '编辑排班' : '新增排班'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={500}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="doctor_id"
            label="医生ID"
            rules={[{ required: true, message: '请输入医生ID' }]}
          >
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="department_id"
            label="科室ID"
            rules={[{ required: true, message: '请输入科室ID' }]}
          >
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="schedule_date"
            label="排班日期"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="start_time"
            label="开始时间"
            rules={[{ required: true, message: '请选择开始时间' }]}
          >
            <TimePicker style={{ width: '100%' }} format="HH:mm" />
          </Form.Item>
          <Form.Item
            name="end_time"
            label="结束时间"
            rules={[{ required: true, message: '请选择结束时间' }]}
          >
            <TimePicker style={{ width: '100%' }} format="HH:mm" />
          </Form.Item>
          <Form.Item
            name="max_patients"
            label="最大挂号数"
            rules={[{ required: true, message: '请输入最大挂号数' }]}
          >
            <InputNumber min={1} max={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="registration_fee"
            label="挂号费"
          >
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Schedules;
