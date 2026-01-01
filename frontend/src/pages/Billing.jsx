import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Tabs, Descriptions, InputNumber
} from 'antd';
import { EyeOutlined, PlusOutlined, DollarOutlined, RollbackOutlined } from '@ant-design/icons';
import { billingApi, encounterApi } from '../api';
import { useUser } from '../App';

const { Title } = Typography;
const { TabPane } = Tabs;

function Billing() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [charges, setCharges] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [invoiceDetailVisible, setInvoiceDetailVisible] = useState(false);
  const [createInvoiceVisible, setCreateInvoiceVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [refundVisible, setRefundVisible] = useState(false);
  const [currentInvoice, setCurrentInvoice] = useState(null);
  const [form] = Form.useForm();
  const [paymentForm] = Form.useForm();
  const [refundForm] = Form.useForm();
  const [statusFilter, setStatusFilter] = useState('');

  // 权限检查
  const canCreateInvoice = ['admin', 'cashier'].includes(user?.role);
  const canPay = ['admin', 'cashier'].includes(user?.role);
  const canRefund = ['admin', 'cashier'].includes(user?.role);

  useEffect(() => {
    fetchInvoices();
    fetchCharges();
  }, [pagination.current, pagination.pageSize, statusFilter]);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        status: statusFilter || undefined,
      };
      const data = await billingApi.listInvoices(params);
      setInvoices(data.items);
      setPagination(prev => ({ ...prev, total: data.total }));
    } catch (error) {
      message.error('获取发票列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchCharges = async () => {
    try {
      const data = await billingApi.listCharges({ page: 1, page_size: 100 });
      setCharges(data.items);
    } catch (error) {
      console.error('获取费用失败');
    }
  };

  const handleViewInvoice = async (record) => {
    try {
      const data = await billingApi.getInvoice(record.invoice_id);
      setCurrentInvoice(data);
      setInvoiceDetailVisible(true);
    } catch (error) {
      message.error('获取详情失败');
    }
  };

  const handleCreateInvoice = () => {
    form.resetFields();
    setCreateInvoiceVisible(true);
  };

  const handleCreateInvoiceSubmit = async () => {
    try {
      const values = await form.validateFields();
      await billingApi.createInvoice(values);
      message.success('发票创建成功');
      setCreateInvoiceVisible(false);
      fetchInvoices();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '创建失败');
    }
  };

  const handlePay = (record) => {
    setCurrentInvoice(record);
    paymentForm.setFieldsValue({
      amount: record.total_amount - (record.paid_amount || 0),
      method: 'CASH',
    });
    setPaymentVisible(true);
  };

  const handlePaySubmit = async () => {
    try {
      const values = await paymentForm.validateFields();
      await billingApi.createPayment({
        invoice_id: currentInvoice.invoice_id,
        ...values,
      });
      message.success('支付成功');
      setPaymentVisible(false);
      fetchInvoices();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '支付失败');
    }
  };

  const handleRefund = (record) => {
    setCurrentInvoice(record);
    refundForm.resetFields();
    setRefundVisible(true);
  };

  const handleRefundSubmit = async () => {
    try {
      const values = await refundForm.validateFields();
      await billingApi.createRefund({
        invoice_id: currentInvoice.invoice_id,
        ...values,
      });
      message.success('退款成功');
      setRefundVisible(false);
      fetchInvoices();
    } catch (error) {
      if (error.errorFields) return;
      message.error(typeof error === 'string' ? error : '退款失败');
    }
  };

  const handleVoidInvoice = async (id) => {
    try {
      await billingApi.voidInvoice(id, { reason: '作废' });
      message.success('发票已作废');
      fetchInvoices();
    } catch (error) {
      message.error(typeof error === 'string' ? error : '作废失败');
    }
  };

  const invoiceStatusConfig = {
    OPEN: { color: 'orange', text: '未结清' },
    PARTIALLY_PAID: { color: 'blue', text: '部分已付' },
    PAID: { color: 'green', text: '已付清' },
    VOID: { color: 'default', text: '已作废' },
  };

  const invoiceColumns = [
    { title: 'ID', dataIndex: 'invoice_id', key: 'invoice_id', width: 80 },
    { title: '发票号', dataIndex: 'invoice_no', key: 'invoice_no' },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { 
      title: '总金额', 
      dataIndex: 'total_amount', 
      key: 'total_amount',
      render: (val) => `¥${val || 0}`
    },
    { 
      title: '已付', 
      dataIndex: 'paid_amount', 
      key: 'paid_amount',
      render: (val) => `¥${val || 0}`
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const config = invoiceStatusConfig[status] || { color: 'default', text: status };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
    {
      title: '操作',
      key: 'action',
      width: 280,
      render: (_, record) => (
        <Space>
          <Button 
            type="link" 
            icon={<EyeOutlined />} 
            onClick={() => handleViewInvoice(record)}
          >
            详情
          </Button>
          {canPay && ['OPEN', 'PARTIALLY_PAID'].includes(record.status) && (
            <Button 
              type="link" 
              icon={<DollarOutlined />} 
              onClick={() => handlePay(record)}
            >
              收款
            </Button>
          )}
          {canRefund && record.status === 'PAID' && (
            <Button 
              type="link" 
              icon={<RollbackOutlined />} 
              onClick={() => handleRefund(record)}
            >
              退款
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const chargeColumns = [
    { title: 'ID', dataIndex: 'charge_id', key: 'charge_id', width: 80 },
    { title: '患者', dataIndex: 'patient_name', key: 'patient_name' },
    { title: '项目', dataIndex: 'item_name', key: 'item_name' },
    { title: '数量', dataIndex: 'quantity', key: 'quantity' },
    { title: '单价', dataIndex: 'unit_price', key: 'unit_price', render: (v) => `¥${v}` },
    { title: '金额', dataIndex: 'amount', key: 'amount', render: (v) => `¥${v}` },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status) => {
        const colors = { UNBILLED: 'orange', BILLED: 'green', CANCELLED: 'default' };
        const labels = { UNBILLED: '未开票', BILLED: '已开票', CANCELLED: '已取消' };
        return <Tag color={colors[status]}>{labels[status] || status}</Tag>;
      }
    },
    { title: '收费时间', dataIndex: 'charged_at', key: 'charged_at' },
  ];

  return (
    <div>
      <Title level={3}>收费管理</Title>
      
      <Tabs defaultActiveKey="invoices">
        <TabPane tab="发票管理" key="invoices">
          <Card>
            <Space style={{ marginBottom: 16 }}>
              <Select
                placeholder="筛选状态"
                style={{ width: 150 }}
                allowClear
                value={statusFilter}
                onChange={setStatusFilter}
              >
                {Object.entries(invoiceStatusConfig).map(([key, val]) => (
                  <Select.Option key={key} value={key}>{val.text}</Select.Option>
                ))}
              </Select>
              <Button onClick={fetchInvoices}>搜索</Button>
              {canCreateInvoice && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreateInvoice}>
                  创建发票
                </Button>
              )}
            </Space>

            <Table
              columns={invoiceColumns}
              dataSource={invoices}
              rowKey="invoice_id"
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

        <TabPane tab="费用明细" key="charges">
          <Card>
            <Table
              columns={chargeColumns}
              dataSource={charges}
              rowKey="charge_id"
            />
          </Card>
        </TabPane>
      </Tabs>

      {/* 发票详情弹窗 */}
      <Modal
        title="发票详情"
        open={invoiceDetailVisible}
        onCancel={() => setInvoiceDetailVisible(false)}
        footer={null}
        width={700}
      >
        {currentInvoice && (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="发票号">{currentInvoice.invoice_no}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={invoiceStatusConfig[currentInvoice.status]?.color}>
                  {invoiceStatusConfig[currentInvoice.status]?.text}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="患者">{currentInvoice.patient_name}</Descriptions.Item>
              <Descriptions.Item label="就诊号">{currentInvoice.encounter_no}</Descriptions.Item>
              <Descriptions.Item label="总金额">¥{currentInvoice.total_amount || 0}</Descriptions.Item>
              <Descriptions.Item label="已付金额">¥{currentInvoice.paid_amount || 0}</Descriptions.Item>
            </Descriptions>

            <div style={{ marginTop: 16 }}>
              <strong>费用明细：</strong>
              <Table
                dataSource={currentInvoice.lines || []}
                rowKey="invoice_line_id"
                size="small"
                pagination={false}
                columns={[
                  { title: '项目', dataIndex: 'item_name', key: 'item_name' },
                  { title: '类型', dataIndex: 'charge_type', key: 'charge_type' },
                  { title: '数量', dataIndex: 'quantity', key: 'quantity' },
                  { title: '单价', dataIndex: 'unit_price', key: 'unit_price', render: (v) => `¥${v}` },
                  { title: '金额', dataIndex: 'amount', key: 'amount', render: (v) => `¥${v}` },
                ]}
              />
            </div>

            {currentInvoice.payments && currentInvoice.payments.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <strong>支付记录：</strong>
                <Table
                  dataSource={currentInvoice.payments}
                  rowKey="payment_id"
                  size="small"
                  pagination={false}
                  columns={[
                    { title: '支付单号', dataIndex: 'payment_no', key: 'payment_no' },
                    { title: '金额', dataIndex: 'amount', key: 'amount', render: (v) => `¥${v}` },
                    { title: '方式', dataIndex: 'method', key: 'method' },
                    { title: '时间', dataIndex: 'paid_at', key: 'paid_at' },
                  ]}
                />
              </div>
            )}
          </>
        )}
      </Modal>

      {/* 创建发票弹窗 */}
      <Modal
        title="创建发票"
        open={createInvoiceVisible}
        onOk={handleCreateInvoiceSubmit}
        onCancel={() => setCreateInvoiceVisible(false)}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="encounter_id"
            label="就诊ID"
            rules={[{ required: true, message: '请输入就诊ID' }]}
          >
            <InputNumber style={{ width: '100%' }} placeholder="输入就诊ID，将自动汇总该次就诊的所有未结费用" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 收款弹窗 */}
      <Modal
        title="收款"
        open={paymentVisible}
        onOk={handlePaySubmit}
        onCancel={() => setPaymentVisible(false)}
      >
        <Form form={paymentForm} layout="vertical">
          <p><strong>发票号：</strong>{currentInvoice?.invoice_no}</p>
          <p><strong>应付金额：</strong>¥{(currentInvoice?.total_amount - (currentInvoice?.paid_amount || 0)) || 0}</p>
          <Form.Item
            name="amount"
            label="支付金额"
            rules={[{ required: true, message: '请输入支付金额' }]}
          >
            <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="method"
            label="支付方式"
            rules={[{ required: true, message: '请选择支付方式' }]}
          >
            <Select>
              <Select.Option value="CASH">现金</Select.Option>
              <Select.Option value="CARD">银行卡</Select.Option>
              <Select.Option value="WECHAT">微信</Select.Option>
              <Select.Option value="ALIPAY">支付宝</Select.Option>
              <Select.Option value="INSURANCE">医保</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      {/* 退款弹窗 */}
      <Modal
        title="退款"
        open={refundVisible}
        onOk={handleRefundSubmit}
        onCancel={() => setRefundVisible(false)}
      >
        <Form form={refundForm} layout="vertical">
          <p><strong>发票号：</strong>{currentInvoice?.invoice_no}</p>
          <p><strong>已付金额：</strong>¥{currentInvoice?.paid_amount || 0}</p>
          <Form.Item
            name="amount"
            label="退款金额"
            rules={[{ required: true, message: '请输入退款金额' }]}
          >
            <InputNumber min={0.01} max={currentInvoice?.paid_amount || 0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="退款原因"
            rules={[{ required: true, message: '请输入退款原因' }]}
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Billing;
