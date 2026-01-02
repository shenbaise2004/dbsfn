const state = {
  roles: [],
  role: null,
  userId: null,
  menu: [],
  selected: null,
  page: 1,
  pageSize: 20,
  total: null,
  columns: [],
  rows: [],
  pkColumns: [],
  selectedRow: null,
  objectInfo: null,
  insertExample: {},
  formMode: 'edit',
  notificationTimer: null
};

const dom = {
  roleDisplay: document.getElementById('roleDisplay'),
  roleOptions: document.getElementById('roleOptions'),
  userIdInput: document.getElementById('userIdInput'),
  switchUserBtn: document.getElementById('switchUserBtn'),
  menu: document.getElementById('menu'),
  columns: document.getElementById('columns'),
  tableContainer: document.getElementById('tableContainer'),
  prevPage: document.getElementById('prevPage'),
  nextPage: document.getElementById('nextPage'),
  pageInfo: document.getElementById('pageInfo'),
  notification: document.getElementById('notification'),
  editHint: document.getElementById('editHint'),
  editForm: document.getElementById('editForm'),
  saveEdit: document.getElementById('saveEdit'),
  editModal: document.getElementById('editModal'),
  editTitle: document.getElementById('editTitle'),
  editSubtitle: document.getElementById('editSubtitle'),
  editClose: document.getElementById('editClose'),
  pageJump: document.getElementById('pageJump'),
  jumpGo: document.getElementById('jumpGo'),
  toggleColumns: document.getElementById('toggleColumns'),
  columnsWrapper: document.getElementById('columnsWrapper'),
  insertBtn: document.getElementById('insertBtn')
};

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text();
    try {
      const obj = JSON.parse(text);
      throw new Error(obj.message || text || '请求失败');
    } catch {
      throw new Error(text || '请求失败');
    }
  }
  return res.json();
}

function showNotification(message, options = {}) {
  if (state.notificationTimer) {
    clearTimeout(state.notificationTimer);
    state.notificationTimer = null;
  }
  if (!message) {
    dom.notification.innerHTML = '';
    return;
  }
  const type = options.type || 'alert';
  const duration = options.duration;
  const className = type === 'success' ? 'toast success' : 'alert';
  dom.notification.innerHTML = `<div class="${className}">${message}</div>`;
  if (duration && duration > 0) {
    state.notificationTimer = setTimeout(() => {
      dom.notification.innerHTML = '';
      state.notificationTimer = null;
    }, duration);
  }
}

function renderRoleOptions() {
  dom.roleOptions.innerHTML = '';
  state.roles.forEach((role) => {
    const option = document.createElement('div');
    option.className = 'role-option';
    option.textContent = role;
    option.addEventListener('click', async () => {
      state.role = role;
      toggleRoleOptions(false);
      dom.roleDisplay.textContent = role;
      state.page = 1;
      await loadMenu(state.role);
    });
    dom.roleOptions.appendChild(option);
  });
  dom.roleDisplay.textContent = state.role || '选择角色';
}

function renderMenu() {
  dom.menu.innerHTML = '';
  state.menu.forEach((item) => {
    const div = document.createElement('div');
    div.className = 'menu-item';
    if (state.selected === item.name) div.classList.add('active');

    const left = document.createElement('div');
    left.className = 'menu-item-content';
    left.innerHTML = `<strong>${item.displayName || item.name}</strong>`;

    const right = document.createElement('div');
    right.className = 'item-meta';
    const type = document.createElement('span');
    type.className = `type-badge ${item.type === 'VIEW' ? 'view' : 'table'}`;
    type.textContent = item.type === 'VIEW' ? '视图' : '表';
    right.appendChild(type);

    div.appendChild(left);
    div.appendChild(right);

    div.addEventListener('click', () => {
      state.selected = item.name;
      state.selectedRow = null;
      state.page = 1;
      renderMenu();
      loadObject(item.name);
    });

    dom.menu.appendChild(div);
  });
}

