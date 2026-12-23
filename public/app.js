const state = {
  token: localStorage.getItem('bank_jwt') || '',
  user: null,
  accounts: [],
  activeAccountId: null,
  txMode: 'deposit',
  sseAbort: null,
};

const el = (id) => document.getElementById(id);

function formatMoney(val) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(val || 0));
}

function logTelemetry(label, detail, type = 'api') {
  const container = el('telemetryLog');
  const item = document.createElement('div');
  item.className = `log-entry ${type === 'err' ? 'err' : type === 'sse' ? 'sse' : ''}`;
  const time = new Date().toLocaleTimeString();
  item.textContent = `[${time}] ${label} — ${detail}`;
  container.prepend(item);
}

function showMessage(targetId, text, isError = false) {
  const box = el(targetId);
  box.textContent = text;
  box.className = `alert ${isError ? 'alert-err' : 'alert-ok'}`;
}

async function apiFetch(path, options = {}) {
  const start = performance.now();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const elapsed = Math.round(performance.now() - start);
  const body = await res.json().catch(() => ({}));

  const method = options.method || 'GET';
  logTelemetry(`${method} ${path}`, `${res.status} (${elapsed}ms)`, res.ok ? 'api' : 'err');

  if (!res.ok) {
    const details = Array.isArray(body.details)
      ? body.details.map((d) => d.message).join(', ')
      : '';
    throw new Error(details ? `${body.message}: ${details}` : body.message || 'Request failed');
  }

  return body;
}

function setSignedInUI(signedIn) {
  el('authSection').classList.toggle('hidden', signedIn);
  el('dashboardSection').classList.toggle('hidden', !signedIn);
  el('logoutBtn').classList.toggle('hidden', !signedIn);

  if (!signedIn) {
    el('userBadge').textContent = 'Not signed in';
    disconnectSSE();
  }
}

function disconnectSSE() {
  if (state.sseAbort) {
    state.sseAbort.abort();
    state.sseAbort = null;
  }
  el('sseStatus').textContent = 'SSE: Disconnected';
  el('sseStatus').className = 'pill pill-muted';
}

async function connectSSE(accountId) {
  disconnectSSE();
  if (!accountId || !state.token) return;

  const controller = new AbortController();
  state.sseAbort = controller;

  try {
    const res = await fetch(`/api/accounts/${accountId}/events`, {
      headers: { Authorization: `Bearer ${state.token}` },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return;

    el('sseStatus').textContent = `SSE: Live (#${accountId})`;
    el('sseStatus').className = 'pill pill-live';

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const dataLine = chunk.split('\n').find((line) => line.startsWith('data: '));
        if (!dataLine) continue;
        const payload = JSON.parse(dataLine.slice(6));
        if (payload.event) {
          logTelemetry(`SSE ${payload.event}`, `Balance: ${formatMoney(payload.balance ?? payload.account?.balance)}`, 'sse');
          await loadAccounts();
          await loadTransactions(accountId);
        }
      }
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      el('sseStatus').textContent = 'SSE: Reconnecting...';
    }
  }
}

async function loadAccounts() {
  const res = await apiFetch('/api/accounts');
  state.accounts = res.data;

  if (!state.activeAccountId && state.accounts.length > 0) {
    state.activeAccountId = state.accounts[0].id;
  } else if (state.activeAccountId && !state.accounts.some((a) => a.id === state.activeAccountId)) {
    state.activeAccountId = state.accounts[0]?.id || null;
  }

  renderAccounts();
  renderActiveAccount();
}

function renderAccounts() {
  const list = el('accountsList');
  if (state.accounts.length === 0) {
    list.innerHTML = '<p class="muted small">No accounts yet. Open one below.</p>';
    return;
  }

  list.innerHTML = '';
  for (const acc of state.accounts) {
    const div = document.createElement('div');
    div.className = `account-item ${acc.id === state.activeAccountId ? 'selected' : ''}`;
    div.innerHTML = `
      <div>
        <strong>${acc.accountType}</strong> · <span class="mono small">${acc.accountNumber}</span>
        <div class="muted small">Status: ${acc.status}</div>
      </div>
      <strong>${formatMoney(acc.balance)}</strong>
    `;
    div.addEventListener('click', () => {
      state.activeAccountId = acc.id;
      renderAccounts();
      renderActiveAccount();
      loadTransactions(acc.id);
      connectSSE(acc.id);
    });
    list.appendChild(div);
  }
}

function renderActiveAccount() {
  const acc = state.accounts.find((a) => a.id === state.activeAccountId);
  const hasAcc = Boolean(acc);

  el('accountStatusSelect').disabled = !hasAcc;
  el('updateStatusBtn').disabled = !hasAcc;
  el('txSubmitBtn').disabled = !hasAcc;

  if (!acc) {
    el('activeAccountTitle').textContent = 'Select an account';
    el('activeBalance').textContent = '$0.00';
    el('activeAccountNumber').textContent = '—';
    return;
  }

  el('activeAccountTitle').textContent = `${acc.accountType} Account (#${acc.id})`;
  el('activeBalance').textContent = formatMoney(acc.balance);
  el('activeAccountNumber').textContent = acc.accountNumber;
  el('accountStatusSelect').value = acc.status;
}

