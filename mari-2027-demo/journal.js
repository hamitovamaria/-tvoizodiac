const products = {
  compatibility: {
    name: 'Совместимость пары',
    title: 'Как вы слышите друг друга?',
    lead: 'Два человека могут хотеть близости и выражать её по-разному. Сравнение двух карт помогает найти темы, о которых вам стоит поговорить.',
    image: 'compatibility-art.png',
    alt: 'Два человека идут рядом под лунным небом',
    chapters: [
      ['Близость и забота', 'Как вы проявляете интерес и замечаете отклик друг друга.'],
      ['Разговоры и споры', 'Как прояснять смысл слов и возвращаться к разговору после паузы.'],
      ['Дом и время вдвоём', 'Как восстанавливать силы рядом и находить время на встречи.'],
      ['Общие расходы и планы', 'Что обсуждать до покупки, поездки или другого общего решения.'],
      ['Разговор после чтения', 'Вопросы и упражнения, которые можно попробовать вдвоём.'],
    ],
    sampleTitle: 'Когда одного ответа ждут по-разному',
    sampleNote: 'Такой эпизод показывает, как может звучать разбор.',
    quote: 'Одному важно услышать ответ сейчас, а другому легче подобрать слова после паузы. Попробуйте заранее договориться, когда вернётесь к разговору. Так паузу проще понять, а вопрос остаётся открытым для обоих.',
    order: 'Укажи свою дату, время и город рождения. Для сравнения понадобятся данные партнёра и его разрешение на их использование.',
  },
  money: {
    name: 'Деньги и работа',
    title: 'Из чего складывается цена твоей работы?',
    lead: 'Персональный журнал про рабочую роль, своё дело и денежные договорённости. Внутри — ситуации, которые можно примерить на себя.',
    image: 'money-journal-art.png',
    alt: 'Латунные весы и блокнот в ночной обсерватории',
    chapters: [
      ['Рабочая роль', 'Какой ритм помогает включаться в дело и доводить его до результата.'],
      ['Найм и своё дело', 'Какие направления хочется исследовать на практике.'],
      ['Деньги и условия', 'Цена труда, границы объёма и общие расходы.'],
      ['Периоды 2027', 'Когда вернуться к вопросу, который пока остаётся открытым.'],
    ],
    sampleTitle: 'Что остаётся за кадром работы',
    sampleNote: 'Фрагмент из демонстрационного журнала.',
    quote: 'Ты собираешь недостающие данные, предотвращаешь переделку и выдаёшь результат вовремя. Для тех, кто видел только начало и конец, это выглядит как простая задача. Чем спокойнее ты её решила, тем легче пропустить объём проделанного.',
    order: 'Время и город рождения меняют расчёт рабочих и денежных тем. После заполнения можно посмотреть, как это отражается в тексте.',
  },
  year: {
    name: 'Мой 2027',
    title: 'С каким вопросом ты входишь в 2027?',
    lead: 'Журнал о том, как в течение года меняются акценты в отношениях, работе и личных планах. К нему можно возвращаться перед важным разговором или новым этапом.',
    image: 'year-journal-art.png',
    alt: 'Каменная арка и лестница к рассвету над ночным горным озером',
    chapters: [
      ['Тема года', 'Какая мысль связывает разные периоды.'],
      ['Четыре сезона', 'Как меняются приоритеты по ходу года.'],
      ['Люди и дела', 'Отношения, работа и личное время.'],
      ['Личный календарь', 'К каким темам вернуться в нужный месяц.'],
    ],
    sampleTitle: 'Январь. Что хочется забрать с собой дальше?',
    sampleNote: 'Пример подачи одной главы.',
    quote: 'Посмотри на планы, которые переходят из месяца в месяц. Один тянется за тобой по привычке, а к другому хочется вернуться из интереса. Начни с того, который даёт повод задать новый вопрос.',
    order: 'Дата, время и город помогают связать выбранные периоды с темами твоей карты. В демо можно открыть персональный календарь на все 12 месяцев.',
  },
  bundle: {
    name: 'Комплект из трёх разборов',
    title: 'Три журнала о твоём 2027',
    lead: 'Совместимость пары, работа и деньги, а также личный календарь на год. В каждом журнале свой вопрос и свой набор глав.',
    image: 'year-journal-art.png',
    alt: 'Каменная арка и лестница к рассвету над горным озером',
    chapters: [
      ['Совместимость пары', 'Две карты, ожидания друг от друга и вопросы для разговора.'],
      ['Деньги и работа', 'Рабочая роль, своё дело и условия, которые можно обсудить.'],
      ['Мой 2027', 'Общий прогноз по сезонам и календарь на двенадцать месяцев.'],
    ],
    sampleTitle: 'Знакомая карта в разных главах',
    sampleNote: 'Так одна тема может продолжиться в нескольких журналах.',
    quote: 'В рабочих договорённостях важно понимать, какие решения за тобой. В паре полезно обсудить, где хочется принимать их вместе. Календарь помогает выбрать вопрос, к которому стоит вернуться в нужный месяц.',
    order: 'Твои данные используются во всех трёх журналах. Для совместимости добавь данные партнёра с его разрешения.',
  },
};

