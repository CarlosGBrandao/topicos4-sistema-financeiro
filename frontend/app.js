const API_BASE_URL = document.body.dataset.apiBaseUrl || '';
const STORAGE_KEY = 'amigao-bank-token';

let accessToken = sessionStorage.getItem(STORAGE_KEY) || null;
let currentUser = null;
let refreshPromise = null;

const state = {
  partners: [],
  loans: [],
  filters: {},
};

const SERVER_LABELS = {
  TRIBUNAL: 'Tribunal',
  ESTADO: 'Estado',
  MUNICIPIO: 'Município',
  FEDERAL: 'Federal',
  OUTRO: 'Outro',
};

const AGENCY_LABELS = {
  ORGAO_1: 'Órgão 1',
  ORGAO_2: 'Órgão 2',
  ORGAO_3: 'Órgão 3',
  ORGAO_4: 'Órgão 4',
};

const elements = {
  toastStack: document.getElementById('toast-stack'),
  authLayer: document.getElementById('auth-layer'),
  loginForm: document.getElementById('login-form'),
  loginSubmit: document.getElementById('login-submit'),
  workspacePanels: document.querySelectorAll('.panel'),
  navButtons: document.querySelectorAll('[data-nav]'),
  menuButtons: document.querySelectorAll('.menu-item'),
  viewTitle: document.getElementById('view-title'),
  viewSubtitle: document.getElementById('view-subtitle'),
  userName: document.getElementById('user-name'),
  userEmail: document.getElementById('user-email'),
  logoutBtn: document.getElementById('logout-btn'),
  metricTotalLoaned: document.getElementById('metric-total-loaned'),
  metricTotalDue: document.getElementById('metric-total-due'),
  metricProfit: document.getElementById('metric-profit'),
  metricAdminShare: document.getElementById('metric-admin-share'),
  flowChart: document.getElementById('flow-chart'),
  chartPill: document.getElementById('chart-pill'),
  partnerRanking: document.getElementById('partner-ranking'),
  loanTableBody: document.getElementById('loan-table-body'),
  loanEmpty: document.getElementById('loan-empty'),
  loanForm: document.getElementById('loan-form'),
  partnerForm: document.getElementById('partner-form'),
  partnerList: document.getElementById('partner-items'),
  partnerCount: document.getElementById('partner-count'),
  filtersForm: document.getElementById('loan-filters'),
  summaryTotal: document.getElementById('summary-total'),
  summaryProfit: document.getElementById('summary-profit'),
  summaryShare: document.getElementById('summary-share'),
};

const toastIcons = {
  success: '✅',
  error: '⚠️',
  neutral: 'ℹ️',
};

