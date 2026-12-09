'use strict';

const { execFile } = require('node:child_process');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const { promisify } = require('node:util');

const run = promisify(execFile);

async function renderJournalPdf(editions, executable = process.env.MARI_CHROMIUM_PATH) {
  if (!executable) throw new Error('Set MARI_CHROMIUM_PATH to a Chromium executable.');
  const root = process.env.MARI_PDF_TEMP_DIR || tmpdir();
  await mkdir(root, { recursive: true, mode: 0o700 });
  const directory = await mkdtemp(join(root, 'mari-pdf-'));
  try {
    const pdf = join(directory, 'journal.pdf');
    const html = join(directory, 'journal.html');
    const base = pathToFileURL(__dirname + sep).href;
    const data = JSON.stringify(editions).replaceAll('<', '\\u003c');
    await writeFile(html, `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file: 'unsafe-inline'; style-src file: 'unsafe-inline'; img-src file:; base-uri file:">
  <base href="${base}">
  <title>Персональный журнал Мари AI</title>
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="journal.css">
  <style>
    @page {
      size: A4; margin: 16mm 17mm 18mm; background: white;
      @bottom-right { content: counter(page); color: #65472d; font: 10pt system-ui, sans-serif; }
    }
    @media print {
      html, body { background: white !important; color-scheme: light; }
      .edition-preview .edition-print { display: none; }
      body:has(.edition-preview) { font-size: 13pt; line-height: 1.6; }
      .edition-cover { height: 110mm; }
      .edition-body { padding-inline: 0; }
      .edition-body > .edition-chapter:not(.edition-calendar),
      .edition-calendar .edition-month { break-before: page; break-inside: auto; padding-top: 0; margin-top: 0; }
      .edition-calendar { border: 0; padding: 0; margin: 0; }
      .edition-calendar > h4 { display: none; }
      .edition-chapter h4, .edition-month h5 { font-size: 22pt; }
      .edition-chapter p, .edition-month p { orphans: 3; widows: 3; }
    }
  </style>
</head>
<body>
  <main>
    <section class="edition-preview" id="journal"></section>
  </main>
  <script id="journal-data" type="application/json">${data}</script>
  <script src="texts.js"></script>
  <script src="app.js"></script>
  <script src="journal-editions.js"></script>
  <script src="edition-view.js"></script>
  <script>
    const order = JSON.parse(document.getElementById('journal-data').textContent);
    document.getElementById('journal').append(...renderOrderEditions(order));
  </script>
</body>
</html>`, 'utf8');
    await run(executable, [
      '--headless', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--no-default-browser-check', '--no-pdf-header-footer', `--user-data-dir=${join(directory, 'profile')}`,
      `--print-to-pdf=${pdf}`, pathToFileURL(html).href,
    ], { timeout: 35000, windowsHide: true });
    const result = await readFile(pdf);
    if (result.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Chromium did not return a PDF.');
    return result;
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}

module.exports = { renderJournalPdf };
