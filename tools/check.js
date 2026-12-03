// node tools/check.js — checks pricing rules and the Stripe request the checkout function builds.
const assert = require('assert');
const { describe, problem } = require('../catalog.js');
const fn = require('../netlify/functions/checkout.js');

const c = {
  currency: 'usd',
  prices: { original: 55000, allOriginals: 600000, printPostcard: 700, printFull: 3500, stickerSheet: 1000, tattooPack: 1000 },
  paintings: [{ id: '01', title: 'A', sold: false }, { id: '02', title: 'B', sold: true }],
  stickerSheets: [{ id: '1', title: 'S1', paintings: ['01'] }],
};

assert.equal(describe(c, 'print:01:postcard').price, 700);
assert.equal(describe(c, 'print:01:full').price, 3500);
assert.equal(describe(c, 'print:01:huge'), null);
assert.equal(describe(c, 'original:99'), null);
assert.equal(describe(c, 'sticker:1').price, 1000);
assert.equal(describe(c, 'tattoos').price, 1000);
assert.equal(describe(c, 'all-originals').sold, true); // one painting sold -> set unavailable

assert.equal(problem(c, { 'print:01:full': 2, tattoos: 1 }), null);
assert.match(problem(c, {}), /empty/);
assert.match(problem(c, { 'original:02': 1 }), /sold/);
assert.match(problem(c, { 'original:01': 2 }), /one of a kind/);
assert.match(problem(c, { 'print:01:full': 0 }), /quantity/);
assert.match(problem(c, { 'print:01:full': 1.5 }), /quantity/);
assert.match(problem(c, { 'print:01:full': 12 }), /quantity/); // edition of 11
assert.equal(problem(c, { 'print:01:full': 11, 'print:01:postcard': 50 }), null);
assert.match(problem(c, { 'nope:1': 1 }), /no longer available/);
assert.match(problem(c, { 'all-originals': 1 }), /sold/);
assert.match(problem({ ...c, paintings: [c.paintings[0]] }, { 'all-originals': 1, 'original:01': 1 }), /full set/);

// the Stripe form uses catalog prices, never anything from the browser
const real = require('../products.json');
const id = real.paintings[0].id;
const f = fn.stripeForm({ [`print:${id}:full`]: 2, tattoos: 1 }, 'https://example.com');
assert.equal(f.get('line_items[0][price_data][unit_amount]'), String(real.prices.printFull));
assert.equal(f.get('line_items[0][quantity]'), '2');
assert.equal(f.get('line_items[1][price_data][unit_amount]'), String(real.prices.tattooPack));
assert.equal(f.get('line_items[0][price_data][product_data][images][0]'), `https://example.com/img/p${id}-sm.jpg`);
assert.equal(f.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0');
assert.ok(f.getAll('shipping_address_collection[allowed_countries][]').includes('US'));

(async () => {
  delete process.env.STRIPE_SECRET_KEY;
  assert.equal((await fn.handler({ httpMethod: 'GET' })).statusCode, 405);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: '{bad' })).statusCode, 400);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { 'original:01': 3 } }) })).statusCode, 400);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { tattoos: 1 } }) })).statusCode, 503);

  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  let sent;
  global.fetch = async (url, opts) => { sent = { url, opts }; return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/x' }) }; };
  const r = await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { tattoos: 3 } }) });
  assert.equal(r.statusCode, 200);
  assert.equal(JSON.parse(r.body).url, 'https://checkout.stripe.com/c/pay/x');
  assert.equal(sent.url, 'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(sent.opts.headers.Authorization, 'Bearer sk_test_x');
  assert.equal(sent.opts.body.get('line_items[0][quantity]'), '3');

  global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'x' } }) });
  const orig = console.error; console.error = () => {};
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { tattoos: 1 } }) })).statusCode, 502);
  console.error = orig;
  console.log('all checks passed');
})();
