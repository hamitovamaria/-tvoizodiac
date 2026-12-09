const launchPrices = {
  compatibility: 890,
  money: 790,
  year: 990,
  bundle: 1990,
};
const standardPrices = {
  compatibility: 1500,
  money: 1300,
  year: 1700,
  bundle: 3200,
};

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
});
const individualJournals = ['compatibility', 'money', 'year'];
const separatePrice = prices => individualJournals.reduce((total, key) => total + prices[key], 0);

if (typeof module !== 'undefined') module.exports = { launchPrices, standardPrices };

for (const block of typeof document === 'undefined' ? [] : document.querySelectorAll('[data-price]')) {
  const key = block.dataset.price;
  const launch = launchPrices[key];
  block.querySelector('strong').textContent = rubles.format(launch);
  block.querySelector('s').textContent = rubles.format(standardPrices[key]);
  if (key === 'bundle') {
    const launchTotal = separatePrice(launchPrices);
    const standardTotal = separatePrice(standardPrices);
    block.querySelector('.price-saving').textContent = `На запуске по отдельности — ${rubles.format(launchTotal)}. Экономия — ${rubles.format(launchTotal - launch)}.`;
    block.querySelector('.standard-saving').textContent = `После акции по отдельности — ${rubles.format(standardTotal)}. Экономия — ${rubles.format(standardTotal - standardPrices.bundle)}.`;
  }
}
