'use strict';

/* ============================================================
   Скриптовый файл веб-приложения банка «Донской» (js/script.js)
   Фильтрация таблицы операций без перезагрузки страницы,
   проверка форм перед отправкой, работа с API серверной части.
   ============================================================ */

let currentUser = null;

const OP_TYPE_NAMES = {
  deposit: 'Пополнение',
  withdrawal: 'Списание',
  transfer: 'Перевод',
  transfer_client: 'Перевод другому клиенту',
  payment: 'Оплата услуг',
  interest: 'Начисление процентов',
};

const APPLICATION_TYPE_NAMES = {
  credit: 'Кредит',
  deposit: 'Вклад',
};

const APPLICATION_STATUSES = {
  new: ['Новая', 'badge--new'],
  approved: ['Одобрена', 'badge--approved'],
  rejected: ['Отклонена', 'badge--rejected'],
};

/* ---------- Общие вспомогательные функции ---------- */

async function apiGet(url) {
  const response = await fetch(url, { credentials: 'same-origin' });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Ошибка обращения к серверу');
  }
  return data;
}

async function apiPost(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Ошибка обращения к серверу');
  }
  return data;
}

async function apiPostForm(url, formData) {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Ошибка обращения к серверу');
  }
  return data;
}

function formatMoney(value) {
  return Number(value).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value) {
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString('ru-RU');
}

function formatDateTime(value) {
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function showMessage(element, text, isError) {
  element.textContent = text;
  element.classList.remove('hidden', 'message--error', 'message--success');
  element.classList.add(isError ? 'message--error' : 'message--success');
}

function hideMessage(element) {
  element.classList.add('hidden');
}

/* ---------- Проверка форм перед отправкой на сервер ---------- */

function validateEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function markInvalid(control, condition) {
  control.classList.toggle('is-invalid', condition);
  return !condition;
}

function validateLoginForm(form) {
  const email = form.querySelector('#login-email');
  const password = form.querySelector('#login-password');

  const okEmail = markInvalid(email, !validateEmail(email.value.trim()));
  const okPassword = markInvalid(password, password.value.length < 6);

  return okEmail && okPassword;
}

function validateRegisterForm(form) {
  const lastName = form.querySelector('#reg-lastname');
  const firstName = form.querySelector('#reg-firstname');
  const email = form.querySelector('#reg-email');
  const password = form.querySelector('#reg-password');
  const password2 = form.querySelector('#reg-password2');

  const okLastName = markInvalid(lastName, lastName.value.trim() === '');
  const okFirstName = markInvalid(firstName, firstName.value.trim() === '');
  const okEmail = markInvalid(email, !validateEmail(email.value.trim()));
  const okPassword = markInvalid(password, password.value.length < 6);
  const okPassword2 = markInvalid(password2, password2.value !== password.value);

  return okLastName && okFirstName && okEmail && okPassword && okPassword2;
}

function validateApplyForm(form) {
  const amount = form.querySelector('#apply-amount');
  const term = form.querySelector('#apply-term');
  const product = form.querySelector('#apply-product');

  const minAmount = Number(amount.min) > 0 ? Number(amount.min) : 1;
  const maxAmount = Number(amount.max) > 0 ? Number(amount.max) : Infinity;
  const minTerm = Number(term.min) > 0 ? Number(term.min) : 3;
  const maxTerm = Number(term.max) > 0 ? Number(term.max) : 84;

  const amountValue = Number(amount.value);
  const termValue = Number(term.value);

  const okAmount = markInvalid(amount, !(amountValue >= minAmount && amountValue <= maxAmount));
  const okTerm = markInvalid(term, !(termValue >= minTerm && termValue <= maxTerm));
  const okProduct = product ? markInvalid(product, product.value === '') : true;

  return okAmount && okTerm && okProduct;
}

/* ---------- Интерфейс навигации (разграничение прав доступа) ---------- */

function updateNav() {
  const authed = currentUser !== null;
  const isEmployee = authed && currentUser.role === 'employee';

  if (authed) {
    const cabName = document.getElementById('cab-user-name');

    if (cabName) {
      cabName.textContent = `${currentUser.last_name} ${currentUser.first_name}`.trim();
    }

    const cabAvatar = document.getElementById('cab-avatar-small');

    if (cabAvatar) {
      cabAvatar.textContent = avatarInitials(currentUser);
    }
  }

  document.querySelectorAll('.auth-required').forEach((link) => {
    link.classList.toggle('hidden', !authed);
  });

  document.querySelectorAll('.guest-required').forEach((link) => {
    link.classList.toggle('hidden', authed);
  });

  document.querySelectorAll('.employee-required').forEach((link) => {
    link.classList.toggle('hidden', !isEmployee);
  });
}

function initBurger() {
  const burger = document.getElementById('burger');
  const nav = document.getElementById('nav');

  if (burger && nav) {
    burger.addEventListener('click', () => {
      nav.classList.toggle('nav--open');
    });
  }
}

function initLogout() {
  const logoutLink = document.getElementById('logout-link');

  if (logoutLink) {
    logoutLink.addEventListener('click', async (event) => {
      event.preventDefault();
      try {
        await apiPostForm('api/auth.php', new URLSearchParams({ action: 'logout' }));
      } finally {
        window.location.href = 'index.html';
      }
    });
  }
}

async function loadCurrentUser() {
  try {
    const data = await apiGet('api/auth.php?action=status');
    currentUser = data.user;
  } catch (error) {
    currentUser = null;
  }
  updateNav();
}

/* ---------- Главная страница ---------- */

function initIndexPage() {
  initBurger();
  initLogout();
  loadCurrentUser();
}

/* ---------- Страница входа ---------- */

function initLoginPage() {
  initBurger();
  initLogout();
  loadCurrentUser().then(() => {
    if (currentUser) {
      window.location.href = 'cabinet.html';
    }
  });

  const form = document.getElementById('login-form');
  const message = document.getElementById('login-message');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage(message);

    if (!validateLoginForm(form)) {
      showMessage(message, 'Проверьте корректность заполнения полей формы.', true);
      return;
    }

    const formData = new FormData(form);
    formData.append('action', 'login');

    try {
      await apiPostForm('api/auth.php', formData);
      window.location.href = 'cabinet.html';
    } catch (error) {
      showMessage(message, error.message, true);
    }
  });
}

