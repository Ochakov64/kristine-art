// node tools/check.js — checks pricing rules and the Stripe request the checkout function builds.
const assert = require('assert');
const { describe, problem } = require('../catalog.js');
const fn = require('../netlify/functions/checkout.js');
const stock = require('../netlify/functions/stock.js');
const hook = require('../netlify/functions/stripe-webhook.js');

// webhook: only correctly signed, fresh Stripe requests get through
const crypto = require('crypto');
const sign = (body, t, secret = 'whsec_x') => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const now = 1_800_000_000;
assert.ok(hook.verified('{"a":1}', sign('{"a":1}', now), 'whsec_x', now));
assert.ok(!hook.verified('{"a":2}', sign('{"a":1}', now), 'whsec_x', now)); // body changed
assert.ok(!hook.verified('{"a":1}', sign('{"a":1}', now, 'whsec_other'), 'whsec_x', now)); // wrong secret
assert.ok(!hook.verified('{"a":1}', sign('{"a":1}', now - 600), 'whsec_x', now)); // replayed later
assert.ok(!hook.verified('{"a":1}', undefined, 'whsec_x', now));
const mail = hook.orderEmail({ items: [{ name: 'Victoria 01 (postcard, 10 × 15 cm)', quantity: 2, amount: 1600 }, { name: '<b>x</b>', quantity: 1, amount: 50 }], total: 1650, ship: null });
assert.match(mail, /Victoria 01 \(postcard, 10 × 15 cm\) × 2/);
assert.match(mail, /img\/p01-sm\.jpg/); // picture found from the product name
assert.match(mail, /\$16\.50/);
assert.ok(!mail.includes('<b>x</b>')); // names are escaped
const owner = hook.ownerEmail({ items: [{ name: 'Victoria 01 (postcard, 10 × 15 cm)', quantity: 2, amount: 1600 }], total: 1600,
  ship: { name: 'Ann Lee', address: { line1: '1 Main St', city: 'Riga', postal_code: 'LV-1010', country: 'LV' } }, buyer: { name: 'Ann Lee', email: 'ann@example.com' }, paymentIntent: 'pi_123' });
assert.match(owner, /2 ×/); assert.match(owner, /Victoria 01 \(postcard/);
assert.match(owner, /1 Main St<br>LV-1010 Riga<br>Latvia/);
assert.match(owner, /mailto:ann@example\.com/); assert.match(owner, /dashboard\.stripe\.com\/payments\/pi_123/);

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
const sold9 = { ...c, paintings: [{ ...c.paintings[0], printsSold: 9 }] };
assert.match(problem(sold9, { 'print:01:full': 3 }), /enough/);
assert.doesNotMatch(problem(sold9, { 'print:01:full': 3 }), /\b2\b/); // never say how many are left
assert.equal(problem(sold9, { 'print:01:full': 2 }), null);
assert.equal(describe({ ...c, paintings: [{ ...c.paintings[0], printsSold: 11 }] }, 'print:01:full').sold, true);
assert.match(problem({ ...c, paintings: [{ ...c.paintings[0], printsSold: 11 }] }, { 'print:01:full': 1 }), /sold/);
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
assert.equal(f.get(`metadata[print:${id}:full]`), '2'); // stock.js counts this
assert.equal([...f.keys()].filter((x) => x.startsWith('metadata')).length, 1); // tattoos are not counted

(async () => {
  delete process.env.STRIPE_SECRET_KEY;
  assert.equal((await fn.handler({ httpMethod: 'GET' })).statusCode, 405);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: '{bad' })).statusCode, 400);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { 'original:01': 3 } }) })).statusCode, 400);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { tattoos: 1 } }) })).statusCode, 503);

  assert.deepEqual(await stock.printsSold(), {}); // no key yet: nothing sold

  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  // two pages of completed sessions: 01 has sold 6 + 5 = 11 (sold out), 02 has sold 3
  const pages = {
    '': { has_more: true, data: [{ id: 'cs_a', metadata: { [`print:${id}:full`]: '6', 'print:02:full': '3' } }, { id: 'cs_b', metadata: {} }] },
    cs_b: { has_more: false, data: [{ id: 'cs_c', metadata: { [`print:${id}:full`]: '5' } }] },
  };
  let sent;
  global.fetch = async (url, opts = {}) => {
    if (!opts.method) { assert.match(url, /status=complete/); return { ok: true, json: async () => pages[(url.match(/starting_after=(\w+)/) || [])[1] || ''] }; }
    sent = { url, opts }; return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/x' }) };
  };
  assert.deepEqual(await stock.printsSold(), { [id]: 11, '02': 3 });
  const st = await stock.handler();
  assert.equal(st.statusCode, 200);
  assert.deepEqual(JSON.parse(st.body), [id]); // public: only which are sold out, no counts
  assert.match(JSON.parse((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { [`print:${id}:full`]: 1 } }) })).body).error, /sold/);
  assert.match(JSON.parse((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { 'print:02:full': 9 } }) })).body).error, /enough/);
  assert.equal((await fn.handler({ httpMethod: 'POST', body: JSON.stringify({ cart: { 'print:02:full': 8 } }) })).statusCode, 200);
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
  // quiz: the 12 ladies match the paintings, answering fully in character gets you that lady, and random answers spread fairly
