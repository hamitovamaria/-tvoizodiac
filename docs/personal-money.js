const birth = new URLSearchParams(location.hash.slice(1));
const date = birth.get('date') ?? '';
const time = birth.get('time') ?? '';
const city = birth.get('city') ?? '';
const chart = calculateNatal(date, time, city);

if (chart) {
  const displayDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
  document.querySelector('#birth-summary').textContent = `${displayDate} · ${time} · ${chart.city}`;
  document.querySelector('#personal-content').replaceChildren(...renderOrderEditions({
    type: 'money', chart, date, portrait: birth.get('portrait'),
  }));
  document.querySelector('#print-personal').addEventListener('click', () => window.print());
  document.querySelector('#personal-journal').hidden = false;
} else {
  document.querySelector('#journal-error').hidden = false;
}