/* ---------- Страница регистрации ---------- */

function initRegisterPage() {
  initBurger();
  initLogout();
  loadCurrentUser();

  const form = document.getElementById('register-form');
  const message = document.getElementById('register-message');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage(message);

    if (!validateRegisterForm(form)) {
      showMessage(message, 'Проверьте корректность заполнения полей формы.', true);
      return;
    }

    const formData = new FormData(form);
    formData.append('action', 'register');

    try {
      await apiPostForm('api/auth.php', formData);
      showMessage(message, 'Регистрация выполнена успешно. Личный кабинет открыт.', false);
      setTimeout(() => {
        window.location.href = 'cabinet.html';
      }, 800);
    } catch (error) {
      showMessage(message, error.message, true);
    }
  });
}

/* ---------- Страница счетов ---------- */

function renderAccounts(accounts, isEmployee) {
  const tbody = document.querySelector('#accounts-table tbody');

  if (accounts.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="table__empty">Счета не найдены.</td></tr>';
    return;
  }

  tbody.innerHTML = accounts
    .map((account, index) => {
      const clientCell = isEmployee
        ? `<td>${escapeHtml(account.client_name)}</td>`
        : '';

      return `
        <tr>
          <td>${index + 1}</td>
          ${clientCell}
          <td>${escapeHtml(account.account_number)}</td>
          <td>${escapeHtml(account.currency)}</td>
          <td class="amount-positive">${formatMoney(account.balance)} ${escapeHtml(account.currency)}</td>
          <td>${formatDate(account.opened_at)}</td>
        </tr>`;
    })
    .join('');
}

function initAccountsPage() {
  initBurger();
  initLogout();

  loadCurrentUser().then(async () => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    const errorBox = document.getElementById('accounts-error');
    const isEmployee = currentUser.role === 'employee';

    if (isEmployee) {
      const clientHeader = document.createElement('th');
      clientHeader.textContent = 'Клиент';
      document.querySelector('#accounts-table thead tr').prepend(clientHeader);
    }

    try {
      const data = await apiGet('api/accounts.php');
      renderAccounts(data.accounts, isEmployee);
    } catch (error) {
      showMessage(errorBox, error.message, true);
    }

    initOpenAccount(isEmployee);
  });
}

