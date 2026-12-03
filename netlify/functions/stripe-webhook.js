// Stripe calls this after a payment (webhook events checkout.session.completed and
// checkout.session.async_payment_succeeded). It sends the buyer a thank-you email in the waitlist email's style.
// Needs Netlify env vars STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (whsec_...), RESEND_API_KEY, RESEND_FROM_EMAIL.
const crypto = require('crypto');
const catalog = require('../../products.json');
const { describe } = require('../../catalog.js');

const SITE = 'https://www.kristinestefanija.com';
const REPLY_TO = 'ssteffanie53@gmail.com'; // replies to the order email reach Kristine

// Stripe-Signature: t=<unix time>,v1=<hex HMAC-SHA256 of "t.body">; reject anything else or older than 5 minutes
function verified(body, header, secret, now = Date.now() / 1000) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=')).filter((p) => p.length === 2 && p[0] !== 'v1'));
  const sigs = header.split(',').filter((kv) => kv.startsWith('v1=')).map((kv) => kv.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(now - t) > 300) return false;
  const want = Buffer.from(crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex'));
  return sigs.some((s) => s.length === want.length && crypto.timingSafeEqual(Buffer.from(s), want));
}

// product name (as sent to Stripe at checkout) -> picture, so the email can show what was bought
function pictureFor(name) {
  const keys = ['all-originals', 'tattoos', ...catalog.paintings.flatMap((p) => [`original:${p.id}`, `print:${p.id}:full`, `print:${p.id}:postcard`]),
    ...catalog.stickerSheets.map((s) => `sticker:${s.id}`)];
  const k = keys.find((key) => describe(catalog, key)?.name === name);
  return k ? `${SITE}/${describe(catalog, k).img}` : null;
}

const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Stripe shipping details -> printable lines (country spelled out)
function addressLines(ship) {
  const a = ship && ship.address;
  if (!a) return [];
  return [ship.name, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state,
    a.country && new Intl.DisplayNames(['en'], { type: 'region' }).of(a.country)].filter(Boolean);
}

// items: [{ name, quantity, amount }] (amount = line total in cents); ship: Stripe shipping details or null
// In the website's colours: purple card, her lime signature on top, lime heading, white text (like the art drop email)
function orderEmail({ items, total, ship }) {
  const F = "font-family: 'Poppins', Arial, sans-serif;";
  const W = `${F} color: #ffffff;`;
  const LINE = 'border-top: 2px solid #c8ec1a;';
  const rows = items.map((it) => {
    const pic = pictureFor(it.name);
    return `<tr>
      <td style="padding: 10px 0; width: 64px; vertical-align: middle;">${pic ? `<img src="${pic}" width="52" alt="" style="display: block; border-radius: 6px; border: 2px solid #c8ec1a;">` : ''}</td>
      <td style="${W} font-weight: 700; font-size: 14px; line-height: 1.4; padding: 10px 8px; text-align: left; vertical-align: middle;">${esc(it.name)}${it.quantity > 1 ? ` × ${it.quantity}` : ''}</td>
      <td style="${W} font-weight: 700; font-size: 14px; padding: 10px 0; text-align: right; vertical-align: middle; white-space: nowrap;">${money(it.amount)}</td></tr>`;
  }).join('');
  const address = addressLines(ship).map(esc).join('<br>');
  return `<!DOCTYPE html>
<html>
<body style="margin: 0; padding: 0; background: #ffffff;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background: #ffffff;"><tr><td align="center" style="padding: 20px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 560px; background: #7a2d8c; border-radius: 28px;"><tr><td align="center" style="padding: 40px 24px; text-align: center;">
    <img src="${SITE}/img/email/drop-signature.png" width="210" alt="Kristine Stefanija" style="display: block; margin: 0 auto; width: 210px; max-width: 70%; height: auto; border: 0;">
    <div style="font-size: 24px; margin: 26px 0 10px;">🧿 🧿 🧿</div>
    <h2 style="${F} color: #c8ec1a; font-weight: 700; font-size: 28px; line-height: 1.2; margin: 16px 0 20px; text-transform: uppercase;">THANK YOU FOR YOUR ORDER!</h2>
    <p style="${W} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 20px 0;">Hi legend, thank you so much for supporting my art.</p>
    <p style="${W} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 20px 0;">I’m excited to share a part of my green lady world with you. I’ll pack your order with love and send it your way.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 440px; margin: 30px auto 0; ${LINE} border-collapse: collapse;">
      ${rows}
      <tr><td></td><td style="${W} font-size: 14px; padding: 10px 8px; text-align: left; ${LINE}">Shipping</td>
        <td style="${W} font-size: 14px; padding: 10px 0; text-align: right; ${LINE}">Free</td></tr>
      <tr><td></td><td style="${F} color: #c8ec1a; font-weight: 700; font-size: 16px; padding: 4px 8px 12px; text-align: left;">Total</td>
        <td style="${F} color: #c8ec1a; font-weight: 700; font-size: 16px; padding: 4px 0 12px; text-align: right;">${money(total)}</td></tr>
    </table>
    ${address ? `<p style="${F} color: #ffc2e0; font-weight: 700; font-size: 14px; letter-spacing: 2px; margin: 30px 0 6px; text-transform: uppercase;">Shipping to</p>
    <p style="${W} font-weight: 400; font-size: 14px; line-height: 1.6; margin: 0;">${address}</p>` : ''}
    <p style="${W} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 30px 0 20px;">Any questions about your order? Just reply to this email.</p>
    <div style="font-size: 24px; margin: 10px 0;">🧿 🧿 🧿</div>
    <p style="${F} color: #c8ec1a; font-weight: 700; margin-top: 34px; font-size: 15px;">— Kristine</p>
    <p style="${F} color: #ffc2e0; font-weight: 400; margin: 26px 0 0; font-size: 11px;">You’re receiving this because you placed an order at <a href="${SITE}" style="color: #ffc2e0;">kristinestefanija.com</a>.</p>
  </td></tr></table>
  </td></tr></table>
</body>
</html>`;
}

