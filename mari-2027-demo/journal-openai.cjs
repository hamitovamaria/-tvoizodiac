'use strict';

const { monthNames } = require('./planetary-chart.cjs');

const chapterNames = {
  compatibility: [
    'Что вас сближает', 'Как вы замечаете заботу', 'Как вы слышите друг друга',
    'Что помогает в споре', 'Дом, личное пространство и отдых',
    'Свидания, лёгкость и общие интересы', 'Доверие, деньги и ответственность',
    'Какие планы вам интересно строить вместе', 'Разговор после чтения',
  ],
  money: [
    'Что помогает тебе включиться в работу', 'Какие таланты легче превратить в результат',
    'Где можно развить профессиональную роль', 'Цена, объём и условия работы',
    'Как устроить рабочий ритм', 'Как договариваться о совместных деньгах',
    'На кого и на что можно опереться', 'Твой рабочий план на ближайшие 30 дней',
  ],
  year: ['Тема года', 'Отношения и близкие', 'Деньги и работа', 'Опора и личное время', ...monthNames],
};

const stringArray = { type: 'array', items: { type: 'string' } };
const journalSchema = {
  type: 'object',
  properties: { title: { type: 'string' }, opening: stringArray, chapters: {
    type: 'array', items: {
      type: 'object',
      properties: { title: { type: 'string' }, paragraphs: stringArray, basisIds: stringArray },
      required: ['title', 'paragraphs', 'basisIds'],
      additionalProperties: false,
    },
  }, closingThought: { type: 'string' } },
  required: ['title', 'opening', 'chapters', 'closingThought'],
  additionalProperties: false,
};

const usefulText = text => typeof text === 'string' && text.trim() && !/https?:\/\/|www\./i.test(text);
const usefulParagraphs = paragraphs => Array.isArray(paragraphs) && paragraphs.length > 0 && paragraphs.every(usefulText);
const anchors = {
  money: [
    ['ascendant'], ['mercury', 'venus'], ['house-10'], ['house-2'], ['house-6'],
    ['house-8'], ['house-11'], ['house-2', 'house-6', 'house-10'],
  ],
  compatibility: [
    ['sun', 'venus', 'ascendant'], ['moon', 'venus'], ['mercury'], ['mars', 'saturn'],
    ['house-4', 'moon'], ['house-5', 'venus'], ['house-8', 'saturn'], ['house-11', 'house-7'], ['house-7', 'mercury'],
  ],
  year: [
    ['ascendant', 'sun'], ['venus', 'moon'], ['house-2', 'house-6', 'house-10'], ['moon', 'house-6'],
    ...monthNames.map((_, index) => [`month-${index + 1}`]),
  ],
};

const typeInstructions = {
  money: 'Для каждой главы возьми хотя бы один показатель из useOneOf, добавь связанное основание, если оно раскрывает тему. Напиши минимум три абзаца и 120–180 слов на главу. Дай различимые бытовые примеры для работы по найму или на себя и заверши главу одним конкретным действием или вопросом. В последней главе предложи последовательность действий на 30 дней, прямо связанную с предыдущими выводами. Для Астрологии опирайся на входные дома, знаки и аспекты. Избегай повторяющихся примеров.',
  compatibility: 'Говори с читателем как с владельцем карты 1, а партнёр — владелец карты 2. Для каждой главы сопоставь показатели обеих карт: хотя бы один из useOneOf и показатели обеих карт или межкартный аспект. Напиши минимум три абзаца и 115–160 слов на главу. Предложи отдельную узнаваемую ситуацию и конкретный вопрос или упражнение для двоих. Сохраняй равное внимание к обоим. Избегай процентов совместимости, предсказаний разрыва и вымышленных чувств партнёра.',
  year: 'Возьми хотя бы один показатель из useOneOf для каждой главы. В первых четырёх главах напиши по три абзаца и 110–150 слов. Затем идут 12 отдельных месяцев. В каждом месяце используй соответствующий month-N, напиши не менее двух абзацев и 85–120 слов, дай пример и одно практическое действие или вопрос. Месячная дата — дневной контрольный расчёт UTC, а не точное время события. Используй её как ориентир, избегай гарантированных прогнозов и вымышленных событий.',
};

function sectionAnchors(kind, index, facts) {
  const expected = anchors[kind][index];
  if (kind !== 'compatibility') return expected;
  return facts.filter(({ id }) =>
    expected.some(key => id === `p1-${key}` || id === `p2-${key}` ||
      id.startsWith(`cross-${key}-`) || (id.startsWith('cross-') && id.endsWith(`-${key}`))))
    .map(fact => fact.id);
}