function initOpenAccount(isEmployee) {
  const panel = document.getElementById('open-account-panel');

  if (!panel) {
    return;
  }

  if (isEmployee) {
    panel.classList.add('hidden');
    return;
  }

  const button = document.getElementById('open-account-btn');
  const message = document.getElementById('open-account-message');

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Открываем…';

    try {
      const data = await apiPost('api/accounts.php', { action: 'open' });
      showMessage(message, data.message || 'Счет открыт', false);
      const accounts = await apiGet('api/accounts.php');
      renderAccounts(accounts.accounts, false);
    } catch (error) {
      showMessage(message, error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = 'Открыть новый счет';
    }
  });
}

/* ---------- Страница операций: фильтрация без перезагрузки страницы ---------- */

let operationsCache = [];

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function operationTypeName(opType) {
  const type = String(opType || '');
  return OP_TYPE_NAMES[type] || (type !== '' ? escapeHtml(type) : 'Операция');
}

function getOperationDirection(operation) {
  const type = String(operation.op_type || '');
  const description = String(operation.description || '');
  const positiveTypes = ['deposit', 'interest'];
  const negativeTypes = ['withdrawal', 'payment'];

  if (positiveTypes.includes(type)) {
    return 'in';
  }

  if (negativeTypes.includes(type)) {
    return 'out';
  }

  if (description.startsWith('Зачисление') || description.startsWith('Перевод от')) {
    return 'in';
  }

  return 'neutral';
}

function renderOperations(operations) {
  const tbody = document.querySelector('#operations-table tbody');

  if (operations.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table__empty">Операции не найдены.</td></tr>';
    return;
  }

  tbody.innerHTML = operations
    .map((operation, index) => {
      const typeName = operationTypeName(operation.op_type);
      const direction = getOperationDirection(operation);
      const sign = direction === 'neutral' ? '' : (direction === 'in' ? '+' : '−');
      const amountClass = direction === 'neutral'
        ? 'amount-neutral'
        : (direction === 'in' ? 'amount-positive' : 'amount-negative');

      return `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(operation.account_number)}</td>
          <td>${typeName}</td>
          <td class="${amountClass}">${sign}${formatMoney(operation.amount)} ${escapeHtml(operation.currency)}</td>
          <td>${formatDateTime(operation.op_date)}</td>
          <td>${escapeHtml(operation.description)}</td>
        </tr>`;
    })
    .join('');
}

/* Фильтрация таблицы операций по типу и периоду без перезагрузки страницы */
function applyOperationsFilter() {
  const type = document.getElementById('filter-type').value;
  const dateFrom = document.getElementById('filter-from').value;
  const dateTo = document.getElementById('filter-to').value;

  const filtered = operationsCache.filter((operation) => {
    if (type !== 'all' && operation.op_type !== type) {
      return false;
    }

    const opDate = String(operation.op_date).slice(0, 10);

    if (dateFrom && opDate < dateFrom) {
      return false;
    }

    if (dateTo && opDate > dateTo) {
      return false;
    }

    return true;
  });

  renderOperations(filtered);
}

function accountOptionLabel(account) {
  const owner = account.client_name ? ` — ${account.client_name}` : '';
  return `${account.account_number}${owner} — ${formatMoney(account.balance)} ${account.currency}`;
}

function fillAccountSelect(select, accounts, excludeId) {
  select.innerHTML = '';
  accounts
    .filter((account) => account.id !== excludeId)
    .forEach((account) => {
      const option = document.createElement('option');
      option.value = account.id;
      option.textContent = accountOptionLabel(account);
      select.appendChild(option);
    });
}

function fillOperationAccounts(accounts) {
  fillAccountSelect(document.getElementById('op-deposit-account'), accounts);
  fillAccountSelect(document.getElementById('op-from'), accounts);
  fillAccountSelect(document.getElementById('op-to'), accounts);
  fillAccountSelect(document.getElementById('op-from-client'), accounts);
  fillAccountSelect(document.getElementById('op-from-payment'), accounts);
  fillAccountSelect(document.getElementById('interest-account'), accounts);
}

function switchOperationTab(tabName) {
  document.querySelectorAll('.op-tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.tab === tabName);
  });

  document.querySelectorAll('.op-form').forEach((form) => {
    form.classList.toggle('hidden', form.id !== `op-form-${tabName}`);
  });
}

async function loadOperationsList() {
  const errorBox = document.getElementById('operations-error');

  try {
    const data = await apiGet('api/operations.php');
    operationsCache = data.operations;
    applyOperationsFilter();
  } catch (error) {
    showMessage(errorBox, error.message, true);
  }
}