// to Kristine: what to pack, who bought it, where it goes. Replying writes straight to the buyer.
function ownerEmail({ items, total, ship, buyer, paymentIntent }) {
  const td = 'padding: 6px 10px 6px 0; vertical-align: top;';
  const ad = addressLines(ship);
  return `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.5; color: #141a45;">
  <h2 style="margin: 0 0 16px;">New order: ${money(total)}</h2>
  <h3 style="margin: 20px 0 6px;">Products</h3>
  <table cellpadding="0" cellspacing="0">${items.map((it) => `<tr><td style="${td} font-weight: 700;">${it.quantity} ×</td><td style="${td}">${esc(it.name)}</td><td style="${td} text-align: right;">${money(it.amount)}</td></tr>`).join('')}</table>
  <p style="margin: 8px 0 0;"><b>Total paid:</b> ${money(total)} (shipping free)</p>
  <h3 style="margin: 20px 0 6px;">Ship to</h3>
  <p style="margin: 0;">${ad.length ? ad.map(esc).join('<br>') : 'No shipping address. Check the payment in Stripe.'}</p>
  <h3 style="margin: 20px 0 6px;">Buyer</h3>
  <p style="margin: 0;">${esc(buyer.name)}${buyer.name ? '<br>' : ''}<a href="mailto:${esc(buyer.email)}">${esc(buyer.email)}</a></p>
  ${paymentIntent ? `<p style="margin: 20px 0 0;"><a href="https://dashboard.stripe.com/payments/${esc(paymentIntent)}">Open this payment in Stripe</a></p>` : ''}
  <p style="margin: 20px 0 0; color: #6b6b80; font-size: 13px;">Reply to this email to write to the buyer.</p>
</div>`;
}

const reply = (statusCode, msg) => ({ statusCode, body: msg });
const send = async (mail) => {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Kristine Stefanija <${process.env.RESEND_FROM_EMAIL}>`, ...mail }),
  });
  if (!r.ok) console.error('resend', r.status, await r.text());
  return r.ok;
};

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, 'POST only');
  const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
  if (!verified(body, event.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET)) return reply(400, 'bad signature');

  const { type, data } = JSON.parse(body);
  const s = data.object;
  // async payment methods finish later: email on async_payment_succeeded instead
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(type) || s.payment_status !== 'paid') return reply(200, 'ignored');
  const to = s.customer_details && s.customer_details.email;
  if (!to) return reply(200, 'no email');

  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${s.id}/line_items?limit=100`, { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } });
  const li = await r.json();
  if (!r.ok) { console.error('stripe line items', r.status, li.error && li.error.message); return reply(500, 'retry'); } // Stripe retries
  const order = {
    items: li.data.map((x) => ({ name: x.description, quantity: x.quantity, amount: x.amount_total })),
    total: s.amount_total,
    ship: (s.collected_information && s.collected_information.shipping_details) || s.shipping_details,
    buyer: { name: s.customer_details.name, email: to },
    paymentIntent: s.payment_intent,
  };
  // Kristine's copy first: if anything fails Stripe retries, and a repeat lands in her inbox rather than the buyer's
  // ponytail: no record of what was already sent, so a retry can repeat an email; store sent session ids if that ever matters
  if (!await send({ to: REPLY_TO, reply_to: to, subject: `New order from ${order.buyer.name || to}: ${money(order.total)}`, html: ownerEmail(order) })) return reply(500, 'retry');
  if (!await send({ to, reply_to: REPLY_TO, subject: 'Thank you for your order 🌞', html: orderEmail(order) })) return reply(500, 'retry');
  return reply(200, 'sent');
};

exports.orderEmail = orderEmail; // for tools/check.js and the preview
exports.ownerEmail = ownerEmail;
exports.verified = verified;
