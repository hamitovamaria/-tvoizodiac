const birthCities = {
  moscow: { name: 'Москва', zone: 'Europe/Moscow', latitude: 55.7558, longitude: 37.6176 },
  petersburg: { name: 'Санкт-Петербург', zone: 'Europe/Moscow', latitude: 59.9343, longitude: 30.3351 },
  ekaterinburg: { name: 'Екатеринбург', zone: 'Asia/Yekaterinburg', latitude: 56.8389, longitude: 60.6057 },
  novosibirsk: { name: 'Новосибирск', zone: 'Asia/Novosibirsk', latitude: 55.0084, longitude: 82.9357 },
  vladivostok: { name: 'Владивосток', zone: 'Asia/Vladivostok', latitude: 43.1155, longitude: 131.8855 },
};

const zodiacNames = ['Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева', 'Весы', 'Скорпион', 'Стрелец', 'Козерог', 'Водолей', 'Рыбы'];
const degrees = Math.PI / 180;
const wrap = (number, cycle) => ((number % cycle) + cycle) % cycle;

function birthInstant(date, time, zone) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== `${date}T${time}`) return null;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  function localAsUtc(instant) {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, Number(part.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  }
  const offsets = new Set([-2, 0, 2].map(day => {
    const probe = wall + day * 86400000;
    return localAsUtc(probe) - probe;
  }));
  const matches = [...offsets].map(offset => wall - offset).filter(instant => localAsUtc(instant) === wall);
  return matches.length === 1 ? matches[0] : null;
}

function risingLongitude(siderealDegrees, latitudeDegrees, obliquityDegrees) {
  const theta = siderealDegrees * degrees;
  const latitude = latitudeDegrees * degrees;
  const tilt = obliquityDegrees * degrees;
  // Intersection of the ecliptic with the horizon. Select the eastern crossing.
  const a = Math.cos(latitude) * Math.cos(theta);
  const b = Math.cos(latitude) * Math.sin(theta) * Math.cos(tilt) + Math.sin(latitude) * Math.sin(tilt);
  const crossing = Math.atan2(-a, b);
  const rate = -Math.sin(theta) * Math.cos(crossing) + Math.cos(theta) * Math.cos(tilt) * Math.sin(crossing);
  return wrap((crossing + (rate < 0 ? Math.PI : 0)) / degrees, 360);
}

function resolveBirth(date, time, cityKey) {
  const city = Object.hasOwn(birthCities, cityKey) ? birthCities[cityKey] : lookupBirthCity(cityKey);
  if (!city) return null;
  let instant;
  try {
    instant = birthInstant(date, time, city.zone);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
  if (instant === null) return null;
  return { city, instant };
}

function calculateNatal(date, time, cityKey) {
  const birth = resolveBirth(date, time, cityKey);
  if (!birth) return null;
  const { city, instant } = birth;
  const days = instant / 86400000 - 10957.5;
  const centuries = days / 36525;
  // Mean sidereal time from the Astronomical Almanac, as documented by NOAA.
  const gmst = 280.46061837 + 360.98564736629 * days + 0.0003875 * centuries ** 2 - centuries ** 3 / 38710000;
  const tilt = 23.439291 - 0.0130042 * centuries;
  const ascendant = risingLongitude(wrap(gmst + city.longitude, 360), city.latitude, tilt);
  const risingSign = Math.floor(ascendant / 30);
  return {
    city: city.name, ascendant, risingSign,
    moneySign: wrap(risingSign + 1, 12), careerSign: wrap(risingSign + 9, 12),
    marsHouse: wrap(5 - risingSign, 12) + 1,
  };
}

function lookupBirthCity(cityKey) {
  if (typeof findWorldCity === 'function') return findWorldCity(cityKey);
  if (typeof module === 'undefined') return undefined;
  const row = require('./cities-geonames.js').find(city => String(city[0]) === cityKey);
  if (!row) return undefined;
  const [, name, , , latitude, longitude, zone] = row;
  return { name, latitude, longitude, zone };
}

if (typeof module !== 'undefined') module.exports = { birthCities, birthInstant, risingLongitude, resolveBirth, calculateNatal };