const topicQuestions = {
  compatibility: [
    ['Какие данные нужны для сравнения?', 'Дата, местное время и город рождения обоих людей. Поля партнёра открываются после подтверждения, что он разрешил использовать свои данные.'],
    ['Что показывает совместимость?', 'Разбор сопоставляет две карты и предлагает темы для разговора: как вы проявляете интерес, чего ждёте друг от друга и где полезно договориться.'],
  ],
  money: [
    ['Подойдёт ли разбор, если я работаю по найму?', 'Да. В журнале есть ситуации для работы по найму и для своего дела: расширение обязанностей, переговоры, цена труда и общие расходы.'],
  ],
  year: [
    ['О каких темах будет годовой журнал?', 'О работе, деньгах, отношениях и личных планах. Календарь помогает найти нужный месяц и вернуться к его вопросам.'],
    ['Что делать, если не знаю точное время рождения?', 'В текущей анкете время нужно для расчёта домов. Пока можно открыть бесплатный мини-разбор по дате рождения.'],
  ],
  bundle: [
    ['Какие журналы входят в комплект?', 'В комплекте «Совместимость пары», «Деньги и работа» и «Мой 2027».'],
    ['Сколько раз нужно заполнить анкету?', 'Свою дату, время и город вводишь один раз. Данные партнёра нужны для журнала совместимости.'],
  ],
};

const requested = new URLSearchParams(location.search).get('type');
const type = Object.hasOwn(products, requested) ? requested : 'money';
const product = products[type];
const isBundle = type === 'bundle';
const isPair = type === 'compatibility' || isBundle;
const birth = new URLSearchParams(location.hash.slice(1));
const form = document.querySelector('#personal-form');
const fields = form.elements;
const partnerFields = document.querySelector('#partner-fields');
const permission = document.querySelector('#partner-permission');
const status = document.querySelector('#journal-form-error');
const offer = document.querySelector('#review-offer');
const consent = document.querySelector('#review-consent');
const pay = document.querySelector('#checkout-pay');
const put = (id, value) => { document.getElementById(id).textContent = value; };
document.title = `${product.name} · Мари AI`;
document.body.dataset.product = type;
document.querySelector('#product-price').dataset.price = type;
put('product-name', product.name);
put('product-heading', product.title);
put('product-lead', product.lead);
put('sample-title', product.sampleTitle);
put('sample-note', product.sampleNote);
put('sample-quote', product.quote);
put('order-intro', product.order);
const heroImage = document.querySelector('#product-image');
heroImage.src = product.image;
heroImage.alt = product.alt;
document.querySelector('#partner-flow').hidden = !isPair;
document.querySelector('#permission-faq').hidden = !isPair;
permission.disabled = !isPair;
for (const link of document.querySelectorAll('[data-product]')) {
  link.hash = location.hash;
  if (link.dataset.product === type) link.setAttribute('aria-current', 'page');
}
for (const [title, body] of product.chapters) {
  const article = document.createElement('article');
  const heading = document.createElement('h3');
  const paragraph = document.createElement('p');
  heading.textContent = title;
  paragraph.textContent = body;
  article.append(heading, paragraph);
  document.querySelector('#product-chapters').append(article);
}
for (const [question, answer] of topicQuestions[type]) {
  const item = document.createElement('details');
  const summary = document.createElement('summary');
  const body = document.createElement('p');
  summary.textContent = question;
  body.textContent = answer;
  item.append(summary, body);
  document.querySelector('#topic-questions').append(item);
}
connectCitySearch(document.querySelector('#own-city'), fields.city);
const resetPartnerCity = connectCitySearch(document.querySelector('#partner-city'), fields.partnerCity);
const today = new Date();
const maxDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
fields.date.max = fields.partnerDate.max = maxDate;
fields.date.value = birth.get('date') ?? '';
fields.portrait.value = birth.get('portrait') === 'man' ? 'man' : 'woman';

