const countryNames = new Intl.DisplayNames(['ru'], { type: 'region' });
const foldCityName = name => name.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[\s\p{Pd}]+/gu, ' ').trim();
let searchableCities;

function findWorldCity(id) {
  const row = worldCities.find(city => String(city[0]) === id);
  if (!row) return undefined;
  const [, name, country, , latitude, longitude, zone] = row;
  return { name: `${name}, ${countryNames.of(country)}`, latitude, longitude, zone };
}

function findCitySuggestions(value) {
  const [query, qualifier = ''] = value.split(',').map(foldCityName);
  if (query.length < 2) return [];
  searchableCities ??= worldCities.map(row => {
    const [, name, country, region, , , , aliases] = row;
    const place = worldRegions[`${country}.${region}`];
    const countryName = countryNames.of(country);
    return {
      id: row[0],
      description: [place && foldCityName(place) !== foldCityName(name) ? place : '', countryName].filter(Boolean).join(', '),
      qualifier: [country, countryName, place ?? ''].map(foldCityName),
      terms: [name, ...aliases].map(label => [foldCityName(label), label]),
    };
  });
  const exact = [];
  const prefixes = [];
  for (const city of searchableCities) {
    if (qualifier && !city.qualifier.some(name => name.startsWith(qualifier))) continue;
    const matches = city.terms.filter(([name]) => name.startsWith(query));
    if (!matches.length) continue;
    const fullMatch = matches.find(([name]) => name === query);
    const [, label] = fullMatch ?? matches[0];
    const results = fullMatch ? exact : prefixes;
    if (results.length < 8) results.push({ ...city, label });
    if (exact.length === 8) break;
  }
  return [...exact, ...prefixes].slice(0, 8);
}

function connectCitySearch(input, selected) {
  const list = document.getElementById(input.getAttribute('aria-controls'));
  const status = input.parentElement.querySelector('.city-status');
  let choices = [];
  let active = -1;

  function close() {
    active = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function setActive(index) {
    active = index;
    [...list.children].forEach((option, position) => {
      option.setAttribute('aria-selected', String(position === index));
    });
    input.setAttribute('aria-activedescendant', list.children[index].id);
    list.children[index].scrollIntoView({ block: 'nearest' });
  }

  function choose(index) {
    const city = choices[index];
    if (!city) return;
    input.value = `${city.label}, ${city.description}`;
    selected.value = String(city.id);
    input.setCustomValidity('');
    status.textContent = '';
    close();
  }

  function search() {
    choices = findCitySuggestions(input.value);
    list.replaceChildren();
    close();
    for (const [index, city] of choices.entries()) {
      const option = document.createElement('div');
      option.id = `${input.id}-option-${index}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      const name = document.createElement('strong');
      name.textContent = city.label;
      const place = document.createElement('span');
      place.textContent = city.description;
      option.append(name, place);
      option.addEventListener('pointerdown', event => event.preventDefault());
      option.addEventListener('click', () => choose(index));
      list.append(option);
    }
    if (choices.length) {
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      status.textContent = '';
    } else {
      status.textContent = foldCityName(input.value).length >= 2 ? 'В справочнике нет совпадений. Попробуй другое написание.' : '';
    }
  }

  input.addEventListener('input', () => {
    selected.value = '';
    input.setCustomValidity(input.value ? 'Выбери город из подсказок.' : '');
    search();
  });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (list.hidden && !selected.value) search();
      if (list.hidden) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(active === -1 && step === -1 ? choices.length - 1 : (active + step + choices.length) % choices.length);
    } else if (event.key === 'Enter' && !list.hidden && active >= 0) {
      event.preventDefault();
      choose(active);
    }
  });

  return () => {
    input.value = selected.value = '';
    input.setCustomValidity('');
    status.textContent = '';
    close();
  };
}