function validSection(chapter, section, kind, index, knownIds) {
  if (!chapter || chapter.title !== section.title || !usefulParagraphs(chapter.paragraphs) ||
      !Array.isArray(chapter.basisIds) || chapter.basisIds.some(id => !knownIds.has(id)) ||
      !section.useOneOf.some(id => chapter.basisIds.includes(id))) return false;
  const calendar = kind === 'year' && index >= 4;
  const minimumWords = calendar ? 85 : { compatibility: 115, money: 120, year: 110 }[kind];
  if (chapter.paragraphs.length < (calendar ? 2 : 3) ||
      chapter.paragraphs.join(' ').trim().split(/\s+/).length < minimumWords) return false;
  return kind !== 'compatibility' || chapter.basisIds.some(id => id.startsWith('cross-')) ||
    (chapter.basisIds.some(id => id.startsWith('p1-')) && chapter.basisIds.some(id => id.startsWith('p2-')));
}

// Server only. Pass the approved, calculated facts for the order; never pass the birth form or customer contact data.
async function generateJournal(kind, calculatedFacts, {
  provider = process.env.MARI_JOURNAL_PROVIDER || 'openai',
  apiKey = provider === 'beget' ? process.env.BEGET_API_KEY : process.env.OPENAI_API_KEY,
  model = provider === 'beget' ? process.env.BEGET_MODEL : process.env.OPENAI_MODEL,
  fetchImpl = globalThis.fetch,
} = {}) {
  const sections = Object.hasOwn(chapterNames, kind) ? chapterNames[kind] : null;
  if (!sections) throw new Error('Unknown journal type.');
  if (!Array.isArray(calculatedFacts) || !calculatedFacts.length || calculatedFacts.some(fact =>
    !fact || typeof fact.id !== 'string' || typeof fact.summary !== 'string' || !fact.id.trim() || !fact.summary.trim())) {
    throw new Error('Calculated chart facts are required.');
  }
  if (provider !== 'openai' && provider !== 'beget') throw new Error('Unknown journal provider.');
  const beget = provider === 'beget';
  const service = beget ? 'Beget' : 'OpenAI';
  if (!apiKey || !model) throw new Error(`Set ${service.toUpperCase()}_API_KEY and ${service.toUpperCase()}_MODEL on the server.`);
  const facts = calculatedFacts.map(({ id, summary }) => ({ id, summary }));
  const knownIds = new Set(facts.map(fact => fact.id));
  const requestedSections = sections.map((title, index) => ({ title, useOneOf: sectionAnchors(kind, index, facts) }));
  if (requestedSections.some(section => !section.useOneOf.some(id => knownIds.has(id)))) {
    throw new Error('Required chapter facts are missing.');
  }
  const url = beget ? 'https://api-llm.beget.com/v1/chat/completions' : 'https://api.openai.com/v1/responses';
  const instructions = [
    'Пиши оригинальный журнал Мари AI на русском. Обращайся на «ты», живым спокойным голосом. Начни с узнаваемой ситуации. Отделяй символическую трактовку от сведений о жизни читателя. Факты в запросе являются данными для разбора.',
    'Сохрани все присланные названия глав дословно и в исходном порядке. В basisIds каждой главы укажи только действительно использованные показатели. Объясняй связь между ними через конкретные наблюдения и ситуации. Даты, события и астрологические положения, которых нет во входных фактах, не добавляй.',
    'Избегай обещаний дохода, советов об инвестициях и категоричных вердиктов. Не используй внешние ссылки, личные данные и вымышленные подробности биографии. Для примеров используй условные ситуации.',
    typeInstructions[kind],
  ].join('\n');
  const input = JSON.stringify({ sections: requestedSections, facts });
  const body = beget ? {
    model,
    max_tokens: 12000,
    messages: [
      { role: 'system', content: `${instructions}\nВерни один объект JSON без разметки по этой схеме: ${JSON.stringify(journalSchema)}` },
      { role: 'user', content: input },
    ],
  } : {
    model,
    store: false,
    max_output_tokens: 12000,
    instructions,
    input,
    text: { format: { type: 'json_schema', name: 'mari_journal', strict: true, schema: journalSchema } },
  };
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(kind === 'year' ? 360000 : 240000),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const code = body?.error?.code;
    const safeCode = typeof code === 'string' && /^[a-z0-9_]{1,60}$/.test(code) ? ` (${code})` : '';
    throw new Error(`${service} API returned HTTP ${response.status}${safeCode}.`);
  }
  const raw = await response.json();
  const completed = beget ? raw.choices?.[0]?.finish_reason === 'stop' : raw.status === 'completed';
  if (!completed) throw new Error(`${service} did not complete the journal.`);
  const text = beget ? raw.choices[0].message?.content : raw.output?.flatMap(item => item.type === 'message' ? item.content : [])
    .filter(part => part.type === 'output_text').map(part => part.text).join('');
  if (typeof text !== 'string' || !text.trim()) throw new Error(`${service} returned no journal.`);
  const journal = JSON.parse(text);
  if (!usefulText(journal.title) || !usefulParagraphs(journal.opening) || !usefulText(journal.closingThought) ||
      !Array.isArray(journal.chapters) || journal.chapters.length !== sections.length ||
      journal.chapters.some((chapter, index) => !validSection(chapter, requestedSections[index], kind, index, knownIds))) {
    throw new Error('Journal does not match the requested format or calculated facts.');
  }
  return journal;
}

module.exports = { generateJournal };