// 从列注释中提取简洁的中文标签（移除括号中的英文说明）
function extractLabel(columnComment, fallback) {
  if (!columnComment || !columnComment.trim()) return fallback;
  // 移除括号及其内容（如"检验单状态（ORDERED=已开单...）"变为"检验单状态"）
  const cleaned = columnComment.replace(/[（(][^）)]*[）)]/g, '').trim();
  return cleaned || columnComment.trim();
}

function renderColumns(columns) {
  dom.columns.innerHTML = '';
  if (!columns || !columns.length) {
    dom.columns.innerHTML = '<div class="empty">无列信息</div>';
    return;
  }
  columns.forEach((col) => {
    const label = extractLabel(col.columnComment, col.name);
    // 简化类型显示，只显示可空信息
    const nullableText = col.isNullable === 'NO' ? '' : '';
    const chip = document.createElement('div');
    chip.className = 'column-chip';
    chip.innerHTML = `<strong>${label}</strong>${nullableText ? `<span>${nullableText}</span>` : ''}`;
    dom.columns.appendChild(chip);
  });
}

function renderTable(columns, rows) {
  if (!rows || rows.length === 0) {
    dom.tableContainer.innerHTML = '<div class="empty">没有可展示的数据</div>';
    return;
  }
  const headers = columns.map((c) => c.name);
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headers.forEach((h, idx) => {
    const th = document.createElement('th');
    const col = columns[idx];
    const label = extractLabel(col.columnComment, h);
    th.textContent = label;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    headers.forEach((h) => {
      const td = document.createElement('td');
      const value = row[h];
      td.textContent = value === null || value === undefined ? '' : value;
      tr.appendChild(td);
    });
    if (state.objectInfo && state.objectInfo.writable && state.pkColumns.length) {
      tr.classList.add('clickable');
      tr.addEventListener('click', () => {
        state.selectedRow = row;
        openEditModal();
      });
    }
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  dom.tableContainer.innerHTML = '';
  dom.tableContainer.appendChild(table);
}

function renderObjectView(data) {
  state.objectInfo = data.object;
  state.columns = data.columns || [];
  state.rows = data.rows || [];
  state.insertExample = {};
  state.pkColumns = state.columns.filter((c) => c.columnKey === 'PRI').map((c) => c.name);
  if (!state.pkColumns.length && state.columns.length) {
    state.pkColumns = [state.columns[0].name];
  }

  if (dom.insertBtn) {
    dom.insertBtn.style.display = data.object.insertable ? 'inline-flex' : 'none';
    dom.insertBtn.disabled = !data.object.insertable;
  }

  renderColumns(data.columns || []);
  renderTable(data.columns || [], data.rows || []);

  const total = data.pagination.total;
  const totalPages = total ? Math.max(1, Math.ceil(total / data.pagination.pageSize)) : null;
  dom.pageInfo.textContent = totalPages
    ? `第 ${data.pagination.page} 页 / 共 ${totalPages} 页`
    : `第 ${data.pagination.page} 页`;
  dom.prevPage.disabled = data.pagination.page <= 1;
  dom.nextPage.disabled = totalPages ? data.pagination.page >= totalPages : false;
}

async function loadRoles() {
  try {
    const data = await fetchJson('/api/roles');
    state.roles = data.roles || [];
    state.role = state.roles.includes('super_admin') ? 'super_admin' : state.roles[0];
    renderRoleOptions();
    await loadMenu(state.role);
  } catch (err) {
    showNotification(err.message);
  }
}

async function loadMenu(role) {
  try {
    const data = await fetchJson(`/api/menu?role=${encodeURIComponent(role)}`);
    state.menu = data.items || [];
    if (!state.menu.length) {
      showNotification('该角色没有可见对象');
    } else {
      showNotification('');
    }
    renderMenu();
    if (state.menu.length) {
      state.selected = state.menu[0].name;
      loadObject(state.selected);
    } else {
      dom.tableContainer.innerHTML = '';
      dom.columns.innerHTML = '';
      dom.tableContainer.innerHTML = '';
      dom.columns.innerHTML = '';
    }
  } catch (err) {
    showNotification(err.message);
  }
}

function buildApiUrl(base, params = {}) {
  const url = new URL(base, window.location.origin);
  url.searchParams.set('role', state.role);
  if (state.userId) {
    url.searchParams.set('userId', state.userId);
  }
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.pathname + url.search;
}

async function loadObject(objectName, page = state.page) {
  try {
    state.selectedRow = null;
    dom.tableContainer.innerHTML = '<div class="empty">加载中...</div>';
    const data = await fetchJson(
      buildApiUrl(`/api/objects/${encodeURIComponent(objectName)}`, { page, pageSize: state.pageSize })
    );
    state.page = page;
    state.total = data.pagination.total;
    renderObjectView(data);
  } catch (err) {
    showNotification(err.message);
    dom.tableContainer.innerHTML = '<div class="empty">加载失败</div>';
  }
}

function toggleRoleOptions(show) {
  dom.roleOptions.style.display = show ? 'block' : 'none';
}

dom.roleDisplay.addEventListener('click', () => {
  const visible = dom.roleOptions.style.display === 'block';
  toggleRoleOptions(!visible);
});

document.addEventListener('click', (e) => {
  if (!dom.roleDisplay.contains(e.target) && !dom.roleOptions.contains(e.target)) {
    toggleRoleOptions(false);
  }
});

dom.prevPage.addEventListener('click', () => {
  if (state.page > 1 && state.selected) {
    loadObject(state.selected, state.page - 1);
  }
});

dom.nextPage.addEventListener('click', () => {
  if (state.selected) {
    loadObject(state.selected, state.page + 1);
  }
});

dom.jumpGo.addEventListener('click', () => {
  let target = Number(dom.pageJump.value);
  if (!state.selected || !target || target < 1) return;
  if (state.total) {
    const maxPage = Math.max(1, Math.ceil(state.total / state.pageSize));
    target = Math.min(target, maxPage);
  }
  loadObject(state.selected, target);
});

dom.toggleColumns.addEventListener('click', () => {
  const closed = dom.columnsWrapper.classList.contains('closed');
  if (closed) {
    dom.columnsWrapper.classList.remove('closed');
    dom.columnsWrapper.classList.add('open');
    dom.toggleColumns.textContent = '收起';
  } else {
    dom.columnsWrapper.classList.add('closed');
    dom.columnsWrapper.classList.remove('open');
    dom.toggleColumns.textContent = '展开';
  }
});

if (dom.insertBtn) {
  dom.insertBtn.addEventListener('click', async () => {
    if (!state.objectInfo || !state.objectInfo.insertable) return;
    dom.insertBtn.disabled = true;
    state.selectedRow = null;
    try {
      const resp = await fetchJson(
        buildApiUrl(`/api/objects/${encodeURIComponent(state.selected)}/example`)
      );
      state.insertExample = resp.example || {};
    } catch (err) {
      showNotification(err.message);
      state.insertExample = buildInsertExampleLocal();
    } finally {
      dom.insertBtn.disabled = false;
    }
    openEditModal('insert');
  });
}

function buildInsertExampleLocal() {
  if (!state.columns || !state.columns.length) return {};
  const sampleRow = state.rows && state.rows.length ? state.rows[0] : {};
  const now = new Date();
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const uniqueSuffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  
  // 从现有数据中获取最大主键值（如果有的话）
  const getMaxPkValue = (colName) => {
    if (!state.rows || !state.rows.length) return 0;
    let maxVal = 0;
    state.rows.forEach(row => {
      const val = Number(row[colName]);
      if (!isNaN(val) && val > maxVal) maxVal = val;
    });
    return maxVal;
  };
  
  const example = {};

  state.columns.forEach((col) => {
    const type = (col.dataType || '').toLowerCase();
    const comment = (col.columnComment || '').toLowerCase();
    const autoIncrement = (col.extra || '').toLowerCase().includes('auto_increment');
    const maxLength = col.maxLength || 64;
    const sample = sampleRow ? sampleRow[col.name] : undefined;
    let val = col.columnDefault;
    if (val === null || val === undefined) {
      val = sample;
    }
    if (typeof val === 'string' && val.toUpperCase() === 'CURRENT_TIMESTAMP') {
      val = `${dateStr} ${timeStr}`;
    }

    if (autoIncrement) {
      val = '';
    } else if (col.columnKey === 'PRI') {
      // 为主键生成不冲突的值
      if (type.includes('int') || type.includes('decimal') || type.includes('numeric')) {
        const maxExisting = getMaxPkValue(col.name);
        const randomOffset = Math.floor(Math.random() * 1000) + 1;
        val = maxExisting + randomOffset;
      } else {
        val = `${col.name}_${uniqueSuffix}`;
      }
    } else if (type.includes('datetime') || type.includes('timestamp')) {
      val = `${dateStr} ${timeStr}`;
    } else if (type === 'date') {
      val = dateStr;
    } else if (type === 'time') {
      val = timeStr;
    } else if (comment.includes('日期') || comment.includes('时间')) {
      val = `${dateStr} ${timeStr}`;
    } else if (type.includes('int') || type.includes('decimal') || type.includes('numeric') || type.includes('float')) {
      // 对于数字类型，优先使用 sample 值；如果没有则生成随机值
      const fallbackNumber = Math.floor(Math.random() * 10000) + 1;
      val = val !== undefined && val !== null ? val : (sample !== undefined && sample !== null ? sample : fallbackNumber);
    } else if (type.includes('char') || type.includes('text') || type.includes('enum')) {
      const base = val !== undefined && val !== null ? String(val) : `${col.name}_${uniqueSuffix}`;
      val = base.slice(0, maxLength);
    } else {
      val = val !== undefined && val !== null ? val : `${col.name}_${uniqueSuffix}`;
    }

    example[col.name] = val ?? '';
  });

  return example;
}

function buildForm(mode = 'edit') {
  const writable = state.objectInfo && state.objectInfo.writable;
  const insertable = state.objectInfo && state.objectInfo.insertable;
  const isInsert = mode === 'insert';

  if (!state.selected || !state.objectInfo) {
    dom.editHint.textContent = '选择左侧对象后可操作。';
    dom.editForm.innerHTML = '';
    dom.saveEdit.disabled = true;
    return false;
  }

  if (isInsert) {
    if (!insertable) {
      dom.editHint.textContent = '当前对象无插入权限。';
      dom.editForm.innerHTML = '';
      dom.saveEdit.disabled = true;
      return false;
    }
  } else {
    if (!writable) {
      dom.editHint.textContent = '当前对象只读，无法修改。';
      dom.editForm.innerHTML = '';
      dom.saveEdit.disabled = true;
      return false;
    }
    if (!state.pkColumns.length) {
      dom.editHint.textContent = '未发现主键，无法定位行进行修改。';
      dom.editForm.innerHTML = '';
      dom.saveEdit.disabled = true;
      return false;
    }
    if (!state.selectedRow) {
      dom.editHint.textContent = '点击数据行以加载编辑表单。';
      dom.editForm.innerHTML = '';
      dom.saveEdit.disabled = true;
      return false;
    }
  }

  const initialData =
    isInsert && state.insertExample && Object.keys(state.insertExample).length
      ? state.insertExample
      : isInsert
      ? buildInsertExampleLocal()
      : state.selectedRow || {};
  dom.editHint.textContent = isInsert
    ? '预填一组可用示例，可直接提交或按需修改。'
    : `编辑 ${state.objectInfo.displayName || state.objectInfo.name}（主键：${state.pkColumns.join(', ')}）`;
  dom.editForm.innerHTML = '';

  state.columns.forEach((col) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'field';
    const label = document.createElement('label');
    label.textContent = (col.columnComment && col.columnComment.trim()) || col.name;
    if (!isInsert && col.columnKey === 'PRI') {
      label.textContent += ' (主键)';
    }
    const input = document.createElement('input');
    input.type = 'text';
    input.value = initialData[col.name] ?? '';
    input.dataset.col = col.name;

    const autoIncrement = (col.extra || '').toLowerCase().includes('auto_increment');
    if (autoIncrement) {
      input.placeholder = '自动生成';
    }

    if (!isInsert && col.columnKey === 'PRI') {
      input.readOnly = true;
      input.classList.add('readonly');
    }

    input.dataset.autoincrement = autoIncrement ? 'true' : 'false';
    wrapper.appendChild(label);
    wrapper.appendChild(input);
    dom.editForm.appendChild(wrapper);
  });

  dom.saveEdit.disabled = false;
  return true;
}

function openEditModal(mode = 'edit') {
  state.formMode = mode;
  if (!buildForm(mode)) return;
  dom.editTitle.textContent =
    mode === 'insert' ? `插入 ${state.objectInfo.displayName || state.objectInfo.name}` : state.objectInfo.displayName || state.objectInfo.name;
  dom.editSubtitle.textContent = mode === 'insert' ? '新增记录' : '编辑记录';
  dom.saveEdit.textContent = mode === 'insert' ? '提交插入' : '保存修改';
  dom.editModal.classList.remove('hidden');
}

function closeEditModal() {
  dom.editModal.classList.add('hidden');
}

dom.editClose.addEventListener('click', closeEditModal);
dom.editModal.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-backdrop')) {
    closeEditModal();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeEditModal();
});

