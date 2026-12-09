'use strict';

const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Readable, Writable } = require('node:stream');
const { setImmediate } = require('node:timers/promises');
const { test } = require('node:test');
const { createCheckoutServer } = require('./checkout-server.cjs');
const { createProdamusAdapter } = require('./prodamus.cjs');

function request(server, url, { body, token, origin, host = '127.0.0.1:8080', headers: extraHeaders } = {}) {
  const req = Readable.from(body ? [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))] : []);
  req.url = url;
  req.method = body ? 'POST' : 'GET';
  req.headers = { host, origin, authorization: token ? `Bearer ${token}` : undefined, ...extraHeaders };
  return new Promise((resolve, reject) => {
    const chunks = [];
    const res = new Writable({
      write(chunk, _, done) { chunks.push(chunk); done(); },
    });
    const headers = {};
    let status;
    res.setHeader = (key, value) => { headers[key.toLowerCase()] = value; };
    res.writeHead = (code, extra) => {
      status = code;
      for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
    };
    res.on('error', reject);
    res.on('finish', () => resolve({ status, headers, body: Buffer.concat(chunks).toString('utf8') }));
    server.emit('request', req, res);
  });
}

const birth = { date: '1991-12-25', time: '08:00', city: '1511954' };
const partner = { date: '1992-03-26', time: '21:00', city: 'ekaterinburg' };
const orderForm = { birth, partner, partnerPermission: true, offer: true, consent: true, portrait: 'man' };
const collection = '/api/demo-orders';

test('all four orders validate consent, price, access and statuses', async () => {
  const server = createCheckoutServer();
  try {
    for (const [type, amount] of Object.entries({ compatibility: 890, money: 790, year: 990, bundle: 1990 })) {
      const body = { ...orderForm, type, amount: 1 };
      assert.equal((await request(server, collection, { body: { ...body, consent: false } })).status, 400);
      if (['bundle', 'compatibility'].includes(type)) {
        assert.equal((await request(server, collection, { body: { ...body, partnerPermission: false } })).status, 400);
      }
      const created = await request(server, collection, { body });
      assert.equal(created.status, 201);
      const { id, token } = JSON.parse(created.body);
      const url = `${collection}/${id}`;
      assert.equal((await request(server, url)).status, 404);
      assert.equal((await request(server, url, { token: 'A'.repeat(43) })).status, 404);
      const pending = await request(server, url, { token });
      assert.deepEqual(JSON.parse(pending.body), { type, amount, status: 'pending', id, editions: null });
      assert.equal(pending.headers['cache-control'], 'no-store');
      const change = state => request(server, url, { token, body: { state } });
      assert.equal((await change('invalid')).status, 400);
      assert.equal(JSON.parse((await change('preparing')).body).editions, null);
      const ready = await change('ready');
      assert.equal(JSON.parse(ready.body).editions.solar.sign, 'capricorn');
      assert.equal(JSON.parse(ready.body).editions.portrait, 'man');
      assert.equal(JSON.parse(ready.body).amount, amount);
      assert.ok(!ready.body.includes(birth.date) && !ready.body.includes(partner.date));
      assert.equal(JSON.parse((await change('help')).body).editions, null);
    }
    assert.equal((await request(server, collection, { body: orderForm, origin: 'https://other.invalid' })).status, 403);
    assert.equal((await request(server, '/checkout-server.cjs')).status, 404);
  } finally { server.emit('close'); }
});

test('a configured database preserves a test order across restarts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mari-checkout-'));
  const database = join(directory, 'orders.sqlite');
  let server = createCheckoutServer({ database });
  try {
    const created = await request(server, collection, { body: { ...orderForm, type: 'money' } });
    const { id, token } = JSON.parse(created.body);
    server.emit('close');
    server = createCheckoutServer({ database });
    const order = await request(server, `${collection}/${id}`, { token });
    assert.equal(JSON.parse(order.body).status, 'pending');
  } finally {
    server.emit('close');
    rmSync(database, { force: true });
    rmdirSync(directory);
  }
});