async function submitOperation(form) {
  const message = document.getElementById('op-message');
  const button = form.querySelector('button[type="submit"]');
  const action = form.dataset.action;
  const payload = { action };

  if (action === 'deposit') {
    payload.accountId = Number(document.getElementById('op-deposit-account').value);
    payload.amount = document.getElementById('op-amount-deposit').value;
  } else if (action === 'transfer_own') {
    payload.accountId = Number(document.getElementById('op-from').value);
    payload.targetAccountId = Number(document.getElementById('op-to').value);
    payload.amount = document.getElementById('op-amount-own').value;

    if (payload.accountId === payload.targetAccountId) {
      showMessage(message, 'Выберите разные счета для перевода', true);
      return;
    }
  } else if (action === 'transfer_client') {
    payload.accountId = Number(document.getElementById('op-from-client').value);
    payload.targetAccount = document.getElementById('op-target-account').value.trim();
    payload.amount = document.getElementById('op-amount-client').value;
  } else if (action === 'payment') {
    payload.accountId = Number(document.getElementById('op-from-payment').value);
    payload.service = document.getElementById('op-service').value;
    payload.amount = document.getElementById('op-amount-payment').value;
  } else {
    payload.accountId = Number(document.getElementById('interest-account').value);
    payload.rate = document.getElementById('interest-rate').value;
  }

  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Выполняется…';

  try {
    const data = await apiPost('api/transactions.php', payload);
    showMessage(message, data.message || 'Операция выполнена успешно', false);
    form.reset();
    await Promise.all([loadOperationsList(), loadOperationAccounts()]);
  } catch (error) {
    showMessage(message, error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function loadOperationAccounts() {
  const panel = document.getElementById('new-operations');

  try {
    const data = await apiGet('api/accounts.php');
    fillOperationAccounts(data.accounts || []);
    panel.classList.remove('hidden');
  } catch (error) {
    panel.classList.add('hidden');
  }
}

function initOperationsPage() {
  initBurger();
  initLogout();

  loadCurrentUser().then(async () => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    updateNav();
    loadOperationsList();
    loadOperationAccounts();

    document.querySelectorAll('.op-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchOperationTab(tab.dataset.tab));
    });

    document.querySelectorAll('.op-form').forEach((form) => {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        submitOperation(form);
      });
    });

    document.getElementById('filter-type').addEventListener('change', applyOperationsFilter);
    document.getElementById('filter-from').addEventListener('change', applyOperationsFilter);
    document.getElementById('filter-to').addEventListener('change', applyOperationsFilter);
    document.getElementById('filter-reset').addEventListener('click', () => {
      document.getElementById('operations-filter').reset();
      applyOperationsFilter();
    });
  });
}

/* ---------- Страница кредитов и депозитов: проверка формы заявки ---------- */

function collectProducts() {
  const products = { credit: [], deposit: [] };

  document.querySelectorAll('.product-card').forEach((card) => {
    const type = card.dataset.type;
    if (!products[type]) {
      return;
    }
    products[type].push({
      name: card.dataset.product,
      rate: card.dataset.rate,
      minAmount: Number(card.dataset.minAmount) || 10000,
      maxAmount: card.dataset.maxAmount ? Number(card.dataset.maxAmount) : 0,
      minTerm: Number(card.dataset.minTerm) || 3,
      maxTerm: Number(card.dataset.maxTerm) || 84,
    });
  });

  return products;
}

function syncApplyForm(typeSelect, productSelect, products) {
  const type = typeSelect.value;
  const previous = productSelect.value;

  productSelect.innerHTML = '';

  products[type].forEach((product) => {
    const option = document.createElement('option');
    option.value = product.name;
    option.textContent = product.name;
    productSelect.appendChild(option);
  });

  const stillExists = products[type].some((product) => product.name === previous);
  productSelect.value = stillExists ? previous : (productSelect.options[0] ? productSelect.options[0].value : '');

  updateApplyLimits(productSelect, products[type]);
}