function normalizeValue(val) {
  if (val === '' || val === undefined) return null;
  // If ISO string with Z, convert to MySQL compatible datetime
  if (typeof val === 'string' && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d+Z/.test(val)) {
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
        d.getMinutes()
      )}:${pad(d.getSeconds())}`;
    }
  }
  return val;
}

function collectFormData() {
  const data = {};
  dom.editForm.querySelectorAll('input[data-col]').forEach((input) => {
    const key = input.dataset.col;
    const val = normalizeValue(input.value);
    const isAuto = input.dataset.autoincrement === 'true';
    if (state.formMode === 'insert' && isAuto && (val === null || val === undefined || val === '')) {
      return;
    }
    data[key] = val;
  });
  return data;
}

async function submitUpdate() {
  if (!state.objectInfo || !state.objectInfo.writable || !state.selectedRow || !state.pkColumns.length) return;
  const data = collectFormData();
  const where = {};
  state.pkColumns.forEach((pk) => {
    where[pk] = state.selectedRow[pk];
  });
  if (!Object.keys(data).length) {
    showNotification('没有可提交的数据');
    return;
  }
  try {
    await fetchJson(buildApiUrl(`/api/objects/${encodeURIComponent(state.selected)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, where })
    });
    showNotification('更新成功', { type: 'success', duration: 1000 });
    closeEditModal();
    loadObject(state.selected, state.page);
  } catch (err) {
    showNotification(err.message);
  }
}

