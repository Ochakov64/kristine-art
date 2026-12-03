// POST { cart: { itemKey: qty } }  ->  { url } of a Stripe Checkout page.
// Prices come only from products.json; the browser sends item keys and quantities.
// Needs Netlify env var STRIPE_SECRET_KEY (sk_live_... or sk_test_...).
const catalog = require('../../products.json');
const { describe, problem } = require('../../catalog.js');
const { printsSold } = require('./stock.js');

// ships worldwide: every country Stripe Checkout accepts (its allowed_countries list, API 2026-09-30)
const SHIP_TO = 'AC AD AE AF AG AI AL AM AO AQ AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW ZZ'.split(' ');

const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function stripeForm(cart, site) {
  const f = new URLSearchParams({
    mode: 'payment',
    success_url: `${site}/?checkout=success`,
    cancel_url: `${site}/?checkout=cancelled`,
    'shipping_options[0][shipping_rate_data][display_name]': 'Shipping included',
    'shipping_options[0][shipping_rate_data][type]': 'fixed_amount',
    'shipping_options[0][shipping_rate_data][fixed_amount][amount]': '0',
    'shipping_options[0][shipping_rate_data][fixed_amount][currency]': catalog.currency,
  });
  Object.entries(cart).forEach(([key, qty], i) => {
    const d = describe(catalog, key);
    f.append(`line_items[${i}][quantity]`, String(qty));
    f.append(`line_items[${i}][price_data][currency]`, catalog.currency);
    f.append(`line_items[${i}][price_data][unit_amount]`, String(d.price));
    f.append(`line_items[${i}][price_data][product_data][name]`, d.name);
    f.append(`line_items[${i}][price_data][product_data][images][0]`, `${site}/${d.img}`);
    if (key.endsWith(':full')) f.append(`metadata[${key}]`, String(qty)); // counted by stock.js toward the edition of 11
  });
  SHIP_TO.forEach((cc) => f.append('shipping_address_collection[allowed_countries][]', cc));
  return f;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'POST only' });
  let cart;
  try {
    cart = JSON.parse(event.body || '{}').cart;
  } catch {
    return reply(400, { error: 'Bad request.' });
  }
  let sold;
  try {
    sold = await printsSold();
  } catch (e) {
    console.error(e.message);
    return reply(502, { error: 'Could not start checkout. Please try again in a minute.' });
  }
  const err = problem({ ...catalog, paintings: catalog.paintings.map((p) => ({ ...p, printsSold: sold[p.id] || 0 })) }, cart);
  if (err) return reply(400, { error: err });

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return reply(503, { error: 'Online checkout opens soon. To order now, email hello@kristinestefanija.com.' });

  const site = process.env.URL || 'https://www.kristinestefanija.com';
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: stripeForm(cart, site),
  });
  const session = await r.json();
  if (!r.ok) {
    console.error('stripe', r.status, session.error && session.error.message);
    return reply(502, { error: 'Could not start checkout. Please try again in a minute.' });
  }
  return reply(200, { url: session.url });
};

exports.stripeForm = stripeForm; // for tools/check.js
