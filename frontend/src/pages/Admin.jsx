import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Modal, Form, Input, Select, 
  message, Card, Typography, Tag, Tabs, Descriptions, Alert
} from 'antd';
import { 
  DatabaseOutlined, TableOutlined, FunctionOutlined, 
  BarChartOutlined, PlayCircleOutlined, EyeOutlined 
} from '@ant-design/icons';
import { adminApi } from '../api';
import { useUser } from '../App';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { TextArea } = Input;

function Admin() {
  const { user } = useUser();
  const [loading, setLoading] = useState(false);
  const [tables, setTables] = useState([]);
  const [views, setViews] = useState([]);
  const [procedures, setProcedures] = useState([]);
  const [tableData, setTableData] = useState(null);
  const [viewData, setViewData] = useState(null);
  const [procedureInfo, setProcedureInfo] = useState(null);
  const [tableModalVisible, setTableModalVisible] = useState(false);
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [procedureModalVisible, setProcedureModalVisible] = useState(false);
  const [callProcedureVisible, setCallProcedureVisible] = useState(false);
  const [sqlModalVisible, setSqlModalVisible] = useState(false);
  const [sqlInput, setSqlInput] = useState('');
  const [sqlResult, setSqlResult] = useState(null);
  const [form] = Form.useForm();

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchTables();
      fetchViews();
      fetchProcedures();
    }
  }, [user]);

  const fetchTables = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getTables();
      setTables(data.tables);
    } catch (error) {
      message.error('获取表列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchViews = async () => {
    try {
      const data = await adminApi.getViews();
      setViews(data.views);
    } catch (error) {
      console.error('获取视图失败');
    }
  };

  const fetchProcedures = async () => {
    try {
      const data = await adminApi.getProcedures();
      setProcedures(data.procedures);
    } catch (error) {
      console.error('获取存储过程失败');
    }
  };

  const handleViewTable = async (tableName) => {
    try {
      const data = await adminApi.getTableData(tableName, { page: 1, page_size: 50 });
      setTableData(data);
      setTableModalVisible(true);
    } catch (error) {
      message.error('获取表数据失败');
    }
  };

  const handleViewView = async (viewName) => {
    try {
      const data = await adminApi.getViewData(viewName, { page: 1, page_size: 50 });
      setViewData({ ...data, view_name: viewName });
      setViewModalVisible(true);
    } catch (error) {
      message.error('获取视图数据失败');
    }
  };

  const handleViewProcedure = async (procedureName) => {
    try {
      const data = await adminApi.getProcedureInfo(procedureName);
      setProcedureInfo(data);
      setProcedureModalVisible(true);
    } catch (error) {
      message.error('获取存储过程详情失败');
    }
  };

  const handleCallProcedure = (procedureName) => {
    form.setFieldsValue({ procedure_name: procedureName, params: '' });
    setCallProcedureVisible(true);
  };

  const handleCallProcedureSubmit = async () => {
    try {
      const values = await form.validateFields();
      let params = [];
      if (values.params) {
        try {
          params = JSON.parse(values.params);
        } catch {
          message.error('参数格式错误，请输入有效的JSON数组');
          return;
        }
      }
      
      const result = await adminApi.callProcedure({
        procedure_name: values.procedure_name,
        params: params,
      });
      
      message.success('存储过程执行成功');
      Modal.success({
        title: '执行结果',
        content: (
          <pre style={{ maxHeight: 400, overflow: 'auto' }}>
            {JSON.stringify(result, null, 2)}
          </pre>
        ),
        width: 600,
      });
      setCallProcedureVisible(false);
    } catch (error) {
      message.error(typeof error === 'string' ? error : '执行失败');
    }
  };

  const handleExecuteSql = async () => {
    if (!sqlInput.trim()) {
      message.warning('请输入SQL语句');
      return;
    }
    
    try {
      const result = await adminApi.executeSql(sqlInput);
      setSqlResult(result);
      message.success('SQL执行成功');
    } catch (error) {
      message.error(typeof error === 'string' ? error : 'SQL执行失败');
    }
  };

  if (user?.role !== 'admin') {
    return (
      <Alert
        message="权限不足"
        description="只有超级管理员才能访问此页面"
        type="error"
        showIcon
      />
    );
  }

  const tableColumns = tableData?.columns?.map(col => ({
    title: col.name,
    dataIndex: col.name,
    key: col.name,
    ellipsis: true,
    render: (val) => {
      if (val === null) return <Text type="secondary">NULL</Text>;
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    }
  })) || [];

  const viewColumns = viewData?.rows?.[0] ? 
    Object.keys(viewData.rows[0]).map(key => ({
      title: key,
      dataIndex: key,
      key: key,
      ellipsis: true,
      render: (val) => {
        if (val === null) return <Text type="secondary">NULL</Text>;
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val);
      }
    })) : [];

  const sqlResultColumns = sqlResult?.rows?.[0] ?
    Object.keys(sqlResult.rows[0]).map(key => ({
      title: key,
      dataIndex: key,
      key: key,
      ellipsis: true,
      render: (val) => {
        if (val === null) return <Text type="secondary">NULL</Text>;
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val);
      }
    })) : [];

  return (
    <div>
      <Title level={3}>系统管理（超级管理员）</Title>
      
      <Alert
        message="超级管理员模式"
        description="您正在以超级管理员身份操作，拥有数据库的完全访问权限。请谨慎操作！"
        type="warning"
        showIcon
        style={{ marginBottom: 24 }}
      />

      <Tabs defaultActiveKey="tables">
        <TabPane tab={<span><TableOutlined />数据表</span>} key="tables">
          <Card>
            <Table
              loading={loading}
              dataSource={tables}
              rowKey="name"
              columns={[
                { title: '表名', dataIndex: 'name', key: 'name' },
                { title: '记录数', dataIndex: 'count', key: 'count' },
                {
                  title: '操作',
                  key: 'action',
                  render: (_, record) => (
                    <Button 
                      type="link" 
                      icon={<EyeOutlined />}
                      onClick={() => handleViewTable(record.name)}
                    >
                      查看数据
                    </Button>
                  ),
                },
              ]}
            />
          </Card>
        </TabPane>

        <TabPane tab={<span><DatabaseOutlined />视图</span>} key="views">
          <Card>
            <Table
              dataSource={views.map(v => ({ name: v }))}
              rowKey="name"
              columns={[
                { title: '视图名', dataIndex: 'name', key: 'name' },
                {
                  title: '操作',
                  key: 'action',
                  render: (_, record) => (
                    <Button 
                      type="link" 
                      icon={<EyeOutlined />}
                      onClick={() => handleViewView(record.name)}
                    >
                      查看数据
                    </Button>
                  ),
                },
              ]}
            />
          </Card>
        </TabPane>

        <TabPane tab={<span><FunctionOutlined />存储过程</span>} key="procedures">
          <Card>
            <Table
              dataSource={procedures}
              rowKey="name"
              columns={[
                { title: '过程名', dataIndex: 'name', key: 'name' },
                { title: '创建时间', dataIndex: 'created', key: 'created' },
                {
                  title: '操作',
                  key: 'action',
                  render: (_, record) => (
                    <Space>
                      <Button 
                        type="link" 
                        icon={<EyeOutlined />}
                        onClick={() => handleViewProcedure(record.name)}
                      >
                        查看
                      </Button>
                      <Button 
                        type="link" 
                        icon={<PlayCircleOutlined />}
                        onClick={() => handleCallProcedure(record.name)}
                      >
                        调用
                      </Button>
                    </Space>
                  ),
                },
              ]}
            />
          </Card>
        </TabPane>

        <TabPane tab={<span><BarChartOutlined />SQL执行</span>} key="sql">
          <Card>
            <Alert
              message="直接执行SQL语句"
              description="此功能允许直接执行任意SQL语句，包括SELECT、INSERT、UPDATE、DELETE等。请确保您知道自己在做什么！"
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
            />
            
            <TextArea
              rows={6}
              placeholder="输入SQL语句..."
              value={sqlInput}
              onChange={(e) => setSqlInput(e.target.value)}
              style={{ marginBottom: 16, fontFamily: 'monospace' }}
            />
            
            <Button type="primary" onClick={handleExecuteSql} icon={<PlayCircleOutlined />}>
              执行SQL
            </Button>

            {sqlResult && (
              <div style={{ marginTop: 24 }}>
                <Title level={5}>执行结果</Title>
                {sqlResult.type === 'query' ? (
                  <>
                    <Text>查询到 {sqlResult.count} 条记录</Text>
                    <Table
                      dataSource={sqlResult.rows}
                      columns={sqlResultColumns}
                      rowKey={(_, index) => index}
                      size="small"
                      scroll={{ x: 'max-content' }}
                      style={{ marginTop: 8 }}
                    />
                  </>
                ) : (
                  <Text>影响了 {sqlResult.affected_rows} 行</Text>
                )}
              </div>
            )}
          </Card>
        </TabPane>
      </Tabs>

      {/* 表数据弹窗 */}
      <Modal
        title={`表数据: ${tableData?.table_name}`}
        open={tableModalVisible}
        onCancel={() => setTableModalVisible(false)}
        footer={null}
        width={1000}
      >
        {tableData && (
          <>
            <div style={{ marginBottom: 16 }}>
              <Text strong>总记录数: {tableData.total}</Text>
            </div>
            <div style={{ marginBottom: 16 }}>
              <Text strong>列信息: </Text>
              <Space wrap>
                {tableData.columns?.map(col => (
                  <Tag key={col.name} color={col.key === 'PRI' ? 'blue' : 'default'}>
                    {col.name} ({col.type})
                  </Tag>
                ))}
              </Space>
            </div>
            <Table
              dataSource={tableData.rows}
              columns={tableColumns}
              rowKey={(_, index) => index}
              size="small"
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 10 }}
            />
          </>
        )}
      </Modal>

      {/* 视图数据弹窗 */}
      <Modal
        title={`视图数据: ${viewData?.view_name}`}
        open={viewModalVisible}
        onCancel={() => setViewModalVisible(false)}
        footer={null}
        width={1000}
      >
        {viewData && (
          <Table
            dataSource={viewData.rows}
            columns={viewColumns}
            rowKey={(_, index) => index}
            size="small"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 10 }}
          />
        )}
      </Modal>

      {/* 存储过程详情弹窗 */}
      <Modal
        title={`存储过程: ${procedureInfo?.name}`}
        open={procedureModalVisible}
        onCancel={() => setProcedureModalVisible(false)}
        footer={null}
        width={800}
      >
        {procedureInfo && (
          <>
            <Title level={5}>参数列表</Title>
            <Table
              dataSource={procedureInfo.parameters}
              rowKey="name"
              size="small"
              pagination={false}
              columns={[
                { title: '参数名', dataIndex: 'name', key: 'name' },
                { title: '类型', dataIndex: 'data_type', key: 'data_type' },
                { 
                  title: '模式', 
                  dataIndex: 'mode', 
                  key: 'mode',
                  render: (mode) => {
                    const colors = { IN: 'blue', OUT: 'green', INOUT: 'orange' };
                    return <Tag color={colors[mode]}>{mode}</Tag>;
                  }
                },
              ]}
            />
            
            {procedureInfo.definition && (
              <>
                <Title level={5} style={{ marginTop: 16 }}>定义</Title>
                <pre style={{ 
                  background: '#f5f5f5', 
                  padding: 16, 
                  borderRadius: 4,
                  maxHeight: 400,
                  overflow: 'auto',
                  fontSize: 12,
                }}>
                  {procedureInfo.definition}
                </pre>
              </>
            )}
          </>
        )}
      </Modal>

      {/* 调用存储过程弹窗 */}
      <Modal
        title="调用存储过程"
        open={callProcedureVisible}
        onOk={handleCallProcedureSubmit}
        onCancel={() => setCallProcedureVisible(false)}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="procedure_name"
            label="存储过程名"
          >
            <Input disabled />
          </Form.Item>
          <Form.Item
            name="params"
            label="参数（JSON数组格式）"
            extra='例如: ["张三", "M", "1990-01-01", null]'
          >
            <TextArea 
              rows={4} 
              placeholder='输入参数，JSON数组格式，如 ["value1", 123, null]'
              style={{ fontFamily: 'monospace' }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Admin;