test('paid bundle waits for verified payment and resumes a partial bundle without repeating completed journals', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mari-paid-'));
  const database = join(directory, 'orders.sqlite');
  const publicOrigin = 'https://store.example';
  const checkout = 'https://payform.ru/fixture/';
  const secretKey = 'demo-test-secret';
  let linkRequests = 0;
  const called = [];
  let failYear = true;
  const payment = createProdamusAdapter({
    formUrl: 'https://fixture.payform.ru/', secretKey, system: 'test-mari', mode: 'demo',
    fetchImpl: async (target, { method, body }) => {
      linkRequests++;
      assert.equal(target.href, 'https://fixture.payform.ru/');
      assert.equal(method, 'POST');
      assert.equal(body.get('products[0][price]'), '1990.00');
      assert.equal(body.get('payments_limit'), '1');
      assert.equal(body.get('demo_mode'), '1');
      assert.equal(body.get('urlNotification'), 'https://store.example/api/payment-notification');
      assert.equal(new URL(body.get('urlSuccess')).hash, '');
      assert.match(body.get('signature'), /^[0-9a-f]{64}$/);
      assert.ok(!body.toString().includes(birth.date));
      return new Response(checkout);
    },
  });
  const livePayment = createProdamusAdapter({
    formUrl: 'https://fixture.payform.ru/', secretKey, system: 'test-mari', mode: 'live',
  });
  const generate = async item => {
    called.push(item.kind);
    assert.ok(!JSON.stringify(item).includes(birth.date));
    assert.ok(!JSON.stringify(item).includes(partner.date));
    if (item.kind === 'year' && failYear) throw new Error('test failure');
    return { title: item.kind, chapterNavigation: item.kind, chapters: [{ title: 'Chapter' }] };
  };
  const renderPdf = async ({ generated }) => Buffer.from(`%PDF-fixture\n${generated.map(edition => edition.title).join(',')}`);
  const options = { database, payment, generate, renderPdf, publicOrigin, termsVersion: 'fixture-v1', orderAccessMs: 86400000 };
  let server = createCheckoutServer(options);
  const send = (url, opts) => request(server, url, { host: 'store.example', ...opts });
  try {
    assert.equal(JSON.parse((await send('/api/checkout-config')).body).mode, 'shop');
    assert.equal((await send('/api/demo-orders', { body: orderForm })).status, 404);
    const body = { ...orderForm, type: 'bundle', amount: 1 };
    assert.equal((await send('/api/orders', { body: { ...body, partnerPermission: false } })).status, 400);
    const response = await send('/api/orders', { body });
    assert.equal(response.status, 201);
    const { id, token } = JSON.parse(response.body);
    const url = `/api/orders/${id}`;
    const order = async () => JSON.parse((await send(url, { token })).body);
    const receipt = {
      currency: 'rub', order_id: 'transaction-1', order_num: id, payment_status: 'success',
      products: [{ name: 'Журналы / комплект', price: '1990.00' }], sum: '1990.00',
    };
    const confirm = async (notification, verified = true) => {
      const signature = createHmac('sha256', `${secretKey}demo`)
        .update(JSON.stringify(notification).replaceAll('/', '\\/')).digest('hex');
      const { products, ...flat } = notification;
      const form = new FormData();
      form.set('products[0][price]', products[0].price);
      form.set('products[0][name]', products[0].name);
      for (const [key, value] of Object.entries(flat)) form.set(key, value);
      const encoded = new Response(form);
      const request = {
        body: Buffer.from(await encoded.arrayBuffer()),
        headers: { 'content-type': encoded.headers.get('content-type'), ...(verified ? { sign: signature } : {}) },
      };
      assert.equal(await livePayment.verifyNotification(request), null);
      return send('/api/payment-notification', request);
    };
    assert.equal((await send(url)).status, 404);
    assert.equal((await send(url, { token, body: { state: 'ready' } })).status, 409);
    assert.equal((await confirm(receipt, false)).status, 403);
    assert.equal((await confirm({ ...receipt, sum: '1.00' })).status, 409);
    assert.equal((await confirm({ ...receipt, payment_status: 'failed' })).status, 403);
    assert.equal((await order()).status, 'pending');
    assert.equal((await send(`${url}/pdf`, { token })).status, 404);
    assert.equal(called.length, 0);
    const links = await Promise.all([1, 2].map(() => send(`${url}/payment`, { token, body: {} })));
    assert.deepEqual(links.map(response => JSON.parse(response.body).url), [checkout, checkout]);
    assert.equal(linkRequests, 1);
    const accepted = await confirm(receipt);
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body, 'success');
    assert.equal((await confirm(receipt)).status, 200);
    assert.equal((await order()).status, 'help');
    assert.deepEqual(called, ['compatibility', 'money', 'year']);
    assert.equal((await order()).editions, null);
    assert.equal((await confirm({ ...receipt, order_id: 'another-transaction' })).status, 409);
    server.emit('close');
    failYear = false;
    server = createCheckoutServer(options);
    assert.equal(server.retryJournalOrder(id), true);
    assert.equal(server.retryJournalOrder(id), false);
    await setImmediate();
    const delivered = await order();
    assert.equal(delivered.status, 'ready');
    assert.deepEqual(delivered.editions.generated.map(edition => edition.title), ['compatibility', 'money', 'year']);
    assert.equal((await send(`${url}/pdf`)).status, 404);
    const pdf = await send(`${url}/pdf`, { token });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers['content-type'], 'application/pdf');
    assert.equal(pdf.headers['cache-control'], 'private, no-store');
    assert.match(pdf.body, /compatibility,money,year/);
    assert.equal((await send(`${url}/pdf/year`, { token })).body, '%PDF-fixture\nyear');
    assert.deepEqual(called, ['compatibility', 'money', 'year', 'year']);
    assert.equal((await confirm(receipt)).status, 200);
    assert.equal(server.retryJournalOrder(id), false);
  } finally {
    server.emit('close');
    rmSync(database, { force: true });
    rmdirSync(directory);
  }
});
