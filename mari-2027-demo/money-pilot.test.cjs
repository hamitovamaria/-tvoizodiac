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

function fakeJournalResponse(sample, { unknownFact = false, beget = false } = {}) {
  return async (url, request) => {
    assert.equal(url, beget ? 'https://api-llm.beget.com/v1/chat/completions' : 'https://api.openai.com/v1/responses');
    assert.equal(request.headers.Authorization, 'Bearer synthetic-test-key');
    const body = JSON.parse(request.body);
    if (beget) {
      assert.equal(body.max_tokens, 12000);
      assert.match(body.messages[0].content, /basisIds/);
    } else {
      assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
    }
    const input = beget ? body.messages[1].content : body.input;
    assert.ok(!input.includes(sample.date) && !input.includes(sample.time) && !input.includes(sample.city));
    const { sections, facts } = JSON.parse(input);
    const startingPoint = facts.find(fact => fact.id === 'ascendant').summary;
    const wording = 'Вспомни недавнюю рабочую задачу и выдели результат, который получилось показать за одну неделю. ';
    const text = JSON.stringify({
        title: 'Пробный технический выпуск',
        opening: [startingPoint],
        chapters: sections.map(({ title, useOneOf }) => ({
          title,
          basisIds: [useOneOf[0], ...(unknownFact ? ['hallucination'] : [])],
          paragraphs: [wording.repeat(4), wording.repeat(4), wording.repeat(4)],
        })),
        closingThought: 'Посмотри, что помогло закончить одно дело.',
    });
    const response = beget ? { choices: [{ finish_reason: 'stop', message: { content: text } }] } :
      { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
    return new Response(JSON.stringify(response));
  };
}

test('two fictional forms produce different input and preview, without sending the forms', async () => {
  const html = await Promise.all(samples.map(sample => buildPilot(sample, {
    apiKey: 'synthetic-test-key', model: 'test-model', fetchImpl: fakeJournalResponse(sample),
  })));
  assert.match(html[0], /covers\/aries-woman\.webp/);
  assert.match(html[1], /covers\/scorpio-man\.webp/);
  assert.match(html[0], /Асцендент в знаке Овен/);
  assert.match(html[1], /Асцендент в знаке Рак/);
  assert.notEqual(html[0], html[1]);
});

test('model output that references an invented chart fact is rejected', async () => {
  await assert.rejects(buildPilot(samples[0], {
    apiKey: 'synthetic-test-key', model: 'test-model', fetchImpl: fakeJournalResponse(samples[0], { unknownFact: true }),
  }), /calculated facts/);
});

test('Beget uses calculated facts and renders a journal from its completion', async () => {
  const sample = samples[0];
  const html = await buildPilot(sample, {
    provider: 'beget', apiKey: 'synthetic-test-key', model: 'test-model',
    fetchImpl: fakeJournalResponse(sample, { beget: true }),
  });
  assert.match(html, /Асцендент в знаке Овен/);
});
