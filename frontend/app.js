const API_BASE_URL = document.body.dataset.apiBaseUrl || 'http://localhost:4000';
const STORAGE_KEY = 'amigao_access_token';

let accessToken = sessionStorage.getItem(STORAGE_KEY) || null;
let currentUser = null;
let refreshPromise = null;

const elements = {
  year: document.getElementById('year'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.panel'),
  authSection: document.getElementById('auth-section'),
  dashboardSection: document.getElementById('dashboard-section'),
  loginForm: document.getElementById('login-form'),
  registerForm: document.getElementById('register-form'),
  passwordForm: document.getElementById('password-form'),
  logoutBtn: document.getElementById('logout-btn'),
  enableMfaBtn: document.getElementById('enable-mfa-btn'),
  disableMfaBtn: document.getElementById('disable-mfa-btn'),
  backupCodesBtn: document.getElementById('backup-codes-btn'),
  eventsList: document.getElementById('events-list'),
  refreshEventsBtn: document.getElementById('refresh-events-btn'),
  toastStack: document.getElementById('toast-stack'),
  modal: document.getElementById('modal'),
  modalBody: document.querySelector('#modal .modal-body'),
  modalClose: document.querySelector('#modal .close'),
  userName: document.getElementById('user-name'),
  profileName: document.getElementById('profile-name'),
  profileEmail: document.getElementById('profile-email'),
  profileMfa: document.getElementById('profile-mfa'),
  profilePasswordUpdated: document.getElementById('profile-password-updated'),
  mfaStatusPill: document.getElementById('mfa-status-pill'),
  mfaInfo: document.getElementById('mfa-info'),
};

elements.year.textContent = new Date().getFullYear();

const eventTypeLabels = {
  ACCOUNT_REGISTERED: 'Conta criada',
  LOGIN_SUCCESS: 'Login realizado',
  LOGIN_FAILED: 'Tentativa de login bloqueada',
  LOGIN_USING_BACKUP_CODE: 'Login com código de backup',
  TOKEN_REFRESHED: 'Token renovado',
  PASSWORD_CHANGED: 'Senha alterada',
  MFA_ENABLED: 'MFA habilitada',
  MFA_DISABLED: 'MFA desativada',
  BACKUP_CODES_REGENERATED: 'Novos códigos de backup',
  LOGOUT: 'Sessão encerrada',
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const showToast = (message, type = 'success') => {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️';
  toast.innerHTML = `<span class="icon">${icon}</span><span>${message}</span>`;
  elements.toastStack.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(12px)';
    setTimeout(() => toast.remove(), 220);
  }, 4200);
};

const clearSession = () => {
  accessToken = null;
  currentUser = null;
  sessionStorage.removeItem(STORAGE_KEY);
  elements.authSection.classList.remove('hidden');
  elements.dashboardSection.classList.add('hidden');
};

const applySession = (payload) => {
  if (!payload?.accessToken || !payload?.user) return;
  accessToken = payload.accessToken;
  sessionStorage.setItem(STORAGE_KEY, accessToken);
  currentUser = payload.user;
  updateProfile(currentUser);
  elements.authSection.classList.add('hidden');
  elements.dashboardSection.classList.remove('hidden');
};

const attemptRefresh = async () => {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) throw new Error('refresh_failed');
      const data = await response.json();
      applySession(data);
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
      const retryResponse = await fetch(url, options);
      return retryResponse;
    }
    return response;
  };

  const response = await execute();
  let data = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }
  if (!response.ok) {
    throw new Error(data.message || 'Algo inesperado aconteceu.');
  }
  return data;
};

const updateProfile = (user) => {
  if (!user) return;
  elements.userName.textContent = user.name;
  elements.profileName.textContent = user.name;
  elements.profileEmail.textContent = user.email;
  elements.profilePasswordUpdated.textContent = formatDateTime(user.lastPasswordChange);
  if (user.totpEnabled) {
    elements.profileMfa.textContent = 'Ativa';
    elements.profileMfa.style.color = 'var(--success)';
    elements.mfaStatusPill.textContent = 'Dupla verificação ativa';
    elements.mfaStatusPill.style.background = 'rgba(76, 217, 100, 0.18)';
    elements.enableMfaBtn.disabled = true;
    elements.disableMfaBtn.disabled = false;
    elements.backupCodesBtn.disabled = false;
  } else {
    elements.profileMfa.textContent = 'Desativada';
    elements.profileMfa.style.color = 'var(--danger)';
    elements.mfaStatusPill.textContent = 'MFA desativada';
    elements.mfaStatusPill.style.background = 'rgba(255, 92, 92, 0.22)';
    elements.enableMfaBtn.disabled = false;
    elements.disableMfaBtn.disabled = true;
    elements.backupCodesBtn.disabled = true;
  }
  elements.mfaInfo.classList.add('hidden');
};

