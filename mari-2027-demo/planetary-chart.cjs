'use strict';

const astro = require('astronomy-engine');
const { resolveBirth, risingLongitude } = require('./natal.js');

const signs = ['Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева', 'Весы', 'Скорпион', 'Стрелец', 'Козерог', 'Водолей', 'Рыбы'];
const planets = [
  ['Sun', 'Солнце'], ['Moon', 'Луна'], ['Mercury', 'Меркурий'], ['Venus', 'Венера'],
  ['Mars', 'Марс'], ['Jupiter', 'Юпитер'], ['Saturn', 'Сатурн'], ['Uranus', 'Уран'],
  ['Neptune', 'Нептун'], ['Pluto', 'Плутон'],
];
const aspects = [
  [0, 'соединение', 6], [60, 'секстиль', 4], [90, 'квадратура', 6],
  [120, 'трин', 6], [180, 'оппозиция', 6],
];
const wrap = (number, cycle) => ((number % cycle) + cycle) % cycle;
const signIndex = longitude => Math.floor(wrap(longitude, 360) / 30);
const longitudeOf = (id, utc) => id === 'Sun' ? astro.SunPosition(utc).elon :
  id === 'Moon' ? astro.EclipticGeoMoon(utc).lon : astro.Ecliptic(astro.GeoVector(astro.Body[id], utc, true)).elon;

function aspectBetween(first, second) {
  const difference = Math.abs(first.longitude - second.longitude);
  const separation = Math.min(difference, 360 - difference);
  const aspect = aspects.find(([angle, , orb]) => Math.abs(separation - angle) <= orb);
  return aspect ? { first, second, name: aspect[1], orb: Math.abs(separation - aspect[0]) } : null;
}

function calculatePlanetaryChart(input) {
  if (!input || typeof input.date !== 'string' || typeof input.time !== 'string' || typeof input.city !== 'string') return null;
  const { date, time, city } = input;
  const birth = resolveBirth(date, time, city);
  if (!birth) return null;
  const utc = astro.MakeTime(new Date(birth.instant));
  const northPole = astro.RotateVector(astro.Rotation_EQD_ECT(utc), new astro.Vector(0, 0, 1, utc));
  const obliquity = Math.atan2(Math.hypot(northPole.x, northPole.y), northPole.z) * 180 / Math.PI;
  const ascendant = risingLongitude(astro.SiderealTime(utc) * 15 + birth.city.longitude, birth.city.latitude, obliquity);
  const risingSign = signIndex(ascendant);
  const bodies = planets.map(([id, name]) => {
    const longitude = longitudeOf(id, utc);
    const sign = signIndex(longitude);
    return { id: id.toLowerCase(), name, longitude, sign, house: wrap(sign - risingSign, 12) + 1 };
  });
  const relations = [];
  for (const [index, first] of bodies.entries()) {
    for (const second of bodies.slice(index + 1)) {
      const aspect = aspectBetween(first, second);
      if (aspect) relations.push(aspect);
    }
  }
  return { ascendant, risingSign, bodies, relations };
}

function makeMoneyFacts(chart) {
  const { risingSign, bodies, relations } = chart;
  const focusHouses = [2, 6, 8, 10, 11];
  return [
    { id: 'ascendant', summary: `Асцендент в знаке ${signs[risingSign]}.` },
    ...focusHouses.map(house => ({
      id: `house-${house}`,
      summary: `Дом ${house} в знаке ${signs[(risingSign + house - 1) % 12]} (система целых знаков).`,
    })),
    ...bodies.map(body => ({
      id: body.id, summary: `${body.name} в знаке ${signs[body.sign]}, дом ${body.house}.`,
    })),
    ...relations.toSorted((a, b) => a.orb - b.orb).slice(0, 8).map(({ first, second, name, orb }) => ({
      id: `aspect-${first.id}-${second.id}`,
      summary: `${first.name} и ${second.name}: ${name}, отклонение ${orb.toFixed(1)}°.`,
    })),
  ];
}