function updateApplyLimits(productSelect, products) {
  const limitsHint = document.getElementById('apply-limits');
  const amountInput = document.getElementById('apply-amount');
  const termInput = document.getElementById('apply-term');

  if (!limitsHint || !amountInput || !termInput) {
    return;
  }

  const product = products.find((item) => item.name === productSelect.value);
  if (!product) {
    limitsHint.textContent = '';
    return;
  }

  amountInput.min = product.minAmount;
  amountInput.max = product.maxAmount > 0 ? product.maxAmount : '';
  termInput.min = product.minTerm;
  termInput.max = product.maxTerm;

  const amountText = product.maxAmount > 0
    ? `от ${formatMoney(product.minAmount)} до ${formatMoney(product.maxAmount)} ₽`
    : `от ${formatMoney(product.minAmount)} ₽`;

  limitsHint.textContent = `Условия выбранного продукта: сумма ${amountText}, срок от ${product.minTerm} до ${product.maxTerm} месяцев.`;
}

function initCreditsPage() {
  initBurger();
  initLogout();

  const form = document.getElementById('apply-form');
  const message = document.getElementById('apply-message');
  const applySection = document.getElementById('apply-section');
  const typeSelect = form.querySelector('#apply-type');
  const productSelect = form.querySelector('#apply-product');
  const submitButton = form.querySelector('button[type="submit"]');
  const products = collectProducts();

  loadCurrentUser().then(() => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    if (currentUser.role === 'employee' && applySection) {
      applySection.classList.add('hidden');
    }

    initApplicationsPanel();
  });

  syncApplyForm(typeSelect, productSelect, products);

  typeSelect.addEventListener('change', () => {
    syncApplyForm(typeSelect, productSelect, products);
  });

  productSelect.addEventListener('change', () => {
    updateApplyLimits(productSelect, products[typeSelect.value]);
  });

  const selectProductFromCard = (card) => {
    if (applySection && applySection.classList.contains('hidden')) {
      return;
    }

    typeSelect.value = card.dataset.type;
    syncApplyForm(typeSelect, productSelect, products);
    productSelect.value = card.dataset.product;
    updateApplyLimits(productSelect, products[card.dataset.type]);

    document.querySelectorAll('.product-card--selected').forEach((selected) => {
      selected.classList.remove('product-card--selected');
    });
    card.classList.add('product-card--selected');

    form.scrollIntoView({ behavior: 'smooth' });
  };

  document.querySelectorAll('.product-card').forEach((card) => {
    card.addEventListener('click', () => selectProductFromCard(card));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectProductFromCard(card);
      }
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage(message);

    if (!validateApplyForm(form)) {
      showMessage(message, 'Проверьте корректность суммы и срока заявки.', true);
      return;
    }

    const payload = {
      applyType: typeSelect.value,
      applyProduct: productSelect.value,
      applyAmount: form.querySelector('#apply-amount').value,
      applyTerm: form.querySelector('#apply-term').value,
    };

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.dataset.label = submitButton.textContent;
      submitButton.textContent = 'Отправка…';
    }

    try {
      const data = await apiPost('api/apply.php', payload);
      showMessage(message, data.message, false);
      form.reset();
      syncApplyForm(typeSelect, productSelect, products);

      document.querySelectorAll('.product-card--selected').forEach((selected) => {
        selected.classList.remove('product-card--selected');
      });
    } catch (error) {
      showMessage(message, error.message, true);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = submitButton.dataset.label || 'Отправить заявку';
      }
    }
  });
}

/* ---------- Панель заявок клиентов (сотрудник банка) ---------- */

function renderApplications(applications, canManage) {
  const tbody = document.querySelector('#applications-table tbody');

  const clientColumn = document.querySelector('#applications-table .col-client');
  if (clientColumn) {
    clientColumn.classList.toggle('hidden', !canManage);
  }

  if (applications.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="table__empty">Заявок по выбранному фильтру нет.</td></tr>';
    return;
  }

  tbody.innerHTML = applications.map((item) => {
    const statusInfo = APPLICATION_STATUSES[item.status] || ['—', ''];
    const clientCell = canManage ? `<td>${escapeHtml(item.client_name)}</td>` : '';
    const actions = canManage && item.status === 'new'
      ? `<button type="button" class="btn btn--small btn--success" data-action="approved" data-type="${escapeHtml(item.type)}" data-id="${Number(item.id)}">Принять</button>` +
        `<button type="button" class="btn btn--small btn--danger" data-action="rejected" data-type="${escapeHtml(item.type)}" data-id="${Number(item.id)}">Отклонить</button>`
      : '<span class="table__muted">—</span>';

    return `
      <tr>
        ${clientCell}
        <td>${APPLICATION_TYPE_NAMES[item.type] || escapeHtml(item.type)}</td>
        <td>${escapeHtml(item.product_name)}</td>
        <td>${formatMoney(item.amount)}</td>
        <td>${Number(item.term_months)}</td>
        <td>${formatMoney(item.rate)}%</td>
        <td>${formatDate(item.created_at)}</td>
        <td><span class="badge ${statusInfo[1]}">${statusInfo[0]}</span></td>
        <td class="table__actions">${actions}</td>
      </tr>`;
  }).join('');
}

