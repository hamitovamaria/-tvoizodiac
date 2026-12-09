'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareJournalPlan, generateEdition } = require('./journal-generation.cjs');
const { samples } = require('./money-pilot.cjs');

const samplePlan = () => prepareJournalPlan('bundle', samples[0], samples[1], 'woman');

function fakeResponse({ missingSecond = false } = {}) {
  return async (_, request) => {
    const { input, store } = JSON.parse(request.body);
    assert.equal(store, false);
    for (const sample of samples) {
      for (const value of [sample.date, sample.time, sample.city]) assert.ok(!input.includes(value));
    }
    const { sections, facts } = JSON.parse(input);
    const paragraph = 'Проверь, как этот показатель соотносится с реальным эпизодом, и запиши один вопрос к нему. '.repeat(4);
    const journal = {
      title: 'Тестовый журнал',
      opening: ['Символическая трактовка.'],
      chapters: sections.map(({ title, useOneOf }) => ({
        title,
        paragraphs: [paragraph, paragraph, paragraph],
        basisIds: [useOneOf[0], ...(useOneOf[0].startsWith('p1-') && !missingSecond ? ['p2-ascendant'] : [])],
      })),
      closingThought: 'Вернись к записям в конце недели.',
    };
    assert.ok(journal.chapters.every(chapter => chapter.basisIds.every(id => facts.some(fact => fact.id === id))));
    return new Response(JSON.stringify({
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(journal) }] }],
    }));
  };
}

test('bundle builds separate plans and renders eight, nine and twelve-month journal content', async () => {
  const { items, sign } = samplePlan();
  assert.equal(sign, 'aries');
  assert.deepEqual(items.map(item => item.kind), ['compatibility', 'money', 'year']);
  const editions = await Promise.all(items.map(item => generateEdition(item, { apiKey: 'fixture', model: 'fixture', fetchImpl: fakeResponse() })));
  assert.deepEqual(editions.map(edition => edition.chapters.length), [9, 8, 4]);
  assert.match(editions[0].chapters[0].note, /Карта 1.*Карта 2/);
  assert.equal(editions[2].calendar.length, 12);
  assert.match(editions[2].calendar[11].label, /Декабрь 2027.*декабря/);
  assert.ok(items[0].facts.some(({ id }) => id.startsWith('cross-')));
  const differentYear = prepareJournalPlan('year', samples[1], null, 'man').items[0];
  assert.notDeepEqual(items[2].facts.filter(({ id }) => id.startsWith('month-')),
    differentYear.facts.filter(({ id }) => id.startsWith('month-')));
});

test('compatibility output citing only the reader’s chart is rejected', async () => {
  await assert.rejects(generateEdition(samplePlan().items[0], {
    apiKey: 'fixture', model: 'fixture', fetchImpl: fakeResponse({ missingSecond: true }),
  }), /calculated facts/);
});
