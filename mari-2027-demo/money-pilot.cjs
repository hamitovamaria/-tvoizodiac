'use strict';

const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { defaultModel, prepareJournalPlan, generateEdition } = require('./journal-generation.cjs');

const samples = [
  { date: '1990-03-25', time: '08:00', city: 'moscow', portrait: 'woman', file: 'money-a.html' },
  { date: '1992-11-18', time: '20:45', city: '1511954', portrait: 'man', file: 'money-b.html' },
];
const additionalSamples = [
  { ...samples[0], kind: 'compatibility', partner: samples[1], file: 'compatibility.html' },
  { ...samples[1], kind: 'year', file: 'year.html' },
];
const labels = { money: 'Деньги и работа', compatibility: 'Совместимость пары', year: 'Мой 2027' };
const outputDirectory = path.join(__dirname, '.pilot-results');
const statusPath = path.join(outputDirectory, 'status.json');
const saveStatus = data => writeFile(statusPath, JSON.stringify(data), 'utf8');

function previewHtml(edition, cover, kind) {
  const data = JSON.stringify({ edition, cover }).replaceAll('<', '\\u003c');
  const label = labels[kind];
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${label} · Пилот Мари AI</title>
  <link rel="stylesheet" href="../style.css">
  <link rel="stylesheet" href="../journal.css">
</head>
<body data-product="${kind}">
  <main class="shell">
    <section class="product-section edition-preview">
      <header class="edition-tools">
        <div><p class="label">Мари AI · Вымышленные данные</p><h1>${label}</h1></div>
        <button id="print" type="button">Сохранить в PDF</button>
      </header>
      <div id="pilot"></div>
    </section>
  </main>
  <script id="pilot-data" type="application/json">${data}</script>
  <script src="../journal-editions.js"></script>
  <script src="../edition-view.js"></script>
  <script>
    const sample = JSON.parse(document.querySelector('#pilot-data').textContent);
    document.querySelector('#pilot').append(renderEdition(sample.edition, sample.cover, 'Иллюстрация знака рождения'));
    document.querySelector('#print').addEventListener('click', () => window.print());
  </script>
</body>
</html>
`;
}

async function buildPilot(sample, options) {
  const kind = sample.kind ?? 'money';
  const plan = prepareJournalPlan(kind, sample, sample.partner, sample.portrait);
  if (!plan) throw new Error('В тестовой анкете не удалось определить время рождения.');
  const edition = await generateEdition(plan.items[0], options);
  return previewHtml(edition, `../covers/${plan.sign}-${plan.portrait}.webp`, kind);
}

async function runPilot() {
  const provider = process.env.MARI_JOURNAL_PROVIDER || 'openai';
  const beget = provider === 'beget';
  const apiKey = (beget ? process.env.BEGET_API_KEY : process.env.OPENAI_API_KEY)?.trim();
  if (!apiKey) throw new Error('Ключ не задан. Запусти run-money-pilot.ps1 для скрытого ввода.');
  if (!beget && !/^sk-\S+$/.test(apiKey)) throw new Error('Введённый текст не похож на полный ключ OpenAI. Скопируй секретный ключ целиком.');
  const model = beget ? process.env.BEGET_MODEL?.trim() : process.env.OPENAI_MODEL?.trim() || defaultModel;
  await mkdir(outputDirectory, { recursive: true });
  const requestedSamples = process.argv.includes('--remaining-formats') ? additionalSamples : samples;
  for (const sample of requestedSamples) {
    const file = beget ? `beget-${sample.file}` : sample.file;
    const output = path.join(outputDirectory, file);
    const previous = await readFile(output, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return '';
    });
    if (!previous) {
      await saveStatus({ state: 'generating', file });
      process.stdout.write(`Генерирую ${file}…\n`);
      const html = await buildPilot(sample, { provider, apiKey, model });
      await writeFile(output, html, { encoding: 'utf8', flag: 'wx' });
    }
    process.stdout.write(`Готово: ${output}\n`);
  }
  await saveStatus({ state: 'ready' });
}

if (require.main === module) {
  runPilot().catch(async error => {
    const apiStatus = /^(?:OpenAI|Beget) API returned HTTP (\d{3})(?: \(([a-z0-9_]+)\))?/.exec(error.message);
    const reason = apiStatus ? 'api-response' :
      /format or calculated facts/.test(error.message) ? 'output-validation' :
      /completed|no journal/.test(error.message) ? 'incomplete-output' :
      error.name === 'TimeoutError' ? 'timeout' :
      error instanceof SyntaxError ? 'invalid-json' :
      error.message === 'fetch failed' ? 'network' : 'local';
    await saveStatus({ state: 'failed', reason, ...(apiStatus ? { httpStatus: Number(apiStatus[1]), code: apiStatus[2] } : {}) }).catch(() => {});
    process.stderr.write(`Пробный запуск остановился. ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { buildPilot, samples };