const showToast = (message, type = 'neutral') => {
  if (!elements.toastStack) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="icon">${toastIcons[type] || toastIcons.neutral}</span><span>${message}</span>`;
  toast.style.opacity = '0';
  toast.style.transform = 'translateY(8px)';
  elements.toastStack.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
  });
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(12px)';
    setTimeout(() => toast.remove(), 240);
  }, 4200);
};

const toggleAuthLayer = (visible) => {
  if (!elements.authLayer) return;
  elements.authLayer.classList.toggle('hidden', !visible);
};

const applySession = ({ accessToken: token, user }, { persist = true, hydrate: shouldHydrate = true } = {}) => {
  if (!token || !user) return;
  accessToken = token;
  if (persist) {
    sessionStorage.setItem(STORAGE_KEY, token);
  }
  currentUser = user;
  if (elements.userName) elements.userName.textContent = user.name || 'Patrão';
  if (elements.userEmail) elements.userEmail.textContent = user.email || '';
  toggleAuthLayer(false);
  if (shouldHydrate) {
    setView('dashboard');
    hydrate();
  }
};

const clearSession = () => {
  accessToken = null;
  currentUser = null;
  sessionStorage.removeItem(STORAGE_KEY);
  state.partners = [];
  state.loans = [];
  multiSelects.loan.setOptions([]);
  multiSelects.filter.setOptions([]);
  multiSelects.loan.clear();
  multiSelects.filter.clear();
  renderPartnerList();
  renderLoans();
  renderDashboard();
  updateLoanPreview();
  toggleAuthLayer(true);
};

const attemptRefresh = async () => {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('refresh_failed');
      const data = await response.json();
      applySession({ accessToken: data.accessToken, user: data.user }, { hydrate: false });
      return true;
    } catch (error) {
      clearSession();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
};

const apiRequest = async (path, { method = 'GET', body, auth = true } = {}) => {
  const url = `${API_BASE_URL}${path}`;
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const options = {
    method,
    headers,
    credentials: 'include',
  };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const execute = async () => {
    const response = await fetch(url, options);
    if (response.status === 401 && auth) {
      const refreshed = await attemptRefresh();
      if (!refreshed) {
        throw new Error('Sessão expirada. Faça login novamente.');
      }
      if (accessToken) {
        options.headers.Authorization = `Bearer ${accessToken}`;
      }
      return fetch(url, options);
    }
    return response;
  };

  const response = await execute();
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json() : null;
  if (!response.ok) {
    const message = data?.message || 'Não foi possível completar a solicitação.';
    throw new Error(message);
  }
  return data;
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR').format(date);
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
};

class MultiSelect {
  constructor(root) {
    this.root = root;
    this.display = root.querySelector('.multi-display');
    this.dropdown = root.querySelector('.multi-dropdown');
    this.toggleBtn = root.querySelector('.multi-toggle');
    this.optionsContainer = root.querySelector('.multi-options');
    this.searchInput = root.querySelector('.multi-search input');
    this.clearBtn = root.querySelector('.multi-clear');
    this.placeholder = root.dataset.placeholder || 'Selecione';
    this.options = [];
    this.values = new Set();
    this.listeners = new Set();
    this.bindEvents();
    this.updateDisplay();
  }

  bindEvents() {
    this.display?.addEventListener('click', () => this.toggle());
    this.display?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.toggle();
      }
      if (event.key === 'Escape') {
        this.close();
      }
    });
    this.toggleBtn?.addEventListener('click', () => this.toggle());
    this.clearBtn?.addEventListener('click', () => this.clear());
    this.searchInput?.addEventListener('input', () => this.renderOptions());
    document.addEventListener('click', (event) => {
      if (!this.root.contains(event.target)) {
        this.close();
      }
    });
  }

  setOptions(options) {
    this.options = (options || []).map((option) => ({
      id: option.id,
      label: option.name || option.label || option.title || String(option),
    }));
    const availableIds = new Set(this.options.map((opt) => opt.id));
    this.values = new Set(Array.from(this.values).filter((value) => availableIds.has(value)));
    this.renderOptions();
    this.updateDisplay();
  }

  toggle() {
    if (!this.root) return;
    const willOpen = !this.root.classList.contains('open');
    this.root.classList.toggle('open', willOpen);
    if (willOpen) {
      this.searchInput.value = '';
      this.renderOptions();
      setTimeout(() => this.searchInput?.focus(), 0);
    }
  }

  close() {
    this.root?.classList.remove('open');
  }

  clear() {
    if (!this.values.size) return;
    this.values.clear();
    this.updateDisplay();
    this.renderOptions();
    this.emitChange();
  }

  getValue() {
    return Array.from(this.values);
  }

  setValue(values = []) {
    this.values = new Set(values);
    this.updateDisplay();
    this.renderOptions();
  }

  updateDisplay() {
    if (!this.display) return;
    this.display.innerHTML = '';
    if (!this.values.size) {
      const span = document.createElement('span');
      span.className = 'placeholder';
      span.textContent = this.placeholder;
      this.display.appendChild(span);
      return;
    }
    this.values.forEach((id) => {
      const option = this.options.find((opt) => opt.id === id);
      if (!option) return;
      const chip = document.createElement('span');
      chip.className = 'multi-chip';
      chip.textContent = option.label;
      this.display.appendChild(chip);
    });
  }

  renderOptions() {
    if (!this.optionsContainer) return;
    this.optionsContainer.innerHTML = '';
    const term = (this.searchInput?.value || '').trim().toLowerCase();
    const filtered = this.options.filter((option) => option.label.toLowerCase().includes(term));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'multi-option muted';
      empty.textContent = 'Nenhum parceiro encontrado';
      this.optionsContainer.appendChild(empty);
      return;
    }
    filtered.forEach((option) => {
      const label = document.createElement('label');
      label.className = 'multi-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = option.id;
      input.checked = this.values.has(option.id);
      input.addEventListener('change', () => {
        if (input.checked) {
          this.values.add(option.id);
        } else {
          this.values.delete(option.id);
        }
        this.updateDisplay();
        this.emitChange();
      });
      const span = document.createElement('span');
      span.textContent = option.label;
      label.append(input, span);
      this.optionsContainer.appendChild(label);
    });
  }

  onChange(callback) {
    this.listeners.add(callback);
  }

  emitChange() {
    const value = this.getValue();
    this.listeners.forEach((callback) => callback(value));
  }
}

const createMultiSelect = (selector) => {
  const root = document.querySelector(selector);
  if (!root) {
    return {
      setOptions: () => {},
      getValue: () => [],
      clear: () => {},
      onChange: () => {},
    };
  }
  return new MultiSelect(root);
};

const multiSelects = {
  loan: createMultiSelect('[data-multi="loan-partners"]'),
  filter: createMultiSelect('[data-multi="filter-partners"]'),
};

const computeLoanPreview = () => {
  const amountInput = document.getElementById('loan-amount');
  const rawValue = Number(amountInput?.value || 0);
  const partnersCount = multiSelects.loan.getValue().length;
  const principal = Number.isFinite(rawValue) ? rawValue : 0;
  const profit = principal * 0.3;
  const total = principal + profit;
  const participants = Math.max(1, partnersCount + 1);
  const share = profit / participants;
  return {
    total: total || 0,
    profit: profit || 0,
    share: share || 0,
  };
};

const updateLoanPreview = () => {
  if (!elements.summaryTotal) return;
  const preview = computeLoanPreview();
  elements.summaryTotal.textContent = formatCurrency(preview.total);
  elements.summaryProfit.textContent = formatCurrency(preview.profit);
  elements.summaryShare.textContent = formatCurrency(preview.share);
};

const setView = (view) => {
  elements.workspacePanels.forEach((panel) => {
    const match = panel.dataset.view === view;
    panel.classList.toggle('hidden', !match);
  });
  elements.menuButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.nav === view);
  });
  const viewConfig = {
    dashboard: {
      title: 'Dashboard financeiro',
      subtitle: 'Visão consolidada das dívidas e lucros',
    },
    'loans-list': {
      title: 'Empréstimos',
      subtitle: 'Gerencie cadastros, contratos e relatórios',
    },
    'loan-form': {
      title: 'Novo empréstimo',
      subtitle: 'Cadastre um novo acordo em poucos passos',
    },
    partners: {
      title: 'Parceiros',
      subtitle: 'Sua rede de colaboração estratégica',
    },
  };
  const config = viewConfig[view] || viewConfig.dashboard;
  if (elements.viewTitle) elements.viewTitle.textContent = config.title;
  if (elements.viewSubtitle) elements.viewSubtitle.textContent = config.subtitle;
  if (view === 'loan-form') {
    updateLoanPreview();
  }
};

const renderPartnerList = () => {
  if (!elements.partnerList) return;
  elements.partnerList.innerHTML = '';
  if (!state.partners.length) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'Nenhum parceiro cadastrado ainda.';
    elements.partnerList.appendChild(empty);
  } else {
    state.partners.forEach((partner) => {
      const item = document.createElement('li');
      const created = formatDate(partner.createdAt);
      item.innerHTML = `<span>${partner.name}</span><small class="muted">Desde ${created}</small>`;
      elements.partnerList.appendChild(item);
    });
  }
  if (elements.partnerCount) {
    elements.partnerCount.textContent = state.partners.length.toString();
  }
};

const renderPartnerRanking = () => {
  if (!elements.partnerRanking) return;
  elements.partnerRanking.innerHTML = '';
  const totals = new Map();
  state.loans.forEach((loan) => {
    (loan.partners || []).forEach((partner) => {
      const current = totals.get(partner.id) || { name: partner.name, amount: 0 };
      current.amount += Number(partner.share) || 0;
      totals.set(partner.id, current);
    });
  });
  const ranking = Array.from(totals.values()).sort((a, b) => b.amount - a.amount);
  if (!ranking.length) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'Os parceiros aparecerão aqui conforme participarem dos empréstimos.';
    elements.partnerRanking.appendChild(empty);
    return;
  }
  ranking.forEach((item, index) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${index + 1}. ${item.name}</span><strong>${formatCurrency(item.amount)}</strong>`;
    elements.partnerRanking.appendChild(li);
  });
};

