'use strict';

const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { launchPrices } = require('./journal-prices.js');
const { prepareJournalPlan } = require('./journal-generation.cjs');

const hashToken = token => createHash('sha256').update(token).digest('hex');

function createJournalFulfillment(db, { generate, termsVersion, accessMs }) {
  db.exec(`CREATE TABLE IF NOT EXISTS journal_orders (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, type TEXT NOT NULL, amount INTEGER NOT NULL,
    status TEXT NOT NULL, plan TEXT, editions TEXT NOT NULL, presentation TEXT NOT NULL,
    terms_version TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL,
    paid_reference TEXT UNIQUE
  )`);
  const insert = db.prepare(`INSERT INTO journal_orders
    (id, token_hash, type, amount, status, plan, editions, presentation, terms_version, created, expires)
    VALUES (?, ?, ?, ?, 'pending', ?, '{}', ?, ?, ?, ?)`);
  const lookup = db.prepare('SELECT * FROM journal_orders WHERE id = ?');
  const authorized = db.prepare('SELECT * FROM journal_orders WHERE id = ? AND token_hash = ? AND expires > ?');
  const markPaid = db.prepare(`UPDATE journal_orders SET status = 'preparing', paid_reference = ?, expires = ?
    WHERE id = ? AND status = 'pending'`);
  const saveEdition = db.prepare('UPDATE journal_orders SET editions = ? WHERE id = ?');
  const ready = db.prepare(`UPDATE journal_orders SET status = 'ready', expires = ?, plan = NULL WHERE id = ?`);
  const markFailed = db.prepare(`UPDATE journal_orders SET status = 'help' WHERE id = ? AND status = 'preparing'`);
  const resumeRows = db.prepare(`SELECT id FROM journal_orders WHERE status = 'preparing' ORDER BY created`);
  const retryRow = db.prepare(`UPDATE journal_orders SET status = 'preparing'
    WHERE id = ? AND status = 'help' AND paid_reference IS NOT NULL AND expires > ?`);
  const removeExpired = db.prepare(`DELETE FROM journal_orders WHERE expires <= ? AND status IN ('ready', 'help')`);
  const pendingExpired = db.prepare(`UPDATE journal_orders SET plan = NULL
    WHERE expires <= ? AND status = 'pending' AND plan IS NOT NULL`);
  const jobs = new Map();
  let queue = Promise.resolve();
  let closed = false;

  function cleanup() {
    pendingExpired.run(Date.now());
    removeExpired.run(Date.now());
  }

  function create(draft) {
    if (!draft || typeof draft.type !== 'string' || !Object.hasOwn(launchPrices, draft.type) ||
        draft.offer !== true || draft.consent !== true) return null;
    const paired = draft.type === 'compatibility' || draft.type === 'bundle';
    const acceptableBirth = birth => typeof birth?.date === 'string' && birth.date >= '1900-01-01' &&
      birth.date <= new Date().toISOString().slice(0, 10);
    if (!acceptableBirth(draft.birth) || (paired && (draft.partnerPermission !== true || !acceptableBirth(draft.partner)))) return null;
    const plan = prepareJournalPlan(draft.type, draft.birth, draft.partner, draft.portrait);
    if (!plan) return null;
    const { items, ...presentation } = plan;
    const id = randomUUID();
    const token = randomBytes(32).toString('base64url');
    const amount = launchPrices[draft.type] * 100;
    const now = Date.now();
    insert.run(id, hashToken(token), draft.type, amount, JSON.stringify(items), JSON.stringify(presentation), termsVersion, now, now + accessMs);
    return { id, token, amount, type: draft.type };
  }

  function get(id, token) {
    const order = authorized.get(id, hashToken(token), Date.now());
    if (!order) return null;
    const { type, amount, status } = order;
    return {
      id, type, amount: amount / 100, status, expiresAt: order.expires,
      editions: status === 'ready' ? {
        type, ...JSON.parse(order.presentation), generated: Object.values(JSON.parse(order.editions)),
      } : null,
    };
  }

  function schedule(id) {
    if (closed || jobs.has(id)) return;
    const job = queue.then(async () => {
      if (closed) return;
      const order = lookup.get(id);
      if (order?.status !== 'preparing') return;
      const editions = JSON.parse(order.editions);
      try {
        for (const item of JSON.parse(order.plan)) {
          if (editions[item.kind]) continue;
          const edition = await generate(item);
          if (!edition?.chapters?.length) throw new Error('Empty journal.');
          editions[item.kind] = edition;
          if (closed) return;
          saveEdition.run(JSON.stringify(editions), id);
        }
        ready.run(Date.now() + accessMs, id);
      } catch {
        if (!closed) markFailed.run(id);
      }
    }).finally(() => jobs.delete(id));
    jobs.set(id, job);
    queue = job.catch(() => {});
  }

  function confirmPayment({ id, amount, reference }) {
    const order = lookup.get(id);
    if (!order || order.amount !== amount) return false;
    if (order.paid_reference) return order.paid_reference === reference;
    if (!order.plan || order.expires <= Date.now()) return false;
    try {
      if (!markPaid.run(reference, Date.now() + accessMs, id).changes) return false;
    } catch (error) {
      if (/UNIQUE constraint failed/.test(error.message)) return false;
      throw error;
    }
    schedule(id);
    return true;
  }

  function retry(id) {
    if (jobs.has(id) || !retryRow.run(id, Date.now()).changes) return false;
    schedule(id);
    return true;
  }

  cleanup();
  for (const { id } of resumeRows.all()) schedule(id);
  return { create, get, confirmPayment, retry, cleanup, close: () => { closed = true; } };
}

module.exports = { createJournalFulfillment };
