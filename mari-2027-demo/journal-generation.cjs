'use strict';

const { calculatePlanetaryChart, makeMoneyFacts, makePairFacts, makeYearFacts } = require('./planetary-chart.cjs');
const { generateJournal } = require('./journal-openai.cjs');
const { astrologyCopy } = require('./texts.js');

const defaultModel = 'gpt-6.2-sol';
const productKinds = {
  compatibility: ['compatibility'],
  money: ['money'],
  year: ['year'],
  bundle: ['compatibility', 'money', 'year'],
};

function prepareJournalPlan(type, birth, partnerBirth, portrait) {
  if (typeof type !== 'string' || !Object.hasOwn(productKinds, type)) return null;
  const kinds = productKinds[type];
  const natal = calculatePlanetaryChart(birth);
  const partner = kinds.includes('compatibility') ? calculatePlanetaryChart(partnerBirth) : null;
  if (!natal || (kinds.includes('compatibility') && !partner)) return null;
  const facts = {
    compatibility: () => makePairFacts(natal, partner),
    money: () => makeMoneyFacts(natal),
    year: () => makeYearFacts(natal),
  };
  const sign = Object.keys(astrologyCopy)[natal.bodies[0].sign];
  return {
    sign,
    sunName: astrologyCopy[sign][0],
    portrait: portrait === 'man' ? 'man' : 'woman',
    items: kinds.map(kind => ({ kind, facts: facts[kind]() })),
  };
}

async function generateEdition({ kind, facts }, options) {
  const journal = await generateJournal(kind, facts, options);
  const factsById = new Map(facts.map(fact => [fact.id, fact.summary]));
  const chapters = journal.chapters.map(({ title, paragraphs, basisIds }) => ({
    title, paragraphs, note: basisIds.map(id => factsById.get(id)).join(' '),
  }));
  const edition = {
    title: journal.title,
    basis: 'Тропический зодиак · Целые знаки · Натальный разбор',
    opening: journal.opening.join(' '),
    chapterNavigation: kind,
    chapters: kind === 'year' ? chapters.slice(0, 4) : chapters,
    closing: journal.closingThought,
  };
  if (kind === 'year') edition.calendar = chapters.slice(4).map(({ note, ...chapter }) => ({ ...chapter, label: note }));
  return edition;
}

module.exports = { defaultModel, prepareJournalPlan, generateEdition };