const renderLoans = () => {
  if (!elements.loanTableBody) return;
  elements.loanTableBody.innerHTML = '';
  if (!state.loans.length) {
    elements.loanEmpty?.classList.remove('hidden');
    return;
  }
  elements.loanEmpty?.classList.add('hidden');
  state.loans.forEach((loan) => {
    const row = document.createElement('tr');
    const partners = loan.partners?.length
      ? loan.partners.map((partner) => `<span class="badge">${partner.name}</span>`).join('')
      : '<span class="muted">Sem parceiros</span>';
    const server = SERVER_LABELS[loan.serverType] || '—';
    const agency = AGENCY_LABELS[loan.linkedAgency] || '—';
    row.innerHTML = `
      <td>
        <div class="loan-client">
          <strong>${loan.fullName}</strong>
          <small class="muted">${server} • ${agency}</small>
        </div>
      </td>
      <td>${loan.cpf || '—'}</td>
      <td>${formatCurrency(loan.loanAmount)}</td>
      <td>${formatCurrency(loan.totalAmount)}</td>
      <td>${formatCurrency(loan.profitAmount)}</td>
      <td><div class="badges">${partners}</div></td>
      <td>${formatDateTime(loan.createdAt)}</td>
      <td>${formatDate(loan.paymentDate)}</td>
      <td>
        <div class="row-actions">
          <button class="download" type="button" data-action="declaration" data-id="${loan.id}">Declaração</button>
          <button class="contract" type="button" data-action="contract" data-id="${loan.id}">Contrato</button>
        </div>
      </td>
    `;
    elements.loanTableBody.appendChild(row);
  });
};