async function loadApplications(canManage) {
  const statusSelect = document.getElementById('applications-status');
  const status = statusSelect ? statusSelect.value : '';
  const params = status !== '' ? `?status=${encodeURIComponent(status)}` : '';
  const data = await apiGet(`api/applications.php${params}`);
  renderApplications(data.applications, canManage);
}

function initApplicationsPanel() {
  const section = document.getElementById('applications-section');

  if (!section) {
    return;
  }

  const canManage = currentUser !== null && currentUser.role === 'employee';

  const title = section.querySelector('.section-title');
  if (title) {
    title.textContent = canManage ? 'Заявки клиентов' : 'Мои заявки на кредиты и вклады';
  }

  section.classList.remove('hidden');

  const message = document.getElementById('applications-message');
  const statusSelect = document.getElementById('applications-status');
  const tbody = document.querySelector('#applications-table tbody');

  const reload = async () => {
    try {
      await loadApplications(canManage);
    } catch (error) {
      showMessage(message, error.message, true);
    }
  };

  if (statusSelect) {
    statusSelect.addEventListener('change', reload);
  }

  tbody.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');

    if (!button || !canManage) {
      return;
    }

    button.disabled = true;

    try {
      const data = await apiPost('api/applications.php', {
        type: button.dataset.type,
        id: Number(button.dataset.id),
        status: button.dataset.action,
      });
      showMessage(message, data.message, false);
      await reload();
    } catch (error) {
      showMessage(message, error.message, true);
      button.disabled = false;
    }
  });

  reload();
}

/* ---------- Страница финансовой отчётности ---------- */

function toLocalISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function getPeriodRange(period) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);

  switch (period) {
    case 'prev-month':
      from.setMonth(from.getMonth() - 1);
      return { from: new Date(from.getFullYear(), from.getMonth(), 1), to: new Date(from.getFullYear(), from.getMonth() + 1, 0) };
    case 'quarter':
      from.setMonth(from.getMonth() - 2);
      return { from, to: now };
    case 'year':
      return { from: new Date(now.getFullYear(), 0, 1), to: now };
    case 'all':
      return { from: new Date(2000, 0, 1), to: now };
    default:
      return { from, to: now };
  }
}

function initReportPage() {
  initBurger();
  initLogout();

  const form = document.getElementById('report-filter');
  const errorBox = document.getElementById('report-error');
  const dateFromInput = document.getElementById('report-from');
  const dateToInput = document.getElementById('report-to');
  const submitButton = form ? form.querySelector('button[type="submit"]') : null;

  const generateReport = async () => {
    hideMessage(errorBox);

    const dateFrom = dateFromInput ? dateFromInput.value : '';
    const dateTo = dateToInput ? dateToInput.value : '';

    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      showMessage(errorBox, 'Укажите корректный период отчёта.', true);
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.dataset.label = submitButton.textContent;
      submitButton.textContent = 'Формирование…';
    }

    const params = new URLSearchParams({ dateFrom, dateTo });

    try {
      const data = await apiGet(`api/report.php?${params.toString()}`);
      renderReport(data);
    } catch (error) {
      showMessage(errorBox, error.message, true);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = submitButton.dataset.label || 'Сформировать отчёт';
      }
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    generateReport();
  });

  const clearActiveChip = () => {
    document.querySelectorAll('.period-chip.is-active').forEach((chip) => {
      chip.classList.remove('is-active');
    });
  };

  [dateFromInput, dateToInput].forEach((input) => {
    if (input) {
      input.addEventListener('change', clearActiveChip);
    }
  });

  document.querySelectorAll('.period-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const range = getPeriodRange(chip.dataset.period);

      if (!range) {
        return;
      }

      if (dateFromInput) {
        dateFromInput.value = toLocalISODate(range.from);
      }
      if (dateToInput) {
        dateToInput.value = toLocalISODate(range.to);
      }

      clearActiveChip();
      chip.classList.add('is-active');
      generateReport();
    });
  });

  loadCurrentUser().then(() => {
    if (!currentUser || currentUser.role !== 'employee') {
      window.location.href = 'index.html';
      return;
    }

    const range = getPeriodRange('month');

    if (dateFromInput) {
      dateFromInput.value = toLocalISODate(range.from);
    }
    if (dateToInput) {
      dateToInput.value = toLocalISODate(range.to);
    }

    generateReport();
  });
}

