// Leave empty until the HTTPS order server is deployed and verified.
const orderServerOrigin = '';

if (orderServerOrigin) {
  const checkout = new URL(orderServerOrigin);
  if (checkout.protocol === 'https:' && checkout.pathname === '/' && !checkout.search &&
      !checkout.hash && !checkout.username && !checkout.password && checkout.origin !== location.origin) {
    const journal = new URL('/journal.html', checkout);
    journal.search = location.search;
    journal.hash = location.hash;
    location.replace(journal.href);
  }
}
