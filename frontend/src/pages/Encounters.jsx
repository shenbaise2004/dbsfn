import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Descriptions, Divider
} from 'antd';
import { EyeOutlined, EditOutlined, CheckOutlined, PlusOutlined } from '@ant-design/icons';
import { encounterApi, diagnosisApi } from '../api';
import { useUser } from '../App';

const { Title, Text } = Typography;
const { TextArea } = Input;

function Encounters() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [encounters, setEncounters] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [detailVisible, setDetailVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [currentEncounter, setCurrentEncounter] = useState(null);
  const [diagnoses, setDiagnoses] = useState([]);
  const [diagnosisModalVisible, setDiagnosisModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [diagnosisForm] = Form.useForm();
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canEdit = ['admin', 'doctor'].includes(user?.role);
  const canFinish = ['admin', 'doctor'].includes(user?.role);
  const canAddDiagnosis = ['admin', 'doctor'].includes(user?.role);

  useEffect(() => {
    fetchEncounters();
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchEncounters = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await encounterApi.list(params);
      setEncounters(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取就诊列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchDiagnoses = async (encounterId) => {
    try {
      const data = await diagnosisApi.list(encounterId);
      setDiagnoses(data.diagnoses || []);
    } catch (error) {
      console.error('获取诊断失败');
      setDiagnoses([]);
    }
  };

  const handleViewDetail = async (record) => {
    setCurrentEncounter(record);
    await fetchDiagnoses(record.encounter_id);
    setDetailVisible(true);
  };

  const handleEdit = (record) => {
    setCurrentEncounter(record);
    form.setFieldsValue({
      chief_complaint: record.chief_complaint,
      present_illness: record.present_illness,
      physical_exam: record.physical_exam,
      treatment_plan: record.treatment_plan,
    });
    setEditVisible(true);
  };

  const handleEditSubmit = async () => {
    try {
      const values = await form.validateFields();
      await encounterApi.update(currentEncounter.encounter_id, values);
      message.success('更新成功');
      setEditVisible(false);
      fetchEncounters();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '更新失败');
    }
  };

  const handleFinish = async (id) => {
    try {
      await encounterApi.finish(id);
      message.success('就诊已结束');
      fetchEncounters();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '操作失败');
    }
  };

  const handleAddDiagnosis = () => {
    diagnosisForm.resetFields();
    setDiagnosisModalVisible(true);
  };

  const handleDiagnosisSubmit = async () => {
    try {
      const values = await diagnosisForm.validateFields();
      await diagnosisApi.create(currentEncounter.encounter_id, values);
      message.success('添加诊断成功');
      setDiagnosisModalVisible(false);
      await fetchDiagnoses(currentEncounter.encounter_id);
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '添加失败');
    }
  };

  const statusConfig = {
    OPEN: { color: 'processing', text: '进行中' },
    CLOSED: { color: 'green', text: '已结束' },
    CANCELLED: { color: 'default', text: '已取消' },
  };

  const columns = [
    { title: 'ID', dataIndex: 'encounter_id', key: 'encounter_id', width: 80 },
    { title: '就诊号', dataIndex: 'encounter_no', key: 'encounter_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { title: '科室', dataIndex: 'department_name', key: 'department_name' },
    { title: '主诉', dataIndex: 'chief_complaint', key: 'chief_complaint', ellipsis: true },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const config = statusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { title: '开始时间', dataIndex: 'started_at', key: 'started_at' },
    {
      title: '操作',
      key: 'action',
      width: 250,
      render: (_, record) => (
        <Space>
          <Button 
            type="link" 
            icon={<EyeOutlined />} 
            onClick={() => handleViewDetail(record)}
          >
            详情
          </Button>
          {canEdit && record.status === 'OPEN' && (
            <Button 
              type="link" 
              icon={<EditOutlined />} 
              onClick={() => handleEdit(record)}
            >
              编辑
            </Button>
          )}
          {canFinish && record.status === 'OPEN' && (
            <Button 
              type="link" 
              icon={<CheckOutlined />} 
              onClick={() => handleFinish(record.encounter_id)}
            >
              结束
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={3}>就诊管理</Title>
      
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
          <Button onClick={fetchEncounters}>搜索</Button>
        </Space>

        <Table
          columns={columns}
          dataSource={encounters}
          rowKey="encounter_id"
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

      {/* 详情弹窗 */}
      <Modal
        title="就诊详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={700}
      >
        {currentEncounter && (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="就诊号">{currentEncounter.encounter_no}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={statusConfig[currentEncounter.status]?.color}>
                  {statusConfig[currentEncounter.status]?.text}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="患者">{currentEncounter.patient_name}</Descriptions.Item>
              <Descriptions.Item label="医生">{currentEncounter.doctor_name}</Descriptions.Item>
              <Descriptions.Item label="主诉" span={2}>{currentEncounter.chief_complaint || '-'}</Descriptions.Item>
              <Descriptions.Item label="现病史" span={2}>{currentEncounter.present_illness || '-'}</Descriptions.Item>
              <Descriptions.Item label="体格检查" span={2}>{currentEncounter.physical_exam || '-'}</Descriptions.Item>
              <Descriptions.Item label="治疗方案" span={2}>{currentEncounter.treatment_plan || '-'}</Descriptions.Item>
            </Descriptions>

            <Divider>诊断列表</Divider>
            <Table
              dataSource={diagnoses}
              rowKey="diagnosis_id"
              size="small"
              pagination={false}
              columns={[
                { title: '诊断编码', dataIndex: 'diagnosis_code', key: 'diagnosis_code' },
                { title: '诊断名称', dataIndex: 'diagnosis_name', key: 'diagnosis_name' },
                { 
                  title: '诊断类型', 
                  dataIndex: 'diagnosis_type', 
                  key: 'diagnosis_type',
                  render: (val) => val === 'PRIMARY' ? <Tag color="red">主诊断</Tag> : <Tag>次诊断</Tag>
                },
              ]}
            />
            {canAddDiagnosis && currentEncounter.status === 'OPEN' && (
              <Button 
                type="dashed" 
                icon={<PlusOutlined />} 
                onClick={handleAddDiagnosis}
                style={{ marginTop: 16 }}
                block
              >
                添加诊断
              </Button>
            )}
          </>
        )}
      </Modal>

      {/* 编辑弹窗 */}
      <Modal
        title="编辑就诊信息"
        open={editVisible}
        onOk={handleEditSubmit}
        onCancel={() => setEditVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="chief_complaint" label="主诉">
            <TextArea rows={2} />
          </Form.Item>
          <Form.Item name="present_illness" label="现病史">
            <TextArea rows={3} />
          </Form.Item>
          <Form.Item name="physical_exam" label="体格检查">
            <TextArea rows={3} />
          </Form.Item>
          <Form.Item name="treatment_plan" label="治疗方案">
            <TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 添加诊断弹窗 */}
      <Modal
        title="添加诊断"
        open={diagnosisModalVisible}
        onOk={handleDiagnosisSubmit}
        onCancel={() => setDiagnosisModalVisible(false)}
      >
        <Form form={diagnosisForm} layout="vertical">
          <Form.Item 
            name="diagnosis_code" 
            label="诊断编码"
          >
            <Input placeholder="如 J00（可选）" />
          </Form.Item>
          <Form.Item 
            name="diagnosis_name" 
            label="诊断名称"
            rules={[{ required: true, message: '请输入诊断名称' }]}
          >
            <Input placeholder="如 急性上呼吸道感染" />
          </Form.Item>
          <Form.Item name="diagnosis_type" label="诊断类型" initialValue="SECONDARY">
            <Select>
              <Select.Option value="PRIMARY">主诊断</Select.Option>
              <Select.Option value="SECONDARY">次诊断</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Encounters;