function setReportCard(id, value, hint) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }

  if (hint !== undefined) {
    const hintElement = document.getElementById(`${id}-hint`);
    if (hintElement) {
      hintElement.textContent = hint;
    }
  }
}

function renderReport(data) {
  const tbody = document.querySelector('#report-table tbody');
  const totals = data.totals;

  setReportCard('stat-in', `${formatMoney(totals.totalIn)} ₽`);
  setReportCard('stat-out', `${formatMoney(totals.totalOut)} ₽`);
  setReportCard('stat-count', String(totals.operationsCount));
  setReportCard('stat-credits', String(totals.creditsCount), `на сумму ${formatMoney(totals.creditsAmount)} ₽`);
  setReportCard('stat-deposits', String(totals.depositsCount), `на сумму ${formatMoney(totals.depositsAmount)} ₽`);

  const balanceElement = document.getElementById('stat-balance');
  if (balanceElement) {
    balanceElement.textContent = `${formatMoney(totals.balance)} ₽`;
    balanceElement.classList.toggle('stat-card__value--positive', totals.balance >= 0);
    balanceElement.classList.toggle('stat-card__value--negative', totals.balance < 0);
  }

  const rows = [];

  if (totals.operationsCount === 0 && totals.creditsCount === 0 && totals.depositsCount === 0) {
    tbody.innerHTML = '<tr><td colspan="3" class="table__empty">За выбранный период операций и заявок нет. Попробуйте другой период, например «Всё время».</td></tr>';
    return;
  }

  data.operations.forEach((item) => {
    rows.push(`
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${item.count}</td>
        <td>${formatMoney(item.amount)}</td>
      </tr>`);
  });

  rows.push(`
    <tr>
      <td><strong>Итого за период</strong></td>
      <td><strong>${totals.operationsCount}</strong></td>
      <td><strong>${formatMoney(totals.balance)}</strong></td>
    </tr>`);

  tbody.innerHTML = rows.join('');
}

/* ---------- Личный кабинет (дашборд для клиента и сотрудника) ---------- */

function avatarInitials(user) {
  const first = String(user.first_name || '').trim();
  const last = String(user.last_name || '').trim();
  return ((first[0] || '') + (last[0] || '')).toUpperCase() || '?';
}

function setTile(index, value, label) {
  document.getElementById(`cab-tile-${index}`).textContent = value;
  document.getElementById(`cab-tile-${index}-label`).textContent = label;
}

function setCabTable(headers, rowsHtml) {
  document.getElementById('cab-table-head').innerHTML =
    `<tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr>`;
  document.querySelector('#cab-table tbody').innerHTML = rowsHtml;
}

function renderCabinetProfile(user) {
  const initials = avatarInitials(user);
  const fullName = `${user.last_name} ${user.first_name}`.trim();
  const isEmployee = user.role === 'employee';

  document.getElementById('cab-avatar').textContent = initials;
  document.getElementById('cab-avatar-small').textContent = initials;
  document.getElementById('cab-user-name').textContent = fullName;
  document.getElementById('cab-profile-name').textContent = fullName;
  document.getElementById('cab-profile-role').textContent = isEmployee
    ? 'Сотрудник банка'
    : 'Клиент банка';
  document.getElementById('cab-email').textContent = user.email || '—';
  document.getElementById('cab-id').textContent = String(user.id).padStart(3, '0');
  document.getElementById('cab-registered').textContent = user.registered_at
    ? formatDate(user.registered_at)
    : '—';
}