async function loadTransactions(accountId) {
  if (!accountId) return;
  const res = await apiFetch(`/api/accounts/${accountId}/transactions?limit=25`);
  const tbody = el('txTableBody');
  if (res.data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">No transactions yet.</td></tr>';
    return;
  }

  tbody.innerHTML = res.data
    .map(
      (tx) => `
      <tr>
        <td><strong>${tx.type}</strong></td>
        <td>${formatMoney(tx.amount)}</td>
        <td>${formatMoney(tx.balanceAfter)}</td>
        <td>${tx.description || '—'}</td>
        <td class="muted small">${new Date(tx.createdAt).toLocaleString()}</td>
      </tr>`
    )
    .join('');
}

async function bootstrapSession() {
  if (!state.token) {
    setSignedInUI(false);
    return;
  }

  try {
    const me = await apiFetch('/api/auth/me');
    state.user = me.data;
    el('userBadge').textContent = `${me.data.name} (${me.data.email})`;
    setSignedInUI(true);
  } catch {
    localStorage.removeItem('bank_jwt');
    state.token = '';
    setSignedInUI(false);
    return;
  }

  try {
    await loadAccounts();
    if (state.activeAccountId) {
      await loadTransactions(state.activeAccountId);
      connectSSE(state.activeAccountId);
    }
  } catch (err) {
    showMessage('txMessage', `Failed to load dashboard data: ${err.message}`, true);
  }
}

// Event Listeners
document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const isLogin = btn.dataset.authTab === 'login';
    el('loginForm').classList.toggle('hidden', !isLogin);
    el('registerForm').classList.toggle('hidden', isLogin);
    el('authMessage').classList.add('hidden');
  });
});

document.querySelectorAll('[data-tx-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tx-tab]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.txMode = btn.dataset.txTab;
    el('transferTargetGroup').classList.toggle('hidden', state.txMode !== 'transfer');
    const labels = { deposit: 'Submit Deposit', withdraw: 'Submit Withdrawal', transfer: 'Send Transfer' };
    el('txSubmitBtn').textContent = labels[state.txMode];
  });
});

el('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: el('loginEmail').value, password: el('loginPassword').value }),
    });
    state.token = res.data.token;
    localStorage.setItem('bank_jwt', state.token);
    await bootstrapSession();
  } catch (err) {
    showMessage('authMessage', err.message, true);
  }
});

el('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: el('regName').value,
        email: el('regEmail').value,
        password: el('regPassword').value,
      }),
    });
    state.token = res.data.token;
    localStorage.setItem('bank_jwt', state.token);
    await bootstrapSession();
  } catch (err) {
    showMessage('authMessage', err.message, true);
  }
});

el('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('bank_jwt');
  state.token = '';
  state.accounts = [];
  state.activeAccountId = null;
  setSignedInUI(false);
});

el('createAccountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const created = await apiFetch('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({
        accountType: el('newAccountType').value,
        initialDeposit: Number(el('newInitialDeposit').value || 0),
      }),
    });
    state.activeAccountId = created.data.id;
    await loadAccounts();
    await loadTransactions(state.activeAccountId);
    connectSSE(state.activeAccountId);
  } catch (err) {
    showMessage('txMessage', err.message, true);
  }
});

el('updateStatusBtn').addEventListener('click', async () => {
  if (!state.activeAccountId) return;
  try {
    await apiFetch(`/api/accounts/${state.activeAccountId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: el('accountStatusSelect').value }),
    });
    showMessage('txMessage', 'Account status updated.');
    await loadAccounts();
  } catch (err) {
    showMessage('txMessage', err.message, true);
  }
});

el('txForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.activeAccountId) return;

  const payload = {
    amount: Number(el('txAmount').value),
    description: el('txDescription').value || undefined,
  };
  if (state.txMode === 'transfer') {
    payload.toAccountNumber = el('toAccountNumber').value;
  }

  try {
    await apiFetch(`/api/accounts/${state.activeAccountId}/${state.txMode}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    el('txAmount').value = '';
    el('txDescription').value = '';
    showMessage('txMessage', `${state.txMode.toUpperCase()} completed successfully.`);
    await loadAccounts();
    await loadTransactions(state.activeAccountId);
  } catch (err) {
    showMessage('txMessage', err.message, true);
  }
});

el('refreshAccountsBtn').addEventListener('click', loadAccounts);
el('refreshTxBtn').addEventListener('click', () => loadTransactions(state.activeAccountId));
el('clearLogBtn').addEventListener('click', () => { el('telemetryLog').innerHTML = ''; });

bootstrapSession();
