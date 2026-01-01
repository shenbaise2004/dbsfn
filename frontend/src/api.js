import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000';

// 创建axios实例
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器 - 添加token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器 - 处理错误
api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      if (status === 401) {
        // 未授权，清除token并跳转登录
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
      return Promise.reject(data.detail || data.message || '请求失败');
    }
    return Promise.reject(error.message || '网络错误');
  }
);

// 认证相关
export const authApi = {
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  getRoles: () => api.get('/auth/roles'),
  getDemoAccounts: () => api.get('/auth/demo-accounts'),
  initDemoAccounts: () => api.post('/auth/init-demo-accounts'),
};

// 患者相关
export const patientApi = {
  list: (params) => api.get('/patients', { params }),
  get: (id) => api.get(`/patients/${id}`),
  create: (data) => api.post('/patients', data),
  update: (id, data) => api.put(`/patients/${id}`, data),
  delete: (id) => api.delete(`/patients/${id}`),
};

// 排班相关
export const scheduleApi = {
  list: (params) => api.get('/schedules', { params }),
  get: (id) => api.get(`/schedules/${id}`),
  create: (data) => api.post('/schedules', data),
  update: (id, data) => api.put(`/schedules/${id}`, data),
  delete: (id) => api.delete(`/schedules/${id}`),
};

// 挂号相关
export const registrationApi = {
  list: (params) => api.get('/schedules/registrations', { params }),
  get: (id) => api.get(`/schedules/registrations/${id}`),
  create: (data) => api.post('/schedules/register', data),
  cancel: (id) => api.post(`/schedules/registrations/${id}/cancel`),
  checkin: (id) => api.post(`/schedules/registrations/${id}/checkin`),
};

// 就诊相关
export const encounterApi = {
  list: (params) => api.get('/encounters', { params }),
  get: (id) => api.get(`/encounters/${id}`),
  update: (id, data) => api.put(`/encounters/${id}`, data),
  finish: (id) => api.post(`/encounters/${id}/finish`),
};

// 诊断相关
export const diagnosisApi = {
  list: (encounterId) => api.get(`/encounters/${encounterId}/diagnoses`),
  create: (encounterId, data) => api.post(`/encounters/${encounterId}/diagnoses`, data),
  delete: (diagnosisId) => api.delete(`/encounters/diagnoses/${diagnosisId}`),
};

// 药品相关
export const drugApi = {
  list: (params) => api.get('/prescriptions/drugs', { params }),
  get: (id) => api.get(`/prescriptions/drugs/${id}`),
};

// 处方相关
export const prescriptionApi = {
  list: (params) => api.get('/prescriptions', { params }),
  get: (id) => api.get(`/prescriptions/${id}`),
  create: (data) => api.post('/prescriptions', data),
  dispense: (id, data) => api.post(`/prescriptions/${id}/dispense`, data),
};

// 检验相关
export const labApi = {
  listTests: (params) => api.get('/lab/tests', { params }),
  listOrders: (params) => api.get('/lab/orders', { params }),
  getOrder: (id) => api.get(`/lab/orders/${id}`),
  createOrder: (data) => api.post('/lab/orders', data),
  markCollected: (id) => api.post(`/lab/orders/${id}/collect`),
  getWorklist: (params) => api.get('/lab/worklist', { params }),
  createResult: (data) => api.post('/lab/results', data),
  verifyResult: (id) => api.post(`/lab/results/${id}/verify`),
};

// 收费相关
export const billingApi = {
  listCharges: (params) => api.get('/billing/charges', { params }),
  listInvoices: (params) => api.get('/billing/invoices', { params }),
  getInvoice: (id) => api.get(`/billing/invoices/${id}`),
  createInvoice: (data) => api.post('/billing/invoices/create', data),
  voidInvoice: (id, data) => api.post(`/billing/invoices/${id}/void`, data),
  createPayment: (data) => api.post('/billing/payments', data),
  createRefund: (data) => api.post('/billing/refunds', data),
};

// 住院相关
export const inpatientApi = {
  listAdmissions: (params) => api.get('/inpatient/admissions', { params }),
  getCurrent: (params) => api.get('/inpatient/current', { params }),
  admit: (data) => api.post('/inpatient/admit', data),
  discharge: (id) => api.post(`/inpatient/discharge/${id}`),
  listBeds: (params) => api.get('/inpatient/beds', { params }),
  listWards: (params) => api.get('/inpatient/wards', { params }),
  transferBed: (admissionId, data) => api.post('/inpatient/transfer-bed', { admission_id: admissionId, ...data }),
};

// 管理员相关
export const adminApi = {
  getTables: () => api.get('/admin/tables'),
  getTableData: (tableName, params) => api.get(`/admin/tables/${tableName}`, { params }),
  getViews: () => api.get('/admin/views'),
  getViewData: (viewName, params) => api.get(`/admin/views/${viewName}`, { params }),
  getProcedures: () => api.get('/admin/procedures'),
  getProcedureInfo: (name) => api.get(`/admin/procedures/${name}`),
  callProcedure: (data) => api.post('/admin/procedures/call', data),
  executeSql: (sql) => api.post('/admin/sql/execute', sql, { 
    headers: { 'Content-Type': 'text/plain' } 
  }),
  getStats: () => api.get('/admin/stats'),
  getDepartments: () => api.get('/admin/departments'),
  getStaff: (params) => api.get('/admin/staff', { params }),
};

export default api;
