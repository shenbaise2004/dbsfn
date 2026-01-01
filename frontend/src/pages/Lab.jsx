import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Tabs, InputNumber
} from 'antd';
import { EyeOutlined, PlusOutlined, CheckOutlined, SearchOutlined, EditOutlined } from '@ant-design/icons';
import { labApi } from '../api';
import { useUser } from '../App';

const { Title } = Typography;
const { TabPane } = Tabs;

function Lab() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState([]);
  const [worklist, setWorklist] = useState([]);
  const [tests, setTests] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [resultModalVisible, setResultModalVisible] = useState(false);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [currentItem, setCurrentItem] = useState(null);
  const [orderItems, setOrderItems] = useState([{ lab_test_id: null, quantity: 1 }]);
  const [form] = Form.useForm();
  const [resultForm] = Form.useForm();
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canCreate = ['admin', 'doctor'].includes(user?.role);
  const canResult = ['admin', 'lab_tech'].includes(user?.role);

  useEffect(() => {
    fetchOrders();
    fetchTests();
    if (canResult) {
      fetchWorklist();
    }
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await labApi.listOrders(params);
      setOrders(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取检验单列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchWorklist = async () => {
    try {
      const data = await labApi.getWorklist({});
      setWorklist(data.items);
    } catch (error) {
      console.error('获取工作台失败');
    }
  };

  const fetchTests = async () => {
    try {
      const data = await labApi.listTests({ page: 1, page_size: 100 });
      setTests(data.items);
    } catch (error) {
      console.error('获取检验项目失败');
    }
  };

  const handleViewDetail = async (record) => {
    try {
      const data = await labApi.getOrder(record.lab_order_id);
      setCurrentOrder(data);
      setDetailVisible(true);
    } catch (error) {
      message.error('获取详情失败');
    }
  };

  const handleCreate = () => {
    form.resetFields();
    setOrderItems([{ lab_test_id: null, quantity: 1 }]);
    setCreateModalVisible(true);
  };

  const handleAddItem = () => {
    setOrderItems([...orderItems, { lab_test_id: null, quantity: 1 }]);
  };

  const handleRemoveItem = (index) => {
    if (orderItems.length > 1) {
      const newItems = orderItems.filter((_, i) => i !== index);
      setOrderItems(newItems);
    }
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...orderItems];
    newItems[index][field] = value;
    setOrderItems(newItems);
  };

  const handleCreateSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data = {
        encounter_id: values.encounter_id,
        doctor_id: values.doctor_id || user?.staffId,
        note: values.note,
        items: orderItems.filter(item => item.lab_test_id),
      };
      
      if (data.items.length === 0) {
        message.error('请至少选择一个检验项目');
        return;
      }

      await labApi.createOrder(data);
      message.success('检验单创建成功');
      setCreateModalVisible(false);
      fetchOrders();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '创建失败');
    }
  };

  const handleMarkCollected = async (id) => {
    try {
      await labApi.markCollected(id);
      message.success('已标记为已采样');
      fetchOrders();
      fetchWorklist();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '操作失败');
    }
  };

  const handleEnterResult = (item) => {
    setCurrentItem(item);
    resultForm.setFieldsValue({
      result_value: item.result_value,
      result_text: item.result_text,
      result_flag: item.result_flag,
    });
    setResultModalVisible(true);
  };

  const handleResultSubmit = async () => {
    try {
      const values = await resultForm.validateFields();
      await labApi.createResult({
        lab_order_item_id: currentItem.lab_order_item_id,
        ...values,
      });
      message.success('结果录入成功');
      setResultModalVisible(false);
      if (currentOrder) {
        const data = await labApi.getOrder(currentOrder.lab_order_id);
        setCurrentOrder(data);
      }
      fetchWorklist();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '录入失败');
    }
  };

  const handleVerifyResult = async (resultId) => {
    try {
      await labApi.verifyResult(resultId);
      message.success('审核成功');
      if (currentOrder) {
        const data = await labApi.getOrder(currentOrder.lab_order_id);
        setCurrentOrder(data);
      }
      fetchWorklist();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '审核失败');
    }
  };

  const statusConfig = {
    ORDERED: { color: 'orange', text: '已开单' },
    COLLECTED: { color: 'blue', text: '已采样' },
    REPORTED: { color: 'green', text: '已报告' },
    CANCELLED: { color: 'default', text: '已取消' },
  };

  const orderColumns = [
    { title: 'ID', dataIndex: 'lab_order_id', key: 'lab_order_id', width: 80 },
    { title: '检验单号', dataIndex: 'lab_order_no', key: 'lab_order_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '医生', dataIndex: 'doctor_name', key: 'doctor_name' },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const config = statusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { 
      title: '金额', 
      dataIndex: 'total_amount', 
      key: 'total_amount',
      render: (val) => `¥${val || 0}`
    },
    { title: '开单时间', dataIndex: 'ordered_at', key: 'ordered_at' },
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
          {canResult && record.status === 'ORDERED' && (
            <Button 
              type="link" 
              icon={<CheckOutlined />} 
              onClick={() => handleMarkCollected(record.lab_order_id)}
            >
              采样
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const worklistColumns = [
    { title: '检验单号', dataIndex: 'lab_order_no', key: 'lab_order_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '项目编码', dataIndex: 'test_code', key: 'test_code' },
    { title: '项目名称', dataIndex: 'test_name', key: 'test_name' },
    { 
      title: '状态', 
      dataIndex: 'order_status', 
      key: 'order_status',
      render: (status) => {
        const config = statusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { title: '结果', dataIndex: 'result_value', key: 'result_value' },
    { 
      title: '标志', 
      dataIndex: 'result_flag', 
      key: 'result_flag',
      render: (flag) => {
        if (!flag) return '-';
        const colors = { H: 'red', L: 'blue', N: 'green' };
        const labels = { H: '偏高', L: '偏低', N: '正常' };
        return <Tag color={colors[flag]}>{labels[flag] || flag}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record) => (
        <Space>
          {canResult && (
            <Button 
              type="link" 
              icon={<EditOutlined />} 
              onClick={() => handleEnterResult(record)}
            >
              录入
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={3}>检验管理</Title>
      
      <Tabs defaultActiveKey="orders">
        <TabPane tab="检验单列表" key="orders">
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
              <Button onClick={fetchOrders}>搜索</Button>
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                  开检验单
                </Button>
              )}
            </Space>

            <Table
              columns={orderColumns}
              dataSource={orders}
              rowKey="lab_order_id"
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

        {canResult && (
          <TabPane tab="检验工作台" key="worklist">
            <Card>
              <Button onClick={fetchWorklist} style={{ marginBottom: 16 }}>
                刷新
              </Button>
              <Table
                columns={worklistColumns}
                dataSource={worklist}
                rowKey="lab_order_item_id"
                pagination={false}
              />
            </Card>
          </TabPane>
        )}

        <TabPane tab="检验项目" key="tests">
          <Card>
            <Table
              dataSource={tests}
              rowKey="lab_test_id"
              columns={[
                { title: 'ID', dataIndex: 'lab_test_id', key: 'lab_test_id', width: 80 },
                { title: '编码', dataIndex: 'test_code', key: 'test_code' },
                { title: '名称', dataIndex: 'test_name', key: 'test_name' },
                { title: '分类', dataIndex: 'category', key: 'category' },
                { title: '单位', dataIndex: 'unit', key: 'unit' },
                { title: '参考范围', dataIndex: 'reference_range', key: 'reference_range' },
                { title: '价格', dataIndex: 'price', key: 'price', render: (v) => `¥${v || 0}` },
              ]}
            />
          </Card>
        </TabPane>
      </Tabs>

      {/* 创建检验单弹窗 */}
      <Modal
        title="开检验单"
        open={createModalVisible}
        onOk={handleCreateSubmit}
        onCancel={() => setCreateModalVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="encounter_id"
            label="就诊ID"
            rules={[{ required: true, message: '请输入就诊ID' }]}
          >
            <InputNumber style={{ width: '100%' }} placeholder="输入就诊ID" />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>

          <div style={{ marginBottom: 16 }}>
            <strong>检验项目：</strong>
          </div>
          {orderItems.map((item, index) => (
            <Space key={index} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
              <Select
                placeholder="选择检验项目"
                style={{ width: 300 }}
                value={item.lab_test_id}
                onChange={(val) => handleItemChange(index, 'lab_test_id', val)}
                showSearch
                optionFilterProp="children"
              >
                {tests.map(t => (
                  <Select.Option key={t.lab_test_id} value={t.lab_test_id}>
                    {t.test_code} - {t.test_name} (¥{t.price})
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
              {orderItems.length > 1 && (
                <Button danger onClick={() => handleRemoveItem(index)}>删除</Button>
              )}
            </Space>
          ))}
          <Button type="dashed" onClick={handleAddItem} block icon={<PlusOutlined />}>
            添加项目
          </Button>
        </Form>
      </Modal>

      {/* 详情弹窗 */}
      <Modal
        title="检验单详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={700}
      >
        {currentOrder && (
          <>
            <p><strong>检验单号：</strong>{currentOrder.lab_order_no}</p>
            <p><strong>患者：</strong>{currentOrder.patient_name}</p>
            <p><strong>医生：</strong>{currentOrder.doctor_name}</p>
            <p><strong>状态：</strong>
              <Tag color={statusConfig[currentOrder.status]?.color}>
                {statusConfig[currentOrder.status]?.text}
              </Tag>
            </p>
            
            <Table
              dataSource={currentOrder.items || []}
              rowKey="lab_order_item_id"
              size="small"
              pagination={false}
              columns={[
                { title: '项目', dataIndex: 'test_name', key: 'test_name' },
                { title: '结果', dataIndex: 'result_value', key: 'result_value' },
                { title: '单位', dataIndex: 'unit', key: 'unit' },
                { title: '参考范围', dataIndex: 'reference_range', key: 'reference_range' },
                { 
                  title: '标志', 
                  dataIndex: 'result_flag', 
                  key: 'result_flag',
                  render: (flag) => {
                    if (!flag) return '-';
                    const colors = { H: 'red', L: 'blue', N: 'green' };
                    const labels = { H: '偏高', L: '偏低', N: '正常' };
                    return <Tag color={colors[flag]}>{labels[flag] || flag}</Tag>;
                  }
                },
                { title: '检验人', dataIndex: 'technician_name', key: 'technician_name' },
                { 
                  title: '操作',
                  key: 'action',
                  render: (_, record) => (
                    <Space>
                      {canResult && (
                        <Button size="small" onClick={() => handleEnterResult(record)}>
                          录入
                        </Button>
                      )}
                      {canResult && record.lab_result_id && !record.verified_at && (
                        <Button size="small" onClick={() => handleVerifyResult(record.lab_result_id)}>
                          审核
                        </Button>
                      )}
                    </Space>
                  )
                },
              ]}
            />
          </>
        )}
      </Modal>

      {/* 录入结果弹窗 */}
      <Modal
        title="录入检验结果"
        open={resultModalVisible}
        onOk={handleResultSubmit}
        onCancel={() => setResultModalVisible(false)}
      >
        <Form form={resultForm} layout="vertical">
          <p><strong>项目：</strong>{currentItem?.test_name}</p>
          <p><strong>参考范围：</strong>{currentItem?.reference_range}</p>
          <Form.Item
            name="result_value"
            label="结果数值"
          >
            <Input placeholder="如 5.2" />
          </Form.Item>
          <Form.Item
            name="result_text"
            label="结果描述"
          >
            <Input.TextArea rows={2} placeholder="文字描述（可选）" />
          </Form.Item>
          <Form.Item
            name="result_flag"
            label="结果标志"
          >
            <Select allowClear>
              <Select.Option value="N">正常</Select.Option>
              <Select.Option value="H">偏高</Select.Option>
              <Select.Option value="L">偏低</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Lab;