const pairBodies = new Set(['sun', 'moon', 'mercury', 'venus', 'mars', 'saturn']);

function makePairFacts(first, second) {
  const people = [first, second];
  const facts = people.flatMap(({ risingSign, bodies }, index) => {
    const person = index + 1;
    return [
      { id: `p${person}-ascendant`, summary: `Карта ${person}: Асцендент в знаке ${signs[risingSign]}.` },
      ...[4, 5, 7, 8, 11].map(house => ({
        id: `p${person}-house-${house}`,
        summary: `Карта ${person}: дом ${house} в знаке ${signs[(risingSign + house - 1) % 12]}.`,
      })),
      ...bodies.filter(body => pairBodies.has(body.id)).map(body => ({
        id: `p${person}-${body.id}`,
        summary: `Карта ${person}: ${body.name} в знаке ${signs[body.sign]}, дом ${body.house}.`,
      })),
    ];
  });
  const crossAspects = first.bodies.filter(body => pairBodies.has(body.id)).flatMap(own =>
    second.bodies.filter(body => pairBodies.has(body.id)).map(partner => aspectBetween(own, partner)).filter(Boolean));
  return facts.concat(crossAspects.toSorted((a, b) => a.orb - b.orb).slice(0, 10).map(({ first, second, name, orb }) => ({
    id: `cross-${first.id}-${second.id}`,
    summary: `${first.name} (карта 1) и ${second.name} (карта 2): ${name}, отклонение ${orb.toFixed(1)}°.`,
  })));
}

const forecastYear = 2027;
const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const monthFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
let forecastSamples;

function annualSky() {
  return forecastSamples ??= monthNames.map((_, month) => {
    const days = new Date(Date.UTC(forecastYear, month + 1, 0)).getUTCDate();
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(Date.UTC(forecastYear, month, index + 1, 12));
      const instant = astro.MakeTime(date);
      return {
        date,
        bodies: planets.filter(([id]) => ['Mars', 'Jupiter', 'Saturn'].includes(id))
          .map(([id, name]) => ({ id, name, longitude: longitudeOf(id, instant) })),
      };
    });
  });
}

function makeYearFacts(chart) {
  const natal = chart.bodies.filter(body => ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(body.id));
  const used = new Set();
  const monthly = annualSky().map((days, index) => {
    const candidates = new Map();
    for (const { date, bodies } of days) {
      for (const transit of bodies) {
        for (const target of natal) {
          const aspect = aspectBetween(transit, target);
          if (!aspect) continue;
          const key = `${transit.id}-${target.id}-${aspect.name}`;
          const current = candidates.get(key);
          if (!current || aspect.orb < current.aspect.orb) candidates.set(key, { key, date, aspect, transit });
        }
      }
    }
    const sorted = [...candidates.values()].toSorted((a, b) => a.aspect.orb - b.aspect.orb);
    const best = sorted.find(item => !used.has(item.key) && item.aspect.orb <= 2) ?? sorted[0];
    if (best) used.add(best.key);
    const sample = best ?? { date: days[14].date, transit: days[14].bodies[0] };
    const { date, transit, aspect } = sample;
    const sign = signIndex(transit.longitude);
    const house = wrap(sign - chart.risingSign, 12) + 1;
    return {
      id: `month-${index + 1}`,
      summary: `${monthNames[index]} 2027. Контрольный расчёт на ${monthFormat.format(date)} (UTC): транзитный ${transit.name} в знаке ${signs[sign]}, дом ${house}.` +
        (aspect ? ` Натальная точка — ${aspect.second.name}. Аспект — ${aspect.name}, отклонение ${aspect.orb.toFixed(1)}°.` : ''),
    };
  });
  return [...makeMoneyFacts(chart), ...monthly];
}

module.exports = { calculatePlanetaryChart, makeMoneyFacts, makePairFacts, makeYearFacts, monthNames };