function renderClientCabinet(accounts, operations, applications) {
  const rubBalance = accounts
    .filter((account) => account.currency === 'RUB')
    .reduce((sum, account) => sum + Number(account.balance), 0);
  const newApplications = applications.filter((item) => item.status === 'new').length;

  document.getElementById('cab-accounts').textContent = String(accounts.length);
  setTile(1, `${formatMoney(rubBalance)} ₽`, 'Всего на рублевых счетах');
  setTile(2, String(accounts.length), 'Открыто счетов');
  setTile(3, String(operations.length), 'Операций в истории');
  setTile(4, String(newApplications), 'Новых заявок');

  const recent = operations.slice(0, 5);

  if (recent.length === 0) {
    setCabTable(
      ['Дата', 'Тип', 'Сумма', 'Описание'],
      '<tr><td colspan="4" class="table__empty">Операций пока нет. Пополни счёт, чтобы начать работу.</td></tr>',
    );
    return;
  }

  setCabTable(
    ['Дата', 'Тип', 'Сумма', 'Описание'],
    recent
      .map((operation) => {
        const direction = getOperationDirection(operation);
        const sign = direction === 'neutral' ? '' : (direction === 'in' ? '+' : '−');
        const amountClass = direction === 'neutral'
          ? 'amount-neutral'
          : (direction === 'in' ? 'amount-positive' : 'amount-negative');

        return `
          <tr>
            <td>${formatDateTime(operation.op_date)}</td>
            <td>${operationTypeName(operation.op_type)}</td>
            <td class="${amountClass}">${sign}${formatMoney(operation.amount)} ${escapeHtml(operation.currency)}</td>
            <td>${escapeHtml(operation.description)}</td>
          </tr>`;
      })
      .join(''),
  );
}

function renderEmployeeCabinet(accounts, applications) {
  const clients = new Set(accounts.map((account) => account.client_name).filter(Boolean));
  const newApplications = applications.filter((item) => item.status === 'new').length;

  document.getElementById('cab-accounts').textContent = String(accounts.length);
  setTile(1, String(clients.size), 'Клиентов банка');
  setTile(2, String(accounts.length), 'Счетов открыто');
  setTile(3, String(newApplications), 'Новых заявок');
  setTile(4, String(applications.length), 'Заявок всего');

  const recent = applications.slice(0, 5);

  document.getElementById('cab-recent-title').textContent = 'Последние заявки клиентов';

  if (recent.length === 0) {
    setCabTable(
      ['Клиент', 'Тип', 'Сумма', 'Статус'],
      '<tr><td colspan="4" class="table__empty">Заявок пока нет.</td></tr>',
    );
    return;
  }

  setCabTable(
    ['Клиент', 'Тип', 'Сумма', 'Статус'],
    recent
      .map((item) => {
        const status = APPLICATION_STATUSES[item.status] || [item.status, ''];
        const badgeClass = status[1] || '';

        return `
          <tr>
            <td>${escapeHtml(item.client_name)}</td>
            <td>${APPLICATION_TYPE_NAMES[item.type] || escapeHtml(item.type)}</td>
            <td>${formatMoney(item.amount)} ₽</td>
            <td><span class="badge ${badgeClass}">${status[0]}</span></td>
          </tr>`;
      })
      .join(''),
  );
}

function initCabinetPage() {
  initLogout();

  loadCurrentUser().then(async () => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    updateNav();
    renderCabinetProfile(currentUser);

    const errorBox = document.getElementById('cab-error');
    const isEmployee = currentUser.role === 'employee';

    document.getElementById('cab-promo-text').textContent = isEmployee
      ? 'Обрабатывайте заявки клиентов, следите за счетами и формируйте сводный финансовый отчёт за любой период.'
      : 'Пополняйте счёт, переводите деньги между своими счетами и другим клиентам, оплачивайте услуги — всё в разделе «Операции».';
    document.getElementById('cab-promo-btn').textContent = isEmployee
      ? 'Сформировать отчёт'
      : 'Пополнить счёт';
    document.getElementById('cab-promo-btn').href = isEmployee
      ? 'report.html'
      : 'operations.html';

    try {
      const [accountsData, operationsData, applicationsData] = await Promise.all([
        apiGet('api/accounts.php'),
        apiGet('api/operations.php'),
        apiGet('api/applications.php'),
      ]);

      const accounts = accountsData.accounts || [];
      const applications = applicationsData.applications || [];
      const operations = isEmployee ? [] : (operationsData.operations || []);

      if (isEmployee) {
        renderEmployeeCabinet(accounts, applications);
      } else {
        renderClientCabinet(accounts, operations, applications);
      }
    } catch (error) {
      showMessage(errorBox, error.message, true);
    }
  });
}