async function submitInsert() {
  if (!state.objectInfo || !state.objectInfo.insertable) return;
  const data = collectFormData();
  if (!Object.keys(data).length) {
    showNotification('请填写至少一列数据');
    return;
  }
  try {
    await fetchJson(buildApiUrl(`/api/objects/${encodeURIComponent(state.selected)}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data })
    });
    showNotification('插入成功', { type: 'success', duration: 1000 });
    closeEditModal();
    loadObject(state.selected, state.page);
  } catch (err) {
    showNotification(err.message);
  }
}

dom.saveEdit.addEventListener('click', () => {
  if (state.formMode === 'insert') {
    submitInsert();
  } else {
    submitUpdate();
  }
});

// 用户切换功能
if (dom.switchUserBtn) {
  dom.switchUserBtn.addEventListener('click', () => {
    const userId = dom.userIdInput.value.trim();
    if (userId) {
      state.userId = userId;
      showNotification(`已切换到用户 ID: ${userId}`, { type: 'success', duration: 1500 });
    } else {
      state.userId = null;
      showNotification('已重置为默认用户', { type: 'success', duration: 1500 });
    }
    // 刷新当前数据
    if (state.selected) {
      loadObject(state.selected, state.page);
    }
  });
  
  dom.userIdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      dom.switchUserBtn.click();
    }
  });
}

loadRoles();
