const orderTypes = {
  compatibility: 'Совместимость пары',
  money: 'Деньги и работа',
  year: 'Мой 2027',
  bundle: 'Все три журнала',
};
const paymentLinks = {
  compatibility: 'https://payform.ru/5udcDZN/',
  money: 'https://payform.ru/kodcEa0/',
  year: 'https://payform.ru/ordcEcb/',
  bundle: 'https://payform.ru/r0dcEdl/',
};
const orderStates = {
  pending: ['Ожидаем оплату', 'После подтверждения оплаты здесь появится статус подготовки журнала.'],
  preparing: ['Готовим твой журнал', 'Оплата подтверждена. Разбор создаётся по данным заказа. Открыть журнал можно будет на этой же странице.'],
  ready: ['Твой журнал готов', 'Открой разбор на сайте или сохрани его в PDF.'],
  help: ['Нужна помощь с заказом', 'Если деньги списались, проверь статус и подготовь номер заказа для отдела заботы. Повторять платёж до проверки не нужно.'],
};

const params = new URLSearchParams(location.search);
const serverId = params.get('order');
const paidCheckout = params.get('checkout') === 'paid';
let access = new URLSearchParams(location.hash.slice(1)).get('access');
if (paidCheckout && !access && serverId) {
  try { access = sessionStorage.getItem(`mari-order-access:${serverId}`); } catch { /* Use the original private link. */ }
}
const demoId = params.get('demo');
let savedOrder;
if (demoId && /^[a-f0-9-]{36}$/i.test(demoId)) {
  try {
    savedOrder = JSON.parse(sessionStorage.getItem(`mari-demo:${demoId}`));
  } catch {
    savedOrder = null;
  }
}
const requestedType = savedOrder?.type ?? params.get('type');
const type = Object.hasOwn(orderTypes, requestedType) ? requestedType : 'money';
const missingOrder = demoId !== null && !savedOrder;
const state = missingOrder ? 'help' : Object.hasOwn(orderStates, params.get('state')) ? params.get('state') : 'pending';
const put = (id, value) => { document.getElementById(id).textContent = value; };
const selector = document.querySelector('#order-state');
const share = document.querySelector('#order-url');
const ready = document.querySelector('#order-editions');
const openEdition = document.querySelector('#order-open');
const pay = document.querySelector('#order-pay');
const shareSection = document.querySelector('.order-link');
share.value = location.href;
let refreshTimer;

document.querySelector('#copy-order-url').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(share.value);
    put('copy-status', 'Ссылка скопирована.');
  } catch {
    share.focus();
    share.select();
    put('copy-status', 'Ссылка выделена. Её можно скопировать вручную.');
  }
});
document.querySelector('#order-print').addEventListener('click', () => window.print());
pay.addEventListener('click', async () => {
  pay.disabled = true;
  try {
    sessionStorage.setItem(`mari-order-access:${serverId}`, access);
  } catch {
    put('order-status-note', 'Браузер заблокировал сохранение доступа. Скопируй личную ссылку, чтобы вернуться к заказу после оплаты.');
  }
  try {
    const response = await fetch(`/api/orders/${serverId}/payment`, {
      method: 'POST', headers: { Authorization: `Bearer ${access}` },
    });
    if (!response.ok) throw new Error();
    location.assign((await response.json()).url);
  } catch {
    put('order-status-note', 'Платёжная страница не открылась. Попробуй ещё раз или напиши в отдел заботы.');
    pay.disabled = false;
  }
});
openEdition.addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('#order-editions-title').focus({ preventScroll: true });
  ready.scrollIntoView();
});

function showOrder({ type, amount, status, id, editions }) {
  const [title, note] = orderStates[status];
  document.title = `${title} · Мари AI`;
  put('order-status-title', title);
  put('order-status-note', note);
  put('order-item', orderTypes[type]);
  put('order-price', rubles.format(amount));
  selector.value = status;
  selector.dataset.confirmed = status;
  if (id) {
    put('order-number', id.slice(0, 8).toUpperCase());
    document.querySelector('#order-number-row').hidden = false;
  }
  const articles = editions ? renderOrderEditions(editions) : [];
  document.querySelector('#order-editions-content').replaceChildren(...articles);
  put('order-editions-title', type === 'bundle' ? 'Журналы комплекта' : orderTypes[type]);
  openEdition.hidden = ready.hidden = !articles.length;
  pay.hidden = !paidCheckout || status !== 'pending';
}

function showUnavailable(note) {
  put('order-status-title', paidCheckout ? 'Заказ недоступен' : 'Тестовый заказ недоступен');
  put('order-status-note', note);
  put('order-item', '—');
  put('order-price', '—');
  shareSection.hidden = true;
  selector.disabled = true;
}

