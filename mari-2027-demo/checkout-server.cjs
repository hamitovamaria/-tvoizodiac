'use strict';

const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { createReadStream, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { join, resolve } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { getResult } = require('./app.js');
const { calculateNatal } = require('./natal.js');
const { astrologyCopy, yearCopy } = require('./texts.js');
const { launchPrices } = require('./journal-prices.js');
const { createJournalFulfillment } = require('./journal-fulfillment.cjs');
const { defaultModel, generateEdition } = require('./journal-generation.cjs');
const { renderJournalPdf } = require('./journal-pdf.cjs');

const publicFiles = new Set([
  'app.js', 'cities-geonames.js', 'CITIES-LICENSE.txt', 'city-search.js',
  'compatibility-art.png', 'edition-view.js', 'index.html', 'journal-editions.js',
  'journal-prices.js', 'journal.css', 'journal.html', 'journal.js', 'mari-hero.png',
  'mari-money-2027-sample.pdf', 'money-2027.css', 'money-2027.html',
  'money-journal-art.png', 'natal.js', 'order.html', 'order.js', 'personal-money.html',
  'personal-money.js', 'site-documents.html', 'style.css', 'support.html', 'texts.js',
  'year-journal-art.png',
]);
const mime = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', txt: 'text/plain; charset=utf-8',
  pdf: 'application/pdf', png: 'image/png', webp: 'image/webp',
};
const demoStates = new Set(['pending', 'preparing', 'ready', 'help']);
const digest = value => createHash('sha256').update(value).digest('hex');
const demoLife = 24 * 60 * 60 * 1000;

function calculateEditionChart(birth) {
  if (!birth || typeof birth.date !== 'string' || typeof birth.time !== 'string' ||
      typeof birth.city !== 'string' || birth.date < '1900-01-01' ||
      birth.date > new Date().toISOString().slice(0, 10)) return null;
  const chart = calculateNatal(birth.date, birth.time, birth.city);
  if (!chart) return null;
  const { city, ...calculated } = chart;
  return calculated;
}