const computeDashboardMetrics = () => {
  const totals = state.loans.reduce(
    (acc, loan) => {
      acc.totalLoaned += Number(loan.loanAmount) || 0;
      acc.totalDue += Number(loan.totalAmount) || 0;
      acc.totalProfit += Number(loan.profitAmount) || 0;
      acc.adminShare += Number(loan.adminShare) || 0;
      return acc;
    },
    { totalLoaned: 0, totalDue: 0, totalProfit: 0, adminShare: 0 },
  );
  return totals;
};

const renderDashboard = () => {
  const metrics = computeDashboardMetrics();
  if (elements.metricTotalLoaned) elements.metricTotalLoaned.textContent = formatCurrency(metrics.totalLoaned);
  if (elements.metricTotalDue) elements.metricTotalDue.textContent = formatCurrency(metrics.totalDue);
  if (elements.metricProfit) elements.metricProfit.textContent = formatCurrency(metrics.totalProfit);
  if (elements.metricAdminShare) elements.metricAdminShare.textContent = formatCurrency(metrics.adminShare);
  renderPartnerRanking();
  renderFlowChart();
};

const computeFlowData = () => {
  const buckets = new Map();
  state.loans.forEach((loan) => {
    const date = new Date(loan.createdAt);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        total: 0,
        principal: 0,
        label: new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' }).format(date),
      });
    }
    const bucket = buckets.get(key);
    bucket.total += Number(loan.totalAmount) || 0;
    bucket.principal += Number(loan.loanAmount) || 0;
  });
  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, bucket]) => ({
      label: bucket.label,
      total: Number(bucket.total.toFixed(2)),
      principal: Number(bucket.principal.toFixed(2)),
    }));
};