async function requestServerOrder(next) {
  clearTimeout(refreshTimer);
  if (!/^[0-9a-f-]{36}$/.test(serverId) || !access) {
    showUnavailable(paidCheckout
      ? 'Открой сохранённую личную ссылку целиком или обратись в отдел заботы.'
      : 'Собери новую тестовую анкету или открой сохранённую ссылку целиком.');
    return;
  }
  selector.disabled = true;
  try {
    const headers = { Authorization: `Bearer ${access}` };
    const options = next ? {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: next }),
    } : { headers };
    const response = await fetch(`/api/${paidCheckout ? 'orders' : 'demo-orders'}/${serverId}`, options);
    if (paidCheckout && response.status === 404) {
      showUnavailable('Проверь личную ссылку или обратись в отдел заботы с номером заказа.');
      return;
    }
    if (!response.ok) throw new Error();
    const order = await response.json();
    showOrder(order);
    shareSection.hidden = false;
    selector.disabled = false;
    if (paidCheckout && ['pending', 'preparing'].includes(order.status)) {
      refreshTimer = setTimeout(() => requestServerOrder(), 5000);
    }
  } catch {
    if (paidCheckout) {
      if (!selector.dataset.confirmed) put('order-status-note', 'Восстанавливаем связь с сервисом заказа…');
      refreshTimer = setTimeout(() => requestServerOrder(), 10000);
    } else if (next) {
      put('order-status-note', 'Статус не обновился. Попробуй ещё раз.');
      selector.value = selector.dataset.confirmed ?? 'pending';
      selector.disabled = false;
    } else {
      showUnavailable('Проверь сохранённую ссылку. Тестовые заказы доступны 24 часа.');
    }
  }
}

if (serverId !== null) {
  put('order-status-title', paidCheckout ? 'Открываем заказ' : 'Открываем тестовый заказ');
  shareSection.hidden = true;
  if (paidCheckout) {
    put('order-mode-label', 'Мари AI · Твой заказ');
    selector.closest('.order-demo-controls').hidden = true;
    if (/^[0-9a-f-]{36}$/.test(serverId) && /^[\w-]{43}$/.test(access ?? '')) {
      const personal = new URL(location.href);
      personal.hash = new URLSearchParams({ access });
      share.value = personal.href;
    }
  } else {
    put('order-link-note', 'Личная ссылка открывает тестовый заказ в течение 24 часов. Сохрани её для себя.');
    selector.addEventListener('change', () => requestServerOrder(selector.value));
  }
  requestServerOrder();
} else if (missingOrder) {
  showUnavailable('Открой заказ в исходной вкладке или собери новую тестовую анкету.');
} else if (savedOrder) {
  showLocalOrder();
} else {
  if (location.protocol === 'file:') showLocalOrder();
  else fetch('/api/checkout-config').then(response => response.ok ? response.json() : null).then(config => {
    if (config?.mode === 'demo') showLocalOrder();
    else showMissingLink();
  }).catch(showMissingLink);
}

function showMissingLink() {
  put('order-mode-label', 'Мари AI · Твой заказ');
  selector.closest('.order-demo-controls').hidden = true;
  showUnavailable('Для доступа открой личную ссылку, которую получила при создании заказа.');
  put('order-status-title', 'Нужна личная ссылка');
}

function showLocalOrder() {
  const date = '1991-12-25';
  const sample = () => ({
    type, date, portrait: 'woman',
    chart: calculateNatal(date, '08:00', 'moscow'),
    partner: calculateNatal('1992-03-26', '21:00', 'ekaterinburg'),
  });
  showOrder({ type, amount: launchPrices[type], status: state, id: demoId, editions: state === 'ready' ? savedOrder ?? sample() : null });
  if (savedOrder) {
    put('order-link-note', 'Предпросмотр по анкете доступен в исходной вкладке, пока она открыта.');
    const payment = document.querySelector('#order-test-payment');
    const journals = document.querySelector('#order-test-journals');
    payment.href = paymentLinks[type];
    payment.hidden = state !== 'pending';
    const demoUrl = new URL(location.href);
    demoUrl.searchParams.set('state', 'ready');
    journals.href = demoUrl.href;
    journals.hidden = state === 'ready';
    if (state === 'pending') {
      put('order-status-note', 'Продамус откроется в новой вкладке. Автоматическая выдача полного журнала на этой витрине пока не подключена. Краткий пример по анкете можно посмотреть здесь.');
    }
    if (state === 'preparing') put('order-status-note', 'Предпросмотр подготовки журнала.');
    if (state === 'ready') {
      put('order-status-title', type === 'bundle' ? 'Деможурналы комплекта' : 'Демонстрационный выпуск');
      put('order-status-note', 'Это краткий пример по данным анкеты. Его можно открыть и сохранить в PDF.');
    }
  }
  selector.addEventListener('change', () => {
    params.set('state', selector.value);
    location.search = params;
  });
}
