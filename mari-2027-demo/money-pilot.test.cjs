'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { calculatePlanetaryChart, makeMoneyFacts } = require('./planetary-chart.cjs');
const { buildPilot, samples } = require('./money-pilot.cjs');

test('Mars matches the published Swiss Ephemeris / JPL comparison within 0.02 degrees', () => {
  // Swiss Ephemeris documentation, test 3: 288.9700709° at 2016-10-25 00:00 TT.
  // The local time here resolves to 00:00 UTC, about a minute later than the reference TT.
  const chart = calculatePlanetaryChart({ date: '2016-10-25', time: '03:00', city: 'moscow' });
  assert.ok(Math.abs(chart.bodies.find(body => body.id === 'mars').longitude - 288.9700709) < 0.02);
  assert.equal(chart.bodies.length, 10);
  assert.ok(chart.bodies.every(body => body.house >= 1 && body.house <= 12));
});

test('different birth times and places affect the chart, and an ambiguous local time is rejected', () => {
  const original = calculatePlanetaryChart(samples[0]);
  const shifted = calculatePlanetaryChart({ ...samples[0], time: '20:00' });
  const elsewhere = calculatePlanetaryChart({ ...samples[0], city: 'vladivostok' });
  assert.notEqual(original.risingSign, shifted.risingSign);
  assert.notEqual(original.risingSign, elsewhere.risingSign);
  assert.notEqual(original.bodies[1].longitude, shifted.bodies[1].longitude);
  assert.notDeepEqual(makeMoneyFacts(original), makeMoneyFacts(elsewhere));
  assert.equal(calculatePlanetaryChart({ date: '2021-11-07', time: '01:30', city: '5128581' }), null);
});

function fakeOpenAi(sample, { unknownFact = false } = {}) {
  return async (url, request) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(request.headers.Authorization, 'Bearer synthetic-test-key');
    const body = JSON.parse(request.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    assert.ok(!body.input.includes(sample.date) && !body.input.includes(sample.time) && !body.input.includes(sample.city));
    const { sections, facts } = JSON.parse(body.input);
    const startingPoint = facts.find(fact => fact.id === 'ascendant').summary;
    const wording = 'Вспомни недавнюю рабочую задачу и выдели результат, который получилось показать за одну неделю. ';
    return new Response(JSON.stringify({
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
        title: 'Пробный технический выпуск',
        opening: [startingPoint],
        chapters: sections.map(({ title, useOneOf }) => ({
          title,
          basisIds: [useOneOf[0], ...(unknownFact ? ['hallucination'] : [])],
          paragraphs: [wording.repeat(4), wording.repeat(4), wording.repeat(4)],
        })),
        closingThought: 'Посмотри, что помогло закончить одно дело.',
      }) }] }],
    }));
  };
}

test('two fictional forms produce different input and preview, without sending the forms', async () => {
  const html = await Promise.all(samples.map(sample => buildPilot(sample, {
    apiKey: 'synthetic-test-key', model: 'test-model', fetchImpl: fakeOpenAi(sample),
  })));
  assert.match(html[0], /covers\/aries-woman\.webp/);
  assert.match(html[1], /covers\/scorpio-man\.webp/);
  assert.match(html[0], /Асцендент в знаке Овен/);
  assert.match(html[1], /Асцендент в знаке Рак/);
  assert.notEqual(html[0], html[1]);
});

test('model output that references an invented chart fact is rejected', async () => {
  await assert.rejects(buildPilot(samples[0], {
    apiKey: 'synthetic-test-key', model: 'test-model', fetchImpl: fakeOpenAi(samples[0], { unknownFact: true }),
  }), /calculated facts/);
});
