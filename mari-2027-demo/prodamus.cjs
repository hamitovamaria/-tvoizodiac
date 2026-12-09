'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');

const productNames = {
  compatibility: 'Персональный журнал «Совместимость пары»',
  money: 'Персональный журнал «Деньги и работа»',
  year: 'Персональный журнал «Мой 2027»',
  bundle: 'Комплект из трёх персональных журналов «Мари AI»',
};

function canonicalise(value) {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return Object.fromEntries(keys.map(key => [key, canonicalise(value[key])]));
  }
  if (value === true) return '1';
  if (value === false || value === null) return '';
  return String(value);
}

function signPayload(payload, key) {
  const json = JSON.stringify(canonicalise(payload)).replaceAll('/', '\\/');
  return createHmac('sha256', key).update(json).digest('hex');
}

function flattenFields(value, prefix, params) {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flattenFields(child, prefix ? `${prefix}[${key}]` : key, params);
    }
  } else {
    params.set(prefix, value);
  }
}

function expandFields(fields) {
  const result = Object.create(null);
  for (const [name, value] of fields) {
    if (typeof value !== 'string' || !/^[\w-]+(?:\[[\w-]+\]){0,6}$/.test(name)) {
      throw new Error('Invalid payment notification field.');
    }
    const keys = name.match(/[\w-]+/g);
    let node = result;
    for (const [index, key] of keys.entries()) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) ||
          (Array.isArray(node) && !/^(?:0|[1-9]\d{0,2})$/.test(key))) {
        throw new Error('Invalid payment notification field.');
      }
      if (index === keys.length - 1) {
        if (Object.hasOwn(node, key)) throw new Error('Duplicate payment notification field.');
        node[key] = value;
      } else {
        node[key] ??= /^(?:0|[1-9]\d{0,2})$/.test(keys[index + 1]) ? [] : Object.create(null);
        node = node[key];
        if (typeof node !== 'object') throw new Error('Conflicting payment notification fields.');
      }
    }
  }
  return result;
}

async function decodeNotification(body, contentType) {
  const type = contentType?.split(';', 1)[0].trim();
  if (type === 'application/json') return JSON.parse(body);
  if (type === 'application/x-www-form-urlencoded') return expandFields(new URLSearchParams(body.toString('utf8')));
  if (type === 'multipart/form-data') {
    const form = await new Response(body, { headers: { 'Content-Type': contentType } }).formData();
    return expandFields(form);
  }
  return null;
}

function createProdamusAdapter({
  formUrl = process.env.PRODAMUS_FORM_URL,
  secretKey = process.env.PRODAMUS_SECRET_KEY,
  system = process.env.PRODAMUS_SYS,
  mode = process.env.PRODAMUS_MODE || 'demo',
  fetchImpl = globalThis.fetch,
} = {}) {
  const form = new URL(formUrl);
  if (form.protocol !== 'https:' || !/^[a-z0-9-]+\.payform\.ru$/.test(form.hostname) ||
      form.pathname !== '/' || form.port || form.search || form.hash || form.username || form.password ||
      !secretKey?.trim() || !system?.trim() || !['demo', 'live'].includes(mode)) {
    throw new Error('Set the Prodamus form URL, secret key, system code and demo or live mode.');
  }
  const checkoutOrigin = 'https://payform.ru';
  const demo = mode === 'demo';

  async function createPayment({ id, amount, type, returnUrl, expiresAt }) {
    if (!Object.hasOwn(productNames, type) || !Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error('Invalid Prodamus payment order.');
    }
    const data = {
      do: 'link',
      order_id: id,
      products: [{ name: productNames[type], price: (amount / 100).toFixed(2), quantity: '1' }],
      currency: 'rub',
      sys: system,
      urlReturn: returnUrl,
      urlSuccess: returnUrl,
      urlNotification: new URL('/api/payment-notification', returnUrl).href,
      payments_limit: '1',
      link_expired: new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short',
      }).format(expiresAt).replace(',', ''),
      ...(demo ? { demo_mode: '1' } : {}),
    };
    const body = new URLSearchParams();
    flattenFields({ ...data, signature: signPayload(data, secretKey) }, '', body);
    const response = await fetchImpl(form, {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Prodamus rejected the payment link request.');
    const url = new URL((await response.text()).trim());
    if (url.origin !== checkoutOrigin || url.username || url.password || url.search || url.hash ||
        !/^\/[A-Za-z0-9]+\/?$/.test(url.pathname)) {
      throw new Error('Prodamus returned an invalid payment link.');
    }
    return url.href;
  }

  async function verifyNotification({ headers, body }) {
    const signature = headers.sign;
    if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return null;
    let data;
    try {
      data = await decodeNotification(body, headers['content-type']);
    } catch {
      return null;
    }
    if (!data || Array.isArray(data) || typeof data !== 'object') return null;
    const actual = Buffer.from(signature, 'hex');
    const keys = demo ? [secretKey, `${secretKey}demo`] : [secretKey];
    if (!keys.some(key => timingSafeEqual(actual, Buffer.from(signPayload(data, key), 'hex')))) return null;
    const amount = String(data.sum ?? '');
    if (data.payment_status !== 'success' || data.currency !== 'rub' ||
        !/^\d{1,10}(?:\.\d{1,2})?$/.test(amount) || !data.order_id ||
        (!demo && String(data.demo_mode ?? '') === '1')) return null;
    const [whole, fraction = ''] = amount.split('.');
    return {
      id: data.order_num,
      amount: Number(whole) * 100 + Number(fraction.padEnd(2, '0')),
      reference: String(data.order_id),
    };
  }

  return { checkoutOrigin, mode, createPayment, verifyNotification };
}

module.exports = { createProdamusAdapter };