const renderFlowChart = () => {
  if (!elements.flowChart) return;
  const ctx = elements.flowChart.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const width = elements.flowChart.clientWidth * dpr;
  const height = elements.flowChart.clientHeight * dpr;
  elements.flowChart.width = width;
  elements.flowChart.height = height;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, elements.flowChart.clientWidth, elements.flowChart.clientHeight);

  const data = computeFlowData();
  const trimmed = data.slice(-6);
  if (!trimmed.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '14px Inter, sans-serif';
    ctx.fillText('Sem dados suficientes para o gráfico.', 24, elements.flowChart.clientHeight / 2);
    if (elements.chartPill) elements.chartPill.textContent = 'Sem dados';
    return;
  }
  if (elements.chartPill) {
    elements.chartPill.textContent = `Últimos ${trimmed.length} mês(es)`;
  }
  const padding = { top: 26, right: 18, bottom: 38, left: 68 };
  const chartWidth = elements.flowChart.clientWidth - padding.left - padding.right;
  const chartHeight = elements.flowChart.clientHeight - padding.top - padding.bottom;
  const maxValue = Math.max(...trimmed.map((item) => item.total), 1);
  const stepX = trimmed.length > 1 ? chartWidth / (trimmed.length - 1) : chartWidth;

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 1;
  const gridLines = 4;
  for (let i = 0; i <= gridLines; i += 1) {
    const value = (maxValue / gridLines) * i;
    const y = padding.top + chartHeight - (chartHeight / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + chartWidth, y);
    ctx.stroke();
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(formatCurrency(value), 12, y + 4);
  }

  // X labels
  trimmed.forEach((item, index) => {
    const x = padding.left + index * stepX;
    const y = padding.top + chartHeight + 18;
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(item.label.toUpperCase(), x - 18, y + 12);
  });

  const pointsTotal = trimmed.map((item, index) => {
    const x = padding.left + index * stepX;
    const y = padding.top + chartHeight - (item.total / maxValue) * chartHeight;
    return { x, y };
  });

  const pointsPrincipal = trimmed.map((item, index) => {
    const x = padding.left + index * stepX;
    const y = padding.top + chartHeight - (item.principal / maxValue) * chartHeight;
    return { x, y };
  });

  const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
  gradient.addColorStop(0, 'rgba(109, 93, 252, 0.45)');
  gradient.addColorStop(1, 'rgba(109, 93, 252, 0.05)');

  ctx.beginPath();
  pointsTotal.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.lineTo(padding.left + chartWidth, padding.top + chartHeight);
  ctx.lineTo(padding.left, padding.top + chartHeight);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  pointsTotal.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  ctx.beginPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.9)';
  pointsPrincipal.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  pointsTotal.forEach((point) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  });
};

const loadPartners = async () => {
  try {
    const data = await apiRequest('/partners');
    state.partners = data.partners || [];
    const options = state.partners.map((partner) => ({ id: partner.id, name: partner.name }));
    multiSelects.loan.setOptions(options);
    multiSelects.filter.setOptions(options);
    renderPartnerList();
    updateLoanPreview();
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const loadLoans = async (filters = {}) => {
  try {
    state.filters = filters;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value);
      }
    });
    const query = params.toString();
    const data = await apiRequest(`/loans${query ? `?${query}` : ''}`);
    state.loans = data.loans || [];
    renderLoans();
    renderDashboard();
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const hydrate = () => {
  loadPartners();
  loadLoans(state.filters);
};

