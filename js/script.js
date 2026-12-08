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

  const okAmount = markInvalid(amount, !(Number(amount.value) > 0));
  const okTerm = markInvalid(term, !(Number(term.value) >= 3 && Number(term.value) <= 84));

  return okAmount && okTerm;
}

/* ---------- Интерфейс навигации (разграничение прав доступа) ---------- */

function updateNav() {
  const authed = currentUser !== null;
  const isEmployee = authed && currentUser.role === 'employee';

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
      window.location.href = 'accounts.html';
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
      window.location.href = 'accounts.html';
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
        window.location.href = 'accounts.html';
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

function renderOperations(operations) {
  const tbody = document.querySelector('#operations-table tbody');

  if (operations.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table__empty">Операции не найдены.</td></tr>';
    return;
  }

  tbody.innerHTML = operations
    .map((operation, index) => {
      const isPositive = operation.op_type === 'deposit';
      const sign = isPositive ? '+' : '−';
      const amountClass = isPositive ? 'amount-positive' : 'amount-negative';

      return `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(operation.account_number)}</td>
          <td>${OP_TYPE_NAMES[operation.op_type] || escapeHtml(operation.op_type)}</td>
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

function initOperationsPage() {
  initBurger();
  initLogout();

  loadCurrentUser().then(async () => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    const errorBox = document.getElementById('operations-error');

    try {
      const data = await apiGet('api/operations.php');
      operationsCache = data.operations;
      applyOperationsFilter();
    } catch (error) {
      showMessage(errorBox, error.message, true);
    }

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

function initCreditsPage() {
  initBurger();
  initLogout();

  loadCurrentUser().then(() => {
    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    if (currentUser.role === 'employee') {
      const applySection = document.getElementById('apply-form');
      if (applySection) {
        applySection.classList.add('hidden');
      }
    }
  });

  document.querySelectorAll('.product-card').forEach((card) => {
    card.addEventListener('click', () => {
      const form = document.getElementById('apply-form');
      form.querySelector('#apply-type').value = card.dataset.type;
      form.querySelector('#apply-product').value = card.dataset.product;
      form.scrollIntoView({ behavior: 'smooth' });
    });
  });

  const form = document.getElementById('apply-form');
  const message = document.getElementById('apply-message');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage(message);

    if (!validateApplyForm(form)) {
      showMessage(message, 'Проверьте корректность суммы и срока заявки.', true);
      return;
    }

    const payload = {
      applyType: form.querySelector('#apply-type').value,
      applyProduct: form.querySelector('#apply-product').value,
      applyAmount: form.querySelector('#apply-amount').value,
      applyTerm: form.querySelector('#apply-term').value,
    };

    try {
      const data = await apiPost('api/apply.php', payload);
      showMessage(message, data.message, false);
      form.reset();
    } catch (error) {
      showMessage(message, error.message, true);
    }
  });
}

/* ---------- Страница финансовой отчётности ---------- */

function initReportPage() {
  initBurger();
  initLogout();

  loadCurrentUser().then(() => {
    if (!currentUser || currentUser.role !== 'employee') {
      window.location.href = 'index.html';
      return;
    }

    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    document.getElementById('report-from').value = firstDay.toISOString().slice(0, 10);
    document.getElementById('report-to').value = now.toISOString().slice(0, 10);
  });

  const form = document.getElementById('report-filter');
  const errorBox = document.getElementById('report-error');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage(errorBox);

    const dateFrom = document.getElementById('report-from').value;
    const dateTo = document.getElementById('report-to').value;

    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      showMessage(errorBox, 'Укажите корректный период отчёта.', true);
      return;
    }

    const params = new URLSearchParams({ dateFrom, dateTo });

    try {
      const data = await apiGet(`api/report.php?${params.toString()}`);
      renderReport(data);
    } catch (error) {
      showMessage(errorBox, error.message, true);
    }
  });
}

function renderReport(data) {
  const tbody = document.querySelector('#report-table tbody');
  const totals = data.totals;

  const rows = [];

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
      <td><strong>Поступления и списания за период</strong></td>
      <td><strong>${totals.operationsCount}</strong></td>
      <td><strong>${formatMoney(totals.balance)}</strong></td>
    </tr>
    <tr>
      <td>Поступления (приход)</td>
      <td>—</td>
      <td class="amount-positive">${formatMoney(totals.totalIn)}</td>
    </tr>
    <tr>
      <td>Списания и переводы (расход)</td>
      <td>—</td>
      <td class="amount-negative">${formatMoney(totals.totalOut)}</td>
    </tr>
    <tr>
      <td>Заявки на кредиты</td>
      <td>${totals.creditsCount}</td>
      <td>${formatMoney(totals.creditsAmount)}</td>
    </tr>
    <tr>
      <td>Заявки на депозиты</td>
      <td>${totals.depositsCount}</td>
      <td>${formatMoney(totals.depositsAmount)}</td>
    </tr>`);

  tbody.innerHTML = rows.join('');
}