const renderEvents = (events = []) => {
  elements.eventsList.innerHTML = '';
  if (!events.length) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="title">Nenhum evento registrado ainda.</span>';
    elements.eventsList.appendChild(li);
    return;
  }
  events.forEach((event) => {
    const li = document.createElement('li');
    const title = document.createElement('p');
    title.className = 'title';
    title.textContent = eventTypeLabels[event.type] || event.type;
    const meta = document.createElement('p');
    meta.className = 'meta';
    const details = [];
    details.push(formatDateTime(event.createdAt));
    if (event.ip) details.push(`IP ${event.ip}`);
    if (event.userAgent) details.push(event.userAgent);
    meta.textContent = details.join(' • ');
    li.appendChild(title);
    li.appendChild(meta);
    elements.eventsList.appendChild(li);
  });
};

const loadEvents = async () => {
  try {
    const data = await apiRequest('/security/events');
    renderEvents(data.events || []);
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const fetchProfile = async () => {
  try {
    const data = await apiRequest('/me');
    if (data?.user) {
      currentUser = data.user;
      updateProfile(currentUser);
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const openModal = (content) => {
  elements.modalBody.innerHTML = '';
  if (typeof content === 'string') {
    elements.modalBody.innerHTML = content;
  } else if (content instanceof Node) {
    elements.modalBody.appendChild(content);
  }
  elements.modal.classList.remove('hidden');
};

const closeModal = () => {
  elements.modal.classList.add('hidden');
  elements.modalBody.innerHTML = '';
};

elements.modalClose.addEventListener('click', closeModal);
elements.modal.addEventListener('click', (event) => {
  if (event.target === elements.modal) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.modal.classList.contains('hidden')) {
    closeModal();
  }
});

const handleLogin = async (event) => {
  event.preventDefault();
  const formData = new FormData(elements.loginForm);
  const payload = {
    email: formData.get('email'),
    password: formData.get('password'),
  };
  const totp = formData.get('totp');
  const backup = formData.get('backup');
  if (totp) payload.totp = totp.replace(/\s+/g, '');
  if (backup) payload.backupCode = backup.trim();
  try {
    const data = await apiRequest('/auth/login', { method: 'POST', body: payload, auth: false });
    applySession(data);
    elements.loginForm.reset();
    await fetchProfile();
    await loadEvents();
    showToast('Login realizado com sucesso!');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

elements.loginForm.addEventListener('submit', handleLogin);

const handleRegister = async (event) => {
  event.preventDefault();
  const formData = new FormData(elements.registerForm);
  const payload = {
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
  };
  try {
    await apiRequest('/auth/register', { method: 'POST', body: payload, auth: false });
    showToast('Conta criada! Agora é só entrar e ativar a MFA.');
    elements.registerForm.reset();
    switchTab('login-panel');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

elements.registerForm.addEventListener('submit', handleRegister);

const handlePasswordChange = async (event) => {
  event.preventDefault();
  const formData = new FormData(elements.passwordForm);
  const payload = {
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
  };
  try {
    await apiRequest('/auth/change-password', { method: 'POST', body: payload });
    elements.passwordForm.reset();
    showToast('Senha atualizada com sucesso. Faça login novamente.');
    clearSession();
  } catch (error) {
    showToast(error.message, 'error');
  }
};

elements.passwordForm.addEventListener('submit', handlePasswordChange);

const handleLogout = async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch (error) {
    // mesmo que falhe, limpamos localmente
  } finally {
    clearSession();
    showToast('Sessão encerrada com segurança.');
  }
};

elements.logoutBtn.addEventListener('click', handleLogout);

const displayBackupCodes = (codes) => {
  const list = document.createElement('div');
  list.innerHTML = `
    <h2>Códigos de backup</h2>
    <p>Guarde esses códigos em local seguro. Cada um só pode ser usado uma vez.</p>
    <div class="info-box">${codes.map((code) => `<div>${code}</div>`).join('')}</div>
    <button class="primary" type="button" id="close-backup-btn">Entendi</button>
  `;
  openModal(list);
  list.querySelector('#close-backup-btn').addEventListener('click', closeModal);
};

const startMfaSetup = async () => {
  try {
    const data = await apiRequest('/auth/mfa/setup', { method: 'POST' });
    const container = document.createElement('div');
    container.innerHTML = `
      <h2>Ativar MFA</h2>
      <p>Escaneie o QR Code no seu autenticador ou digite a chave manual abaixo.</p>
      <div class="info-box">
        <strong>Chave manual:</strong><br />
        ${data.manualKey}
      </div>
      <p>Se preferir, use este link: <a href="${data.otpauthUrl}" target="_blank" rel="noopener">${data.otpauthUrl}</a></p>
      <label for="mfa-token-input">Código de 6 dígitos</label>
      <input id="mfa-token-input" type="text" inputmode="numeric" maxlength="6" placeholder="123456" />
      <button class="primary" type="button" id="confirm-mfa-btn">Confirmar ativação</button>
    `;
    openModal(container);
    container.querySelector('#confirm-mfa-btn').addEventListener('click', async () => {
      const token = container.querySelector('#mfa-token-input').value.trim();
      if (!token) {
        showToast('Informe o código gerado no autenticador.', 'error');
        return;
      }
      try {
        const result = await apiRequest('/auth/mfa/verify', { method: 'POST', body: { token } });
        closeModal();
        showToast('MFA habilitada!');
        await fetchProfile();
        displayBackupCodes(result.backupCodes || []);
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  } catch (error) {
    showToast(error.message, 'error');
  }
};

elements.enableMfaBtn.addEventListener('click', startMfaSetup);

const disableMfaFlow = async () => {
  try {
    const container = document.createElement('div');
    container.innerHTML = `
      <h2>Desativar MFA</h2>
      <p>Confirme com um código do autenticador ou um código de backup válido.</p>
      <label for="disable-mfa-token">Código TOTP</label>
      <input id="disable-mfa-token" type="text" inputmode="numeric" placeholder="123456" />
      <label for="disable-mfa-backup">Ou código de backup</label>
      <input id="disable-mfa-backup" type="text" placeholder="XXXX-XXXX" />
      <button class="ghost" type="button" id="confirm-disable-mfa">Desativar MFA</button>
    `;
    openModal(container);
    container.querySelector('#confirm-disable-mfa').addEventListener('click', async () => {
      const token = container.querySelector('#disable-mfa-token').value.trim();
      const backupCode = container.querySelector('#disable-mfa-backup').value.trim();
      if (!token && !backupCode) {
        showToast('Informe um código para confirmar.', 'error');
        return;
      }
      try {
        await apiRequest('/auth/mfa/disable', { method: 'POST', body: { token, backupCode } });
        closeModal();
        await fetchProfile();
        showToast('MFA desativada com sucesso.');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  } catch (error) {
    showToast(error.message, 'error');
  }
};

elements.disableMfaBtn.addEventListener('click', disableMfaFlow);

elements.backupCodesBtn.addEventListener('click', async () => {
  try {
    const data = await apiRequest('/auth/mfa/backup-codes', { method: 'POST' });
    displayBackupCodes(data.backupCodes || []);
  } catch (error) {
    showToast(error.message, 'error');
  }
});

elements.refreshEventsBtn.addEventListener('click', loadEvents);

elements.tabs.forEach((tab) => {
  tab.addEventListener('click', () => switchTab(tab.dataset.target));
});

function switchTab(targetId) {
  elements.tabs.forEach((tab) => {
    const isActive = tab.dataset.target === targetId;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });
  elements.panels.forEach((panel) => {
    panel.classList.toggle('active', panel.id === targetId);
  });
}

const startBackgroundAurora = () => {
  const canvas = document.getElementById('background-canvas');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const orbs = Array.from({ length: 6 }).map(() => ({
    x: Math.random(),
    y: Math.random(),
    radius: 160 + Math.random() * 160,
    hue: 200 + Math.random() * 120,
    alpha: 0.18 + Math.random() * 0.1,
    velocityX: (Math.random() - 0.5) * 0.0008,
    velocityY: (Math.random() - 0.5) * 0.0008,
  }));

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  const render = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    orbs.forEach((orb) => {
      orb.x += orb.velocityX;
      orb.y += orb.velocityY;
      if (orb.x < -0.2 || orb.x > 1.2) orb.velocityX *= -1;
      if (orb.y < -0.2 || orb.y > 1.2) orb.velocityY *= -1;
      const gradient = ctx.createRadialGradient(
        orb.x * canvas.width,
        orb.y * canvas.height,
        0,
        orb.x * canvas.width,
        orb.y * canvas.height,
        orb.radius
      );
      gradient.addColorStop(0, `hsla(${orb.hue}, 95%, 60%, ${orb.alpha})`);
      gradient.addColorStop(1, 'rgba(10, 12, 24, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(orb.x * canvas.width, orb.y * canvas.height, orb.radius, 0, Math.PI * 2);
      ctx.fill();
    });
    requestAnimationFrame(render);
  };
  render();
};

const bootstrap = async () => {
  startBackgroundAurora();
  if (accessToken) {
    await fetchProfile();
    await loadEvents();
    elements.authSection.classList.add('hidden');
    elements.dashboardSection.classList.remove('hidden');
  } else {
    const refreshed = await attemptRefresh();
    if (refreshed) {
      await fetchProfile();
      await loadEvents();
    }
  }
};

bootstrap();