const serializeForm = (form) => {
  const data = new FormData(form);
  return Object.fromEntries(data.entries());
};

const handleLogin = async (event) => {
  event.preventDefault();
  const { email, password } = serializeForm(elements.loginForm);
  if (!email || !password) {
    showToast('Preencha e-mail e senha.', 'error');
    return;
  }
  elements.loginSubmit.disabled = true;
  try {
    const response = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    if (response?.accessToken && response?.user) {
      applySession({ accessToken: response.accessToken, user: response.user });
      showToast('Bem-vindo de volta!', 'success');
    } else {
      throw new Error('Resposta inválida do servidor.');
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    elements.loginSubmit.disabled = false;
  }
};

const handleLogout = async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch (error) {
    console.warn('Erro ao encerrar sessão:', error);
  } finally {
    clearSession();
    showToast('Sessão finalizada.', 'neutral');
  }
};

const handlePartnerSubmit = async (event) => {
  event.preventDefault();
  const { name } = serializeForm(elements.partnerForm);
  if (!name?.trim()) {
    showToast('Informe o nome do parceiro.', 'error');
    return;
  }
  try {
    await apiRequest('/partners', { method: 'POST', body: { name: name.trim() } });
    elements.partnerForm.reset();
    showToast('Parceiro cadastrado com sucesso!', 'success');
    loadPartners();
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const handleLoanSubmit = async (event) => {
  event.preventDefault();
  const data = serializeForm(elements.loanForm);
  const partners = multiSelects.loan.getValue();
  const payload = {
    fullName: data.fullName?.trim(),
    cpf: data.cpf?.trim(),
    rg: data.rg?.trim(),
    birthDate: data.birthDate,
    serverType: data.serverType,
    linkedAgency: data.linkedAgency,
    paymentDate: data.paymentDate,
    loanAmount: Number(data.loanAmount || 0),
    partners,
    notes: data.notes,
    address: {
      zipCode: data.zipCode,
      street: data.street,
      number: data.number,
      neighborhood: data.neighborhood,
      city: data.city,
      state: data.state,
      complement: data.complement,
    },
    contact: {
      phone: data.phone,
      email: data.email,
    },
  };
  if (!payload.fullName || !payload.cpf) {
    showToast('Nome completo e CPF são obrigatórios.', 'error');
    return;
  }
  if (!payload.loanAmount || payload.loanAmount <= 0) {
    showToast('Informe um valor de empréstimo válido.', 'error');
    return;
  }
  try {
    await apiRequest('/loans', { method: 'POST', body: payload });
    elements.loanForm.reset();
    multiSelects.loan.clear();
    updateLoanPreview();
    showToast('Empréstimo registrado com sucesso!', 'success');
    loadLoans(state.filters);
    setView('loans-list');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const handleFilterSubmit = (event) => {
  event.preventDefault();
  const data = serializeForm(elements.filtersForm);
  const partnerIds = multiSelects.filter.getValue();
  const filters = {
    ...data,
  };
  if (partnerIds.length) {
    filters.partnerIds = partnerIds.join(',');
  } else {
    delete filters.partnerIds;
  }
  loadLoans(filters);
};

const handleFilterReset = () => {
  multiSelects.filter.clear();
  loadLoans({});
};

const downloadDocument = async (id, type) => {
  if (!id || !type) return;
  const endpoint = type === 'contract' ? '/loans/document/contract' : '/loans/document/declaration';
  try {
    const headers = {};
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const url = `${API_BASE_URL}${endpoint}?id=${encodeURIComponent(id)}`;
    const execute = async () =>
      fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers,
      });
    let response = await execute();
    if (response.status === 401) {
      const refreshed = await attemptRefresh();
      if (!refreshed) {
        throw new Error('Sessão expirada. Faça login novamente.');
      }
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      response = await execute();
    }
    if (!response.ok) {
      throw new Error('Não foi possível gerar o documento.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const prefix = type === 'contract' ? 'contrato' : 'declaracao';
    link.href = url;
    link.download = `${prefix}-${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Documento gerado com sucesso!', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const initLoanTableActions = () => {
  elements.loanTableBody?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    downloadDocument(id, action);
  });
};

const initNavigation = () => {
  const handleNav = (event) => {
    const button = event.currentTarget;
    const view = button.dataset.nav;
    if (view) setView(view);
  };
  elements.navButtons.forEach((button) => button.addEventListener('click', handleNav));
  elements.menuButtons.forEach((button) => button.addEventListener('click', handleNav));
};

const initBackground = () => {
  const canvas = document.getElementById('bg');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const dots = Array.from({ length: 36 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: 1.2 + Math.random() * 2.4,
    vx: -0.4 + Math.random() * 0.8,
    vy: -0.4 + Math.random() * 0.8,
  }));

  const resize = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const frame = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.fillStyle = '#050712';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    const gradients = [
      ctx.createRadialGradient(window.innerWidth * 0.2, window.innerHeight * 0.25, 0, window.innerWidth * 0.2, window.innerHeight * 0.25, Math.max(window.innerWidth, window.innerHeight) * 0.6),
      ctx.createRadialGradient(window.innerWidth * 0.8, window.innerHeight * 0.1, 0, window.innerWidth * 0.8, window.innerHeight * 0.1, Math.max(window.innerWidth, window.innerHeight) * 0.5),
      ctx.createRadialGradient(window.innerWidth * 0.1, window.innerHeight * 0.9, 0, window.innerWidth * 0.1, window.innerHeight * 0.9, Math.max(window.innerWidth, window.innerHeight) * 0.6),
    ];
    gradients[0].addColorStop(0, 'rgba(86, 204, 242, 0.18)');
    gradients[0].addColorStop(1, 'rgba(86, 204, 242, 0)');
    gradients[1].addColorStop(0, 'rgba(189, 84, 255, 0.22)');
    gradients[1].addColorStop(1, 'rgba(189, 84, 255, 0)');
    gradients[2].addColorStop(0, 'rgba(255, 99, 132, 0.16)');
    gradients[2].addColorStop(1, 'rgba(255, 99, 132, 0)');
    gradients.forEach((gradient) => {
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    });
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    dots.forEach((dot) => {
      dot.x += dot.vx;
      dot.y += dot.vy;
      if (dot.x < -20) dot.x = window.innerWidth + 20;
      if (dot.x > window.innerWidth + 20) dot.x = -20;
      if (dot.y < -20) dot.y = window.innerHeight + 20;
      if (dot.y > window.innerHeight + 20) dot.y = -20;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    });
    requestAnimationFrame(frame);
  };

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
};

const restoreSession = async () => {
  if (!accessToken) {
    toggleAuthLayer(true);
    return;
  }
  try {
    const data = await apiRequest('/me');
    if (data?.user) {
      applySession({ accessToken, user: data.user }, { persist: false });
      toggleAuthLayer(false);
    } else {
      clearSession();
    }
  } catch (error) {
    console.warn('Sessão expirada:', error.message);
    clearSession();
  }
};

const initEventListeners = () => {
  elements.loginForm?.addEventListener('submit', handleLogin);
  elements.logoutBtn?.addEventListener('click', handleLogout);
  elements.partnerForm?.addEventListener('submit', handlePartnerSubmit);
  elements.loanForm?.addEventListener('submit', handleLoanSubmit);
  elements.filtersForm?.addEventListener('submit', handleFilterSubmit);
  elements.filtersForm?.addEventListener('reset', handleFilterReset);
  document.getElementById('loan-amount')?.addEventListener('input', updateLoanPreview);
  multiSelects.loan.onChange(updateLoanPreview);
};

const bootstrap = () => {
  initBackground();
  initNavigation();
  initLoanTableActions();
  initEventListeners();
  updateLoanPreview();
  restoreSession();
};

bootstrap();