const quiz = require('../quiz.js');
const paintings = require('../products.json').paintings.map((p) => p.id);
assert.deepStrictEqual(Object.keys(quiz.LADIES).sort(), paintings);
assert.strictEqual(new Set(Object.values(quiz.LADIES).map((L) => L.traits)).size, 12); // no two ladies share a trait pattern
quiz.TRAITS.forEach((_, t) => assert.strictEqual(quiz.QUESTIONS.filter((q) => q[1] === t).length, 3)); // result() divides by 9
for (const [id, L] of Object.entries(quiz.LADIES)) for (const strength of [3, 2])
  assert.strictEqual(quiz.result(quiz.QUESTIONS.map(([, t, s]) => strength * s * (L.traits[t] === '1' ? 1 : -1))).lady, id);
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const tally = {};
for (let i = 0; i < 60000; i++) { const { lady } = quiz.result(quiz.QUESTIONS.map(() => Math.floor(rnd() * 7) - 3)); tally[lady] = (tally[lady] || 0) + 1; }
const shares = Object.fromEntries(paintings.map((id) => [id, +((tally[id] || 0) / 600).toFixed(1)]));
for (const [id, share] of Object.entries(shares)) assert.ok(share > 4 && share < 13, `quiz: lady ${id} comes up ${share}% of the time`);
console.log('quiz shares (% of random answer sets):', JSON.stringify(shares));
// quiz-taken: only real quiz results with a name and an email get through; both are escaped in Kristine's note
const taken = require('../netlify/functions/quiz-taken.js');
const tr = [0.8, -0.3, 1, 0, -1];
assert.deepStrictEqual(taken.clean({ name: '  Anna ', email: ' anna@example.com ', lady: '11', traits: tr }), { name: 'Anna', email: 'anna@example.com', lady: '11', traits: tr });
assert.strictEqual(taken.clean({ name: 'x'.repeat(99), email: 'a@b.co', lady: '11', traits: tr }).name.length, 40);
for (const bad of [{ name: '', email: 'a@b.co', lady: '11', traits: tr }, { name: 'A', lady: '11', traits: tr }, { name: 'A', email: 'nope', lady: '11', traits: tr },
  { name: 'A', email: 'a@b', lady: '11', traits: tr }, { name: 'A', email: '<a@b.co>', lady: '11', traits: tr }, { name: 'A', email: 'a@b.co', lady: '13', traits: tr },
  { name: 'A', email: 'a@b.co', lady: 'toString', traits: tr }, { name: 'A', email: 'a@b.co', lady: '11', traits: [1, 2, 3, 4, 5] },
  { name: 'A', email: 'a@b.co', lady: '11', traits: ['1', 0, 0, 0, 0] }, { name: 'A', email: 'a@b.co', lady: '11' }])
  assert.strictEqual(taken.clean(bad), null, JSON.stringify(bad));
const note = taken.takerEmail(taken.clean({ name: '<b>Anna</b>', email: 'anna@example.com', lady: '11', traits: tr }));
assert.strictEqual(note.subject, '<b>Anna</b> took the quiz: Gortensia'); // subject is plain text, not HTML
assert.strictEqual(note.reply_to, 'anna@example.com');
assert.ok(note.html.includes('&lt;b&gt;Anna&lt;/b&gt; is Gortensia, The Jugaad Queen') && !note.html.includes('<b>Anna'));
assert.ok(note.html.includes('mailto:anna@example.com') && note.html.includes('90% Globetrotter') && note.html.includes('100% Sweatpants'));
assert.ok(note.html.includes('50% Sweetheart')); // dead even reads as her side (Gortensia is a sweetheart)

console.log('all checks passed');
})();