function createCheckoutServer({
  database = ':memory:', payment, publicOrigin, termsVersion, orderAccessMs, preparationHours, generate, renderPdf,
} = {}) {
  const shop = Boolean(payment);
  const origin = shop ? new URL(publicOrigin) : null;
  const checkoutOrigin = shop ? new URL(payment.checkoutOrigin) : null;
  const provider = process.env.MARI_JOURNAL_PROVIDER || 'openai';
  const model = provider === 'beget' ? process.env.BEGET_MODEL : process.env.OPENAI_MODEL || defaultModel;
  const generationConfigured = provider === 'beget' ? Boolean(process.env.BEGET_API_KEY && model) :
    provider === 'openai' && Boolean(process.env.OPENAI_API_KEY);
  if (shop && (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' ||
      origin.hash || origin.search || checkoutOrigin.protocol !== 'https:' || checkoutOrigin.username || checkoutOrigin.password ||
      typeof payment.createPayment !== 'function' || typeof payment.verifyNotification !== 'function' ||
      !termsVersion || !Number.isSafeInteger(orderAccessMs) || orderAccessMs <= 0 ||
      (!generate && !generationConfigured) || database === ':memory:')) {
    throw new Error('Public checkout requires HTTPS, persistent storage, terms, access period, generation and a payment adapter.');
  }
  const db = new DatabaseSync(database);
  const fulfillment = shop ? createJournalFulfillment(db, {
    generate: generate ?? (item => generateEdition(item, { provider, model })),
    termsVersion,
    accessMs: orderAccessMs,
  }) : null;
  const paymentRequests = new Map();
  if (shop) db.exec(`CREATE TABLE IF NOT EXISTS journal_payment_links (
    id TEXT PRIMARY KEY REFERENCES journal_orders(id) ON DELETE CASCADE, url TEXT NOT NULL
  )`);
  const findPaymentLink = shop ? db.prepare('SELECT url FROM journal_payment_links WHERE id = ?') : null;
  const savePaymentLink = shop ? db.prepare('INSERT INTO journal_payment_links (id, url) VALUES (?, ?)') : null;
  let activePdfRenders = 0;

  async function getPaymentLink(id, order) {
    const saved = findPaymentLink.get(id);
    if (saved) return saved.url;
    if (!paymentRequests.has(id)) {
      const returnUrl = new URL(`/order.html?order=${id}&checkout=paid`, origin).href;
      const { amount, type, expiresAt } = order;
      const request = (async () => {
        const url = new URL(await payment.createPayment({ id, amount: amount * 100, type, returnUrl, expiresAt }));
        if (url.origin !== checkoutOrigin.origin || url.username || url.password) {
          throw new Error('Invalid payment link.');
        }
        savePaymentLink.run(id, url.href);
        return url.href;
      })().finally(() => paymentRequests.delete(id));
      paymentRequests.set(id, request);
    }
    return paymentRequests.get(id);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS demo_orders (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, type TEXT NOT NULL,
    amount INTEGER NOT NULL, status TEXT NOT NULL, edition_data TEXT NOT NULL,
    terms_version TEXT NOT NULL, created INTEGER NOT NULL
  )`);
  const save = db.prepare('INSERT INTO demo_orders VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const get = db.prepare('SELECT * FROM demo_orders WHERE id = ? AND token_hash = ? AND created > ?');
  const advance = db.prepare('UPDATE demo_orders SET status = ? WHERE id = ? AND token_hash = ? AND created > ?');
  const purge = db.prepare('DELETE FROM demo_orders WHERE created <= ?');
  purge.run(Date.now() - demoLife);
  const cleanup = setInterval(() => {
    purge.run(Date.now() - demoLife);
    fulfillment?.cleanup();
  }, 60 * 60 * 1000).unref();

  const server = createServer(async (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    const validHost = shop ? req.headers.host === origin.host : /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '');
    if (!validHost) {
      return reply(403, { error: 'Доступно только по адресу сервиса.' });
    }
    if (req.method === 'POST' && req.headers.origin && req.headers.origin !== (origin?.origin ?? `http://${req.headers.host}`)) {
      return reply(403, { error: 'Запрос с другого сайта.' });
    }
    const route = new URL(req.url, 'http://localhost').pathname;
    try {
      if (req.method === 'GET' && route === '/api/checkout-config') {
        return reply(200, {
          mode: shop ? 'shop' : 'demo', testPayment: payment?.mode === 'demo',
          ...(shop && preparationHours ? { preparationHours, orderAccessDays: orderAccessMs / 86400000 } : {}),
        });
      }

      if (shop && req.method === 'POST' && route === '/api/orders') {
        const order = fulfillment.create(await readJson(req));
        if (!order) return reply(400, { error: 'Проверь данные рождения и подтверждения.' });
        const { id, token } = order;
        return reply(201, { id, token });
      }

      const paidRoute = /^\/api\/orders\/([0-9a-f-]{36})(\/payment)?$/.exec(route);
      if (shop && paidRoute && (req.method === 'GET' || req.method === 'POST')) {
        const [, id, payPath] = paidRoute;
        const access = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
        const order = access && fulfillment.get(id, access);
        if (!order) return reply(404, { error: 'Заказ недоступен.' });
        if (req.method === 'GET' && !payPath) return reply(200, order);
        if (req.method === 'POST' && payPath && order.status === 'pending') {
          try {
            return reply(200, { url: await getPaymentLink(id, order) });
          } catch {
            return reply(502, { error: 'Платёжная ссылка недоступна. Попробуй ещё раз.' });
          }
        }
        return reply(409, { error: 'Заказ уже обработан.' });
      }

      const pdfRoute = /^\/api\/orders\/([0-9a-f-]{36})\/pdf(?:\/(compatibility|money|year))?$/.exec(route);
      if (shop && renderPdf && pdfRoute && req.method === 'GET') {
        const [, id, kind] = pdfRoute;
        const access = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
        const order = access && fulfillment.get(id, access);
        const editions = order?.editions;
        const generated = kind ? editions?.generated.filter(edition => edition.chapterNavigation === kind) : editions?.generated;
        if (!generated?.length) return reply(404, { error: 'Готовый журнал недоступен.' });
        if (activePdfRenders >= 2) return reply(429, { error: 'PDF готовятся. Попробуй ещё раз через несколько секунд.' });
        activePdfRenders++;
        try {
          const file = await renderPdf({ ...editions, generated });
          res.writeHead(200, {
            'Content-Type': 'application/pdf', 'Content-Length': file.length, 'Cache-Control': 'private, no-store',
            'Content-Disposition': `attachment; filename="mari-${kind ?? order.type}-${id.slice(0, 8)}.pdf"`,
          });
          return res.end(file);
        } finally {
          activePdfRenders--;
        }
      }

      if (shop && req.method === 'POST' && route === '/api/payment-notification') {
        const receipt = await payment.verifyNotification({ headers: req.headers, body: await readBody(req, 65536) });
        if (!receipt || typeof receipt.id !== 'string' || !/^[0-9a-f-]{36}$/.test(receipt.id) || !Number.isSafeInteger(receipt.amount) ||
            typeof receipt.reference !== 'string' || !receipt.reference.trim() || receipt.reference.length > 200) {
          return reply(403, { error: 'Платёжное уведомление не подтверждено.' });
        }
        if (!fulfillment.confirmPayment(receipt)) return reply(409, { error: 'Не удалось сверить платёж с заказом.' });
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('success');
      }

      if (!shop && req.method === 'POST' && route === '/api/demo-orders') {
        const draft = await readJson(req);
        const type = draft?.type;
        if (typeof type !== 'string' || !Object.hasOwn(launchPrices, type) ||
            draft.offer !== true || draft.consent !== true) {
          return reply(400, { error: 'Проверь вид журнала и оба подтверждения.' });
        }
        const chart = calculateEditionChart(draft.birth);
        const needsPartner = type === 'compatibility' || type === 'bundle';
        const partner = needsPartner && draft.partnerPermission === true ? calculateEditionChart(draft.partner) : null;
        if (!chart || (needsPartner && !partner)) {
          return reply(400, { error: 'Проверь данные рождения и разрешение партнёра.' });
        }
        const { sign, number, signText: [sunName] } = getResult(draft.birth.date, astrologyCopy, yearCopy);
        const id = randomUUID();
        const token = randomBytes(32).toString('base64url');
        const data = { type, chart, partner, solar: { sign, number, sunName }, portrait: draft.portrait === 'man' ? 'man' : 'woman' };
        const now = Date.now();
        purge.run(now - demoLife);
        save.run(id, digest(token), type, launchPrices[type], 'pending', JSON.stringify(data), 'review-draft-v1', now);
        return reply(201, { id, token });
      }

      const orderRoute = /^\/api\/demo-orders\/([0-9a-f-]{36})$/.exec(route);
      if (!shop && orderRoute && (req.method === 'GET' || req.method === 'POST')) {
        const id = orderRoute[1];
        const auth = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '');
        if (!auth) return reply(404, { error: 'Тестовый заказ недоступен.' });
        const hash = digest(auth[1]);
        const validAfter = Date.now() - demoLife;
        let order = get.get(id, hash, validAfter);
        if (!order) return reply(404, { error: 'Тестовый заказ недоступен.' });
        if (req.method === 'POST') {
          const change = await readJson(req);
          if (!demoStates.has(change?.state)) return reply(400, { error: 'Неизвестный тестовый статус.' });
          advance.run(change.state, id, hash, validAfter);
          order = get.get(id, hash, validAfter);
        }
        const { type, amount, status } = order;
        return reply(200, {
          type, amount, status, id,
          editions: status === 'ready' ? JSON.parse(order.edition_data) : null,
        });
      }

      const file = route === '/' ? 'index.html' : route.slice(1);
      if ((req.method === 'GET' || req.method === 'HEAD') && (publicFiles.has(file) ||
          /^covers\/(?:aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)-(?:man|woman)\.webp$/.test(file))) {
        const filename = join(__dirname, file);
        const info = statSync(filename, { throwIfNoEntry: false });
        if (!info?.isFile()) return reply(404, { error: 'Страница не найдена.' });
        res.writeHead(200, { 'Content-Type': mime[file.split('.').at(-1)], 'Content-Length': info.size });
        if (req.method === 'HEAD') return res.end();
        return createReadStream(filename).pipe(res);
      }
      return reply(404, { error: 'Страница не найдена.' });
    } catch (error) {
      if (error instanceof SyntaxError) return reply(400, { error: 'Проверь введённые данные.' });
      if (!res.headersSent) return reply(500, { error: shop ? 'Не удалось обработать заказ.' : 'Ошибка тестового заказа.' });
      res.destroy();
    }
  });
  server.once('close', () => {
    clearInterval(cleanup);
    fulfillment?.close();
    db.close();
  });
  if (fulfillment) server.retryJournalOrder = fulfillment.retry;
  return server;
}

