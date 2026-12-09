const forecastYear = 2027;
const transitions = [
  [120, 'aquarius'], [219, 'pisces'], [321, 'aries'], [420, 'taurus'],
  [521, 'gemini'], [621, 'cancer'], [723, 'leo'], [823, 'virgo'],
  [923, 'libra'], [1023, 'scorpio'], [1122, 'sagittarius'], [1222, 'capricorn'],
];

function getResult(date, signs, years) {
  const [, month, day] = date.split('-').map(Number);
  const monthDay = month * 100 + day;
  const sign = transitions.findLast(([start]) => monthDay >= start)?.[1] ?? 'capricorn';
  const digits = `${day}${month}${forecastYear}`.split('').map(Number);
  const sum = digits.reduce((total, digit) => total + digit, 0);
  const number = (sum - 1) % 9 + 1;
  return { sign, number, signText: signs[sign], yearText: years[number], formula: `${digits.join(' + ')} = ${sum} → ${number}` };
}

function getZodiacCover(sign, portrait) {
  return `covers/${sign}-${portrait === 'man' ? 'man' : 'woman'}.webp`;
}

if (typeof module !== 'undefined') module.exports = { getResult };

if (typeof document !== 'undefined' && document.querySelector('#birth')) {
  const form = document.querySelector('#birth');
  const date = document.querySelector('#date');
  const output = document.querySelector('#result');
  const cover = document.querySelector('#sign-cover');
  const coverSymbol = document.querySelector('#cover-symbol');
  const displayDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const today = new Date();
  date.max = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
  const set = (id, value) => { document.getElementById(id).textContent = value; };
  let selectedDate;
  let selectedPortrait;

  cover.addEventListener('load', () => {
    cover.hidden = false;
    coverSymbol.hidden = true;
  });

  function showResult(value) {
    selectedDate = value;
    date.value = value;
    const result = getResult(value, astrologyCopy, yearCopy);
    const [sign, glyph] = result.signText;
    const portrait = form.elements.portrait.value;
    selectedPortrait = portrait;
    const isCapricorn = result.sign === 'capricorn';
    const journal = journalCopy[result.sign];
    const isMan = portrait === 'man';
    cover.hidden = true;
    coverSymbol.hidden = false;
    coverSymbol.textContent = glyph;
    const coverPath = getZodiacCover(result.sign, portrait);
    if (cover.getAttribute('src') !== coverPath) cover.src = coverPath;
    else if (cover.complete && cover.naturalWidth) {
      cover.hidden = false;
      coverSymbol.hidden = true;
    }

    set('your-sign', `${glyph} ${sign} · ${displayDate.format(new Date(value))} · Личный год ${result.number}`);
    set('theme', isCapricorn ? 'Ты умеешь быть опорой. А кто поддерживает тебя?' : journal.title);
    set('theme-text', isCapricorn
      ? `Возможно, тебе знакомо это чувство: проще сделать ${isMan ? 'самому' : 'самой'}, чем объяснять. Проще промолчать, чем признаться, что ${isMan ? 'устал' : 'устала'}. И даже отдых порой приходится сначала заслужить.`
      : journal.nature);
    set('theme-detail', isCapricorn
      ? `В символике Козерога важна устойчивость. Она появляется и тогда, когда можно на кого-то положиться. Не обязательно всегда быть ${isMan ? 'тем' : 'той'}, на ком всё держится.`
      : journal.detail);
    set('year-number', isCapricorn && result.number === 3 ? '2027-й предлагает тебе другую роль' : `Личный год ${result.number} · ${result.yearText[0]}`);
    set('year-text', result.yearText[1]);
    set('year-example', journal.years[result.number]);
    set('formula', result.formula);
    set('period-label', 'Важный период');
    set('period-title', isCapricorn ? 'Январь — время пересмотреть направление' : journal.periodTitle);
    set('period-date', isCapricorn ? '10 января — 1 апреля 2027' : journal.summer ? 'С конца июля 2027' : 'С 10 января 2027');
    set('period-text', isCapricorn
      ? 'Марс в это время ретрограден: он начинает обратное движение в Деве и возвращается во Льва. В астрологическом прочтении этот период связан с переоценкой планов и того, что побуждает действовать.'
      : journal.period);
    set('january', isCapricorn
      ? 'В работе это может быть поводом вернуться к отложенному проекту, а дома — пересмотреть планы, которые перестали радовать. В обоих случаях можно начать с простого вопроса: чего я хочу теперь?'
      : journal.example);
    set('january-prompt', isCapricorn
      ? 'Ты можешь хотеть большего. Даже если у тебя уже всё неплохо.'
      : journal.thought);
    const teaser = offerCopy[result.sign];
    set('offer-relationships', teaser.relationships);
    set('offer-money', teaser.money);
    set('offer-year', teaser.year);
    set('offer-year-number', `Личный год ${result.number}. ${offerYearCopy[result.number]}`);
    output.hidden = false;
    document.querySelector('#reading-offers').hidden = false;
    document.querySelector('#result-heading').focus();
    output.scrollIntoView();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    showResult(date.value);
  });
  document.querySelector('#example').addEventListener('click', () => {
    if (!form.elements.portrait.value) form.elements.portrait.value = 'woman';
    showResult('1991-12-25');
  });
  document.querySelectorAll('[data-journal]').forEach(button => button.addEventListener('click', () => {
    const details = new URLSearchParams({ date: selectedDate, portrait: selectedPortrait });
    location.href = `journal.html?type=${button.dataset.journal}#${details}`;
  }));
}
