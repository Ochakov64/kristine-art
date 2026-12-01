// POST { cart: { itemKey: qty } }  ->  { url } of a Stripe Checkout page.
// Prices come only from products.json; the browser sends item keys and quantities.
// Needs Netlify env var STRIPE_SECRET_KEY (sk_live_... or sk_test_...).
const catalog = require('../../products.json');
const { describe, problem } = require('../../catalog.js');

// ponytail: fixed list; edit to match where you actually ship
const SHIP_TO = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'NO', 'CH', 'IS', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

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
  const err = problem(catalog, cart);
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