async function readJson(req) {
  return JSON.parse((await readBody(req, 4096)).toString('utf8'));
}

async function readBody(req, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new SyntaxError('Body limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

if (require.main === module) {
  const adapterPath = process.env.MARI_PAYMENT_ADAPTER;
  const payment = adapterPath === 'prodamus' ? require('./prodamus.cjs').createProdamusAdapter() :
    adapterPath ? require(resolve(adapterPath)) : undefined;
  const shopDatabase = payment?.mode === 'demo' ? process.env.MARI_TEST_ORDER_DATABASE : process.env.MARI_ORDER_DATABASE;
  if (payment && !process.env.MARI_CHROMIUM_PATH) throw new Error('Set MARI_CHROMIUM_PATH to enable PDF downloads.');
  const preparationHours = Number(process.env.MARI_PREPARATION_HOURS);
  if (payment && (!Number.isSafeInteger(preparationHours) || preparationHours <= 0)) {
    throw new Error('Set MARI_PREPARATION_HOURS to the delivery time stated at checkout.');
  }
  const server = createCheckoutServer({
    payment,
    database: (payment ? shopDatabase : process.env.MARI_DEMO_DATABASE) || ':memory:',
    publicOrigin: process.env.MARI_PUBLIC_ORIGIN,
    termsVersion: process.env.MARI_TERMS_VERSION,
    orderAccessMs: Number(process.env.MARI_ORDER_ACCESS_DAYS) * 86400000,
    preparationHours,
    renderPdf: payment ? renderJournalPdf : undefined,
  });
  if (payment && process.env.MARI_RETRY_ORDER && !server.retryJournalOrder(process.env.MARI_RETRY_ORDER)) {
    process.stderr.write('Этот заказ нельзя отправить на повторную подготовку.\n');
  }
  server.listen(Number(process.env.MARI_DEMO_PORT || 8080), '127.0.0.1', () => {
    process.stdout.write(`Мари AI: http://127.0.0.1:${server.address().port}/\n`);
  });
}

module.exports = { createCheckoutServer };
