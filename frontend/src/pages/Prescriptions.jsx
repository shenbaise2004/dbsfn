import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Tabs, Descriptions, InputNumber
} from 'antd';
import { EyeOutlined, PlusOutlined, CheckOutlined, SearchOutlined } from '@ant-design/icons';
import { prescriptionApi, drugApi } from '../api';
import { useUser } from '../App';

const { Title } = Typography;
const { TabPane } = Tabs;

function Prescriptions() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [prescriptions, setPrescriptions] = useState([]);
  const [drugs, setDrugs] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [drugPagination, setDrugPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [dispenseVisible, setDispenseVisible] = useState(false);
  const [currentPrescription, setCurrentPrescription] = useState(null);
  const [prescriptionItems, setPrescriptionItems] = useState([{ drug_id: null, quantity: 1, dosage: '', frequency: '' }]);
  const [form] = Form.useForm();
  const [drugSearchText, setDrugSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canCreate = ['admin', 'doctor'].includes(user?.role);
  const canDispense = ['admin', 'pharmacist'].includes(user?.role);

  useEffect(() => {
    fetchPrescriptions();
    fetchDrugs();
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchPrescriptions = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await prescriptionApi.list(params);
      setPrescriptions(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取处方列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchDrugs = async () => {
    try {
      const params = {
        page: drugPagination.current,
        page_size: drugPagination.pageSize,
        search: drugSearchText || undefined,
      };
      const data = await drugApi.list(params);
      setDrugs(data.items);
      setDrugPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      console.error('获取药品失败');
    }
  };

  const handleViewDetail = async (record) => {
    try {
      const data = await prescriptionApi.get(record.prescription_id);
      setCurrentPrescription(data);
      setDetailVisible(true);
    } catch (error) {
      message.error('获取详情失败');
    }
  };

  const handleCreate = () => {
    form.resetFields();
    setPrescriptionItems([{ drug_id: null, quantity: 1, dosage: '', frequency: '' }]);
    setCreateModalVisible(true);
  };

  const handleAddItem = () => {
    setPrescriptionItems([...prescriptionItems, { drug_id: null, quantity: 1, dosage: '', frequency: '' }]);
  };

  const handleRemoveItem = (index) => {
    if (prescriptionItems.length > 1) {
      const newItems = prescriptionItems.filter((_, i) => i !== index);
      setPrescriptionItems(newItems);
    }
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...prescriptionItems];
    newItems[index][field] = value;
    setPrescriptionItems(newItems);
  };

  const handleCreateSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data = {
        encounter_id: values.encounter_id,
        doctor_id: values.doctor_id || user?.staffId,
        prescription_type: values.prescription_type || 'WESTERN',
        items: prescriptionItems.filter(item => item.drug_id),
      };
      
      if (data.items.length === 0) {
        message.error('请至少添加一个药品');
        return;
      }

      await prescriptionApi.create(data);
      message.success('处方创建成功');
      setCreateModalVisible(false);
      fetchPrescriptions();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '创建失败');
    }
  };

  const handleDispense = (record) => {
    setCurrentPrescription(record);
    setDispenseVisible(true);
  };

  const handleDispenseSubmit = async () => {
    try {
      await prescriptionApi.dispense(currentPrescription.prescription_id, {
        pharmacist_id: user?.staffId,
      });
      message.success('发药成功');
      setDispenseVisible(false);
      fetchPrescriptions();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '发药失败');
    }
  };

  const statusConfig = {
    DRAFT: { color: 'default', text: '草稿' },
    ISSUED: { color: 'orange', text: '已开立' },
    DISPENSED: { color: 'green', text: '已发药' },
    CANCELLED: { color: 'red', text: '已作废' },
  };

  const prescriptionColumns = [
    { title: 'ID', dataIndex: 'prescription_id', key: 'prescription_id', width: 80 },
    { title: '处方号', dataIndex: 'prescription_no', key: 'prescription_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { 
      title: '类型', 
      dataIndex: 'prescription_type', 
      key: 'prescription_type',
      render: (type) => type === 'WESTERN' ? '西药' : type === 'CHINESE' ? '中药' : type
    },
    { 
      title: '金额', 
      dataIndex: 'total_amount', 
      key: 'total_amount',
      render: (val) => `¥${val || 0}`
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
    { title: '开方时间', dataIndex: 'prescribed_at', key: 'prescribed_at' },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space>
          <Button 
            type="link" 
            icon={<EyeOutlined />} 
            onClick={() => handleViewDetail(record)}
          >
            详情
          </Button>
          {canDispense && record.status === 'ISSUED' && (
            <Button 
              type="link" 
              icon={<CheckOutlined />} 
              onClick={() => handleDispense(record)}
            >
              发药
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const drugColumns = [
    { title: 'ID', dataIndex: 'drug_id', key: 'drug_id', width: 80 },
    { title: '药品编码', dataIndex: 'drug_code', key: 'drug_code' },
    { title: '药品名称', dataIndex: 'drug_name', key: 'drug_name' },
    { title: '规格', dataIndex: 'specification', key: 'specification' },
    { title: '单位', dataIndex: 'unit', key: 'unit' },
    { 
      title: '单价', 
      dataIndex: 'unit_price', 
      key: 'unit_price',
      render: (val) => `¥${val || 0}`
    },
    { title: '库存', dataIndex: 'stock_quantity', key: 'stock_quantity' },
    { 
      title: '类型', 
      dataIndex: 'drug_type', 
      key: 'drug_type',
      render: (type) => type === 'WESTERN' ? '西药' : type === 'CHINESE' ? '中药' : type
    },
  ];

  return (
    <div>
      <Title level={3}>处方管理</Title>
      
      <Tabs defaultActiveKey="prescriptions">
        <TabPane tab="处方列表" key="prescriptions">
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
              <Button onClick={fetchPrescriptions}>搜索</Button>
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                  开处方
                </Button>
              )}
            </Space>

            <Table
              columns={prescriptionColumns}
              dataSource={prescriptions}
              rowKey="prescription_id"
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

        <TabPane tab="药品目录" key="drugs">
          <Card>
            <Space style={{ marginBottom: 16 }}>
              <Input
                placeholder="搜索药品"
                value={drugSearchText}
                onChange={(e) => setDrugSearchText(e.target.value)}
                onPressEnter={fetchDrugs}
                style={{ width: 250 }}
              />
              <Button icon={<SearchOutlined />} onClick={fetchDrugs}>
                搜索
              </Button>
            </Space>

            <Table
              columns={drugColumns}
              dataSource={drugs}
              rowKey="drug_id"
              pagination={{
                ...drugPagination,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 条`,
                onChange: (page, pageSize) => {
                  setDrugPagination({ ...drugPagination, current: page, pageSize });
                  fetchDrugs();
                },
              }}
            />
          </Card>
        </TabPane>
      </Tabs>

      {/* 创建处方弹窗 */}
      <Modal
        title="开处方"
        open={createModalVisible}
        onOk={handleCreateSubmit}
        onCancel={() => setCreateModalVisible(false)}
        width={700}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="encounter_id"
            label="就诊ID"
            rules={[{ required: true, message: '请输入就诊ID' }]}
          >
            <InputNumber style={{ width: '100%' }} placeholder="输入就诊ID" />
          </Form.Item>
          <Form.Item name="prescription_type" label="处方类型" initialValue="WESTERN">
            <Select>
              <Select.Option value="WESTERN">西药</Select.Option>
              <Select.Option value="CHINESE">中药</Select.Option>
            </Select>
          </Form.Item>

          <div style={{ marginBottom: 16 }}>
            <strong>药品明细：</strong>
          </div>
          {prescriptionItems.map((item, index) => (
            <Space key={index} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
              <Select
                placeholder="选择药品"
                style={{ width: 200 }}
                value={item.drug_id}
                onChange={(val) => handleItemChange(index, 'drug_id', val)}
                showSearch
                optionFilterProp="children"
              >
                {drugs.map(d => (
                  <Select.Option key={d.drug_id} value={d.drug_id}>
                    {d.drug_name} ({d.specification})
                  </Select.Option>
                ))}
              </Select>
              <InputNumber
                placeholder="数量"
                min={1}
                value={item.quantity}
                onChange={(val) => handleItemChange(index, 'quantity', val)}
                style={{ width: 80 }}
              />
              <Input
                placeholder="用法用量"
                value={item.dosage}
                onChange={(e) => handleItemChange(index, 'dosage', e.target.value)}
                style={{ width: 150 }}
              />
              <Input
                placeholder="频次"
                value={item.frequency}
                onChange={(e) => handleItemChange(index, 'frequency', e.target.value)}
                style={{ width: 100 }}
              />
              {prescriptionItems.length > 1 && (
                <Button danger onClick={() => handleRemoveItem(index)}>删除</Button>
              )}
            </Space>
          ))}
          <Button type="dashed" onClick={handleAddItem} block icon={<PlusOutlined />}>
            添加药品
          </Button>
        </Form>
      </Modal>

      {/* 详情弹窗 */}
      <Modal
        title="处方详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={600}
      >
        {currentPrescription && (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="处方号">{currentPrescription.prescription_no}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={statusConfig[currentPrescription.status]?.color}>
                  {statusConfig[currentPrescription.status]?.text}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="患者">{currentPrescription.patient_name}</Descriptions.Item>
              <Descriptions.Item label="医生">{currentPrescription.doctor_name}</Descriptions.Item>
              <Descriptions.Item label="类型">
                {currentPrescription.prescription_type === 'WESTERN' ? '西药' : '中药'}
              </Descriptions.Item>
              <Descriptions.Item label="总金额">¥{currentPrescription.total_amount || 0}</Descriptions.Item>
            </Descriptions>
            
            <div style={{ marginTop: 16 }}>
              <strong>药品明细：</strong>
              <Table
                dataSource={currentPrescription.items || []}
                rowKey="prescription_item_id"
                size="small"
                pagination={false}
                columns={[
                  { title: '药品', dataIndex: 'drug_name', key: 'drug_name' },
                  { title: '规格', dataIndex: 'specification', key: 'specification' },
                  { title: '数量', dataIndex: 'quantity', key: 'quantity' },
                  { title: '单价', dataIndex: 'unit_price', key: 'unit_price', render: (v) => `¥${v}` },
                  { title: '金额', dataIndex: 'amount', key: 'amount', render: (v) => `¥${v}` },
                  { title: '用法', dataIndex: 'dosage', key: 'dosage' },
                ]}
              />
            </div>
          </>
        )}
      </Modal>

      {/* 发药确认弹窗 */}
      <Modal
        title="确认发药"
        open={dispenseVisible}
        onOk={handleDispenseSubmit}
        onCancel={() => setDispenseVisible(false)}
      >
        <p>确认为处方 <strong>{currentPrescription?.prescription_no}</strong> 发药？</p>
        <p>患者：{currentPrescription?.patient_name}</p>
        <p>总金额：¥{currentPrescription?.total_amount || 0}</p>
      </Modal>
    </div>
  );
}

export default Prescriptions;
