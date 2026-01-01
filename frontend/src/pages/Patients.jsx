import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, DatePicker, 
  message, Card, Typography, Tag, Popconfirm, Tooltip
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, LockOutlined, SearchOutlined } from '@ant-design/icons';
import { patientApi } from '../api';
import { useUser } from '../App';
import dayjs from 'dayjs';

const { Title } = Typography;

// 只读字段标识
const READONLY_FIELDS = ['patient_id', 'created_at', 'created_by'];

function Patients() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [modalVisible, setModalVisible] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  // 权限检查
  const canCreate = ['admin', 'reception', 'nurse'].includes(user?.role);
  const canEdit = ['admin', 'reception', 'nurse'].includes(user?.role);
  const canDelete = user?.role === 'admin';

  useEffect(() => {
    fetchPatients();
  }, [pagination.current, pagination.pageSize]);

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        search: searchText || undefined,
      };
      const data = await patientApi.list(params);
      setPatients(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取患者列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPagination(prev => ({ ...prev, current: 1 }));
    fetchPatients();
  };

  const handleAdd = () => {
    setEditingPatient(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (record) => {
    setEditingPatient(record);
    form.setFieldsValue({
      ...record,
      birth_date: record.birth_date ? dayjs(record.birth_date) : null,
    });
    setModalVisible(true);
  };

  const handleDelete = async (id) => {
    try {
      await patientApi.delete(id);
      message.success('删除成功');
      fetchPatients();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '删除失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data = {
        ...values,
        birth_date: values.birth_date?.format('YYYY-MM-DD'),
      };

      if (editingPatient) {
        await patientApi.update(editingPatient.patient_id, data);
        message.success('更新成功');
      } else {
        await patientApi.create(data);
        message.success('创建成功');
      }
      setModalVisible(false);
      fetchPatients();
    } catch (error) {
      if (error.errorFields) return; // 表单验证错误
      message.error(typeof error === 'string' ? error : '操作失败');
    }
  };

  const columns = [
    { title: 'ID', dataIndex: 'patient_id', key: 'patient_id', width: 80 },
    { title: '姓名', dataIndex: 'patient_name', key: 'patient_name' },
    { 
      title: '性别', 
      dataIndex: 'gender', 
      key: 'gender',
      render: (val) => val === 'M' ? '男' : val === 'F' ? '女' : '其他'
    },
    { title: '出生日期', dataIndex: 'birth_date', key: 'birth_date' },
    { title: '身份证号', dataIndex: 'id_card', key: 'id_card' },
    { title: '电话', dataIndex: 'phone', key: 'phone' },
    { 
      title: '血型', 
      dataIndex: 'blood_type', 
      key: 'blood_type',
      render: (val) => val ? <Tag>{val}</Tag> : '-'
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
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
          {canDelete && (
            <Popconfirm
              title="确定删除此患者吗？"
              onConfirm={() => handleDelete(record.patient_id)}
            >
              <Button type="link" danger icon={<DeleteOutlined />}>
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  // 渲染表单项，带只读标识
  const renderFormItem = (name, label, component, rules = []) => {
    const isReadonly = editingPatient && READONLY_FIELDS.includes(name);
    return (
      <Form.Item
        name={name}
        label={
          <span>
            {label}
            {isReadonly && (
              <Tooltip title="此字段为只读，不可修改">
                <LockOutlined className="readonly-badge" />
              </Tooltip>
            )}
          </span>
        }
        rules={isReadonly ? [] : rules}
      >
        {isReadonly ? (
          <Input disabled className="readonly-field" />
        ) : (
          component
        )}
      </Form.Item>
    );
  };

  return (
    <div>
      <Title level={3}>患者管理</Title>
      
      <Card style={{ marginBottom: 16 }}>
        <Space style={{ marginBottom: 16 }}>
          <Input
            placeholder="搜索姓名/身份证/电话"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onPressEnter={handleSearch}
            style={{ width: 250 }}
          />
          <Button icon={<SearchOutlined />} onClick={handleSearch}>
            搜索
          </Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增患者
            </Button>
          )}
        </Space>

        <Table
          columns={columns}
          dataSource={patients}
          rowKey="patient_id"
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
        title={editingPatient ? '编辑患者' : '新增患者'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          {renderFormItem('patient_name', '姓名', <Input />, [{ required: true, message: '请输入姓名' }])}
          {renderFormItem('gender', '性别', (
            <Select>
              <Select.Option value="M">男</Select.Option>
              <Select.Option value="F">女</Select.Option>
              <Select.Option value="O">其他</Select.Option>
            </Select>
          ), [{ required: true, message: '请选择性别' }])}
          {renderFormItem('birth_date', '出生日期', <DatePicker style={{ width: '100%' }} />)}
          {renderFormItem('id_card', '身份证号', <Input />)}
          {renderFormItem('phone', '联系电话', <Input />)}
          {renderFormItem('address', '地址', <Input.TextArea rows={2} />)}
          {renderFormItem('emergency_contact', '紧急联系人', <Input />)}
          {renderFormItem('emergency_phone', '紧急联系电话', <Input />)}
          {renderFormItem('blood_type', '血型', (
            <Select allowClear>
              <Select.Option value="A">A</Select.Option>
              <Select.Option value="B">B</Select.Option>
              <Select.Option value="AB">AB</Select.Option>
              <Select.Option value="O">O</Select.Option>
            </Select>
          ))}
          {renderFormItem('allergy', '过敏史', <Input.TextArea rows={2} />)}
        </Form>
      </Modal>
    </div>
  );
}

export default Patients;
