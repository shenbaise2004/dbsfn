import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Tabs, Descriptions, InputNumber
} from 'antd';
import { EyeOutlined, PlusOutlined, CheckOutlined, SwapOutlined } from '@ant-design/icons';
import { inpatientApi } from '../api';
import { useUser } from '../App';

const { Title } = Typography;
const { TabPane } = Tabs;

function Inpatient() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [admissions, setAdmissions] = useState([]);
  const [beds, setBeds] = useState([]);
  const [wards, setWards] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [admitModalVisible, setAdmitModalVisible] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [transferVisible, setTransferVisible] = useState(false);
  const [currentAdmission, setCurrentAdmission] = useState(null);
  const [form] = Form.useForm();
  const [transferForm] = Form.useForm();
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canAdmit = ['admin', 'nurse', 'doctor'].includes(user?.role);
  const canDischarge = ['admin', 'doctor'].includes(user?.role);
  const canTransfer = ['admin', 'nurse'].includes(user?.role);

  useEffect(() => {
    fetchAdmissions();
    fetchBeds();
    fetchWards();
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchAdmissions = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await inpatientApi.listAdmissions(params);
      setAdmissions(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取住院列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchBeds = async () => {
    try {
      const data = await inpatientApi.listBeds({ page: 1, page_size: 200 });
      setBeds(data.items);
    } catch (error) {
      console.error('获取床位失败');
    }
  };

  const fetchWards = async () => {
    try {
      const data = await inpatientApi.listWards({});
      setWards(data.items);
    } catch (error) {
      console.error('获取病区失败');
    }
  };

  const handleAdmit = () => {
    form.resetFields();
    setAdmitModalVisible(true);
  };

  const handleAdmitSubmit = async () => {
    try {
      const values = await form.validateFields();
      await inpatientApi.admit(values);
      message.success('入院登记成功');
      setAdmitModalVisible(false);
      fetchAdmissions();
      fetchBeds();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '入院登记失败');
    }
  };

  const handleViewDetail = (record) => {
    setCurrentAdmission(record);
    setDetailVisible(true);
  };

  const handleDischarge = async (id) => {
    try {
      await inpatientApi.discharge(id);
      message.success('出院成功');
      fetchAdmissions();
      fetchBeds();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '出院失败');
    }
  };

  const handleTransfer = (record) => {
    setCurrentAdmission(record);
    transferForm.resetFields();
    setTransferVisible(true);
  };

  const handleTransferSubmit = async () => {
    try {
      const values = await transferForm.validateFields();
      await inpatientApi.transferBed(currentAdmission.admission_id, values);
      message.success('转床成功');
      setTransferVisible(false);
      fetchAdmissions();
      fetchBeds();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '转床失败');
    }
  };

  const statusConfig = {
    ADMITTED: { color: 'processing', text: '在院' },
    DISCHARGED: { color: 'green', text: '已出院' },
    CANCELLED: { color: 'default', text: '已取消' },
  };

  const admissionColumns = [
    { title: 'ID', dataIndex: 'admission_id', key: 'admission_id', width: 80 },
    { title: '住院号', dataIndex: 'admission_no', key: 'admission_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '科室', dataIndex: 'department_name', key: 'department_name' },
    { title: '主治医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { title: '病区', dataIndex: 'ward_name', key: 'ward_name' },
    { title: '床位', dataIndex: 'bed_no', key: 'bed_no' },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const config = statusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { title: '入院时间', dataIndex: 'admitted_at', key: 'admitted_at' },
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
          {canTransfer && record.status === 'ADMITTED' && (
            <Button 
              type="link" 
              icon={<SwapOutlined />} 
              onClick={() => handleTransfer(record)}
            >
              转床
            </Button>
          )}
          {canDischarge && record.status === 'ADMITTED' && (
            <Button 
              type="link" 
              icon={<CheckOutlined />} 
              onClick={() => handleDischarge(record.admission_id)}
            >
              出院
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const bedColumns = [
    { title: 'ID', dataIndex: 'bed_id', key: 'bed_id', width: 80 },
    { title: '床位号', dataIndex: 'bed_no', key: 'bed_no' },
    { title: '病区', dataIndex: 'ward_name', key: 'ward_name' },
    { 
      title: '状态', 
      dataIndex: 'bed_status', 
      key: 'bed_status',
      render: (status) => {
        const colors = { AVAILABLE: 'green', MAINTENANCE: 'orange', DISABLED: 'default' };
        const labels = { AVAILABLE: '可用', MAINTENANCE: '维护中', DISABLED: '停用' };
        return <Tag color={colors[status]}>{labels[status] || status}</Tag>;
      }
    },
    { title: '床位类型', dataIndex: 'bed_type', key: 'bed_type' },
  ];

  const wardColumns = [
    { title: 'ID', dataIndex: 'ward_id', key: 'ward_id', width: 80 },
    { title: '病区名称', dataIndex: 'ward_name', key: 'ward_name' },
    { title: '科室', dataIndex: 'department_name', key: 'department_name' },
    { title: '楼层', dataIndex: 'floor', key: 'floor' },
    { title: '总床位', dataIndex: 'total_beds', key: 'total_beds' },
    { title: '空闲床位', dataIndex: 'available_beds', key: 'available_beds' },
  ];

  return (
    <div>
      <Title level={3}>住院管理</Title>
      
      <Tabs defaultActiveKey="admissions">
        <TabPane tab="住院记录" key="admissions">
          <Card>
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
              <Button onClick={fetchAdmissions}>搜索</Button>
              {canAdmit && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleAdmit}>
                  入院登记
                </Button>
              )}
            </Space>

            <Table
              columns={admissionColumns}
              dataSource={admissions}
              rowKey="admission_id"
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
        </TabPane>

        <TabPane tab="床位管理" key="beds">
          <Card>
            <Table
              columns={bedColumns}
              dataSource={beds}
              rowKey="bed_id"
            />
          </Card>
        </TabPane>

        <TabPane tab="病区列表" key="wards">
          <Card>
            <Table
              columns={wardColumns}
              dataSource={wards}
              rowKey="ward_id"
            />
          </Card>
        </TabPane>
      </Tabs>

      {/* 入院登记弹窗 */}
      <Modal
        title="入院登记"
        open={admitModalVisible}
        onOk={handleAdmitSubmit}
        onCancel={() => setAdmitModalVisible(false)}
        width={500}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="patient_id"
            label="患者ID"
            rules={[{ required: true, message: '请输入患者ID' }]}
          >
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="department_id"
            label="入院科室ID"
            rules={[{ required: true, message: '请输入科室ID' }]}
          >
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="attending_doctor_id"
            label="主治医生ID"
            rules={[{ required: true, message: '请输入主治医生ID' }]}
          >
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="ward_id"
            label="病区"
            rules={[{ required: true, message: '请选择病区' }]}
          >
            <Select placeholder="选择病区">
              {wards.map(w => (
                <Select.Option key={w.ward_id} value={w.ward_id}>
                  {w.ward_name} (空闲: {w.available_beds})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="bed_id"
            label="床位"
          >
            <Select placeholder="选择床位（可选，不选则自动分配）" allowClear>
              {beds.filter(b => b.bed_status === 'AVAILABLE').map(b => (
                <Select.Option key={b.bed_id} value={b.bed_id}>
                  {b.ward_name} - {b.bed_no}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 详情弹窗 */}
      <Modal
        title="住院详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={600}
      >
        {currentAdmission && (
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label="住院号">{currentAdmission.admission_no}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={statusConfig[currentAdmission.status]?.color}>
                {statusConfig[currentAdmission.status]?.text}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="患者">{currentAdmission.patient_name}</Descriptions.Item>
            <Descriptions.Item label="科室">{currentAdmission.department_name}</Descriptions.Item>
            <Descriptions.Item label="主治医生">{currentAdmission.doctor_name}</Descriptions.Item>
            <Descriptions.Item label="病区">{currentAdmission.ward_name}</Descriptions.Item>
            <Descriptions.Item label="床位">{currentAdmission.bed_no}</Descriptions.Item>
            <Descriptions.Item label="入院时间">{currentAdmission.admitted_at}</Descriptions.Item>
            {currentAdmission.discharged_at && (
              <Descriptions.Item label="出院时间" span={2}>{currentAdmission.discharged_at}</Descriptions.Item>
            )}
            {currentAdmission.note && (
              <Descriptions.Item label="备注" span={2}>{currentAdmission.note}</Descriptions.Item>
            )}
          </Descriptions>
        )}
      </Modal>

      {/* 转床弹窗 */}
      <Modal
        title="转床"
        open={transferVisible}
        onOk={handleTransferSubmit}
        onCancel={() => setTransferVisible(false)}
      >
        <Form form={transferForm} layout="vertical">
          <p><strong>当前患者：</strong>{currentAdmission?.patient_name}</p>
          <p><strong>当前床位：</strong>{currentAdmission?.ward_name} - {currentAdmission?.bed_no}</p>
          <Form.Item
            name="new_bed_id"
            label="新床位"
            rules={[{ required: true, message: '请选择新床位' }]}
          >
            <Select placeholder="选择新床位">
              {beds.filter(b => b.bed_status === 'AVAILABLE').map(b => (
                <Select.Option key={b.bed_id} value={b.bed_id}>
                  {b.ward_name} - {b.bed_no}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="reason" label="转床原因">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Inpatient;