let paying = false;
let checkoutReady = false;
let pendingOrder;

function updatePay() {
  pay.disabled = paying || !checkoutReady || !offer.checked || !consent.checked ||
    (isPair && fields.permission.value !== 'yes');
}

permission.addEventListener('change', () => {
  const granted = fields.permission.value === 'yes';
  partnerFields.disabled = partnerFields.hidden = !granted;
  document.querySelector('#partner-note').hidden = granted;
  if (!granted) {
    fields.partnerDate.value = fields.partnerTime.value = '';
    resetPartnerCity();
  }
  updatePay();
});

form.addEventListener('change', updatePay);
form.addEventListener('input', () => { status.textContent = ''; });
updatePay();

fetch('/api/checkout-config').then(response => response.ok ? response.json() : null).then(config => {
  if (config?.mode !== 'shop') return;
  checkoutReady = true;
  const note = document.querySelector('#checkout-closed-note');
  note.hidden = !config.testPayment;
  if (config.testPayment) note.textContent = 'Для тестовой оплаты используй тестовую карту Продамуса.';
  if (config.preparationHours && config.orderAccessDays) {
    const delivery = document.querySelector('#review-delivery');
    delivery.textContent = `Срок подготовки (ч) — до ${config.preparationHours} после оплаты. Доступ с момента готовности (дней) — ${config.orderAccessDays}.`;
    delivery.hidden = false;
  }
  updatePay();
}).catch(() => {});

async function checkoutRequest(url, headers, body) {
  const response = await fetch(url, { method: 'POST', headers, body });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (pay.disabled || !form.reportValidity()) return;
  const chart = calculateNatal(fields.date.value, fields.time.value, fields.city.value);
  const partner = isPair ? calculateNatal(fields.partnerDate.value, fields.partnerTime.value, fields.partnerCity.value) : null;
  if (!chart || (isPair && !partner)) {
    status.textContent = 'Проверь данные рождения. В окрестности перевода часов местное время иногда бывает неоднозначным.';
    return;
  }
  const body = JSON.stringify({
    type, offer: offer.checked, consent: consent.checked, portrait: fields.portrait.value,
    birth: { date: fields.date.value, time: fields.time.value, city: fields.city.value },
    partnerPermission: isPair && fields.permission.value === 'yes',
    partner: isPair ? { date: fields.partnerDate.value, time: fields.partnerTime.value, city: fields.partnerCity.value } : null,
  });
  const fieldset = document.getElementById('checkout-fields');
  paying = true;
  updatePay();
  fieldset.disabled = true;
  status.textContent = 'Открываем оплату…';
  try {
    if (pendingOrder?.body !== body) {
      const result = await checkoutRequest('/api/orders', { 'Content-Type': 'application/json' }, body);
      pendingOrder = { ...result, body };
    }
    const { id, token } = pendingOrder;
    try {
      sessionStorage.setItem(`mari-order-access:${id}`, token);
    } catch {
      location.assign(`order.html?order=${id}&checkout=paid#access=${token}`);
      return;
    }
    const payment = await checkoutRequest(`/api/orders/${id}/payment`, { Authorization: `Bearer ${token}` });
    location.assign(payment.url);
  } catch (error) {
    status.textContent = error.message.startsWith('Проверь') ? error.message : 'Продамус пока не открылся. Попробуй ещё раз.';
  } finally {
    fieldset.disabled = false;
    paying = false;
    updatePay();
  }
});
