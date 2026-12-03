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
const P = "font-family: 'Poppins', sans-serif; color: #1E7FFF;";

// items: [{ name, quantity, amount }] (amount = line total in cents); ship: Stripe shipping details or null
function orderEmail({ items, total, ship }) {
  const rows = items.map((it) => {
    const pic = pictureFor(it.name);
    return `<tr>
      <td style="padding: 10px 0; width: 64px; vertical-align: middle;">${pic ? `<img src="${pic}" width="52" alt="" style="display: block; border-radius: 6px; border: 2px solid #1E7FFF;">` : ''}</td>
      <td style="${P} font-weight: 700; font-size: 14px; line-height: 1.4; padding: 10px 8px; text-align: left; vertical-align: middle;">${esc(it.name)}${it.quantity > 1 ? ` × ${it.quantity}` : ''}</td>
      <td style="${P} font-weight: 700; font-size: 14px; padding: 10px 0; text-align: right; vertical-align: middle; white-space: nowrap;">${money(it.amount)}</td></tr>`;
  }).join('');
  const a = ship && ship.address;
  const address = a ? [ship.name, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, a.country && new Intl.DisplayNames(['en'], { type: 'region' }).of(a.country)].filter(Boolean).map(esc).join('<br>') : '';
  return `<!DOCTYPE html>
<html>
<body style="background-color: #fffeea; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #fffeea; padding: 40px 20px; text-align: center;">
    <div style="font-size: 24px; margin: 10px 0;">🧿 🧿 🧿</div>
    <h2 style="${P} font-weight: 700; font-size: 28px; margin: 20px 0; text-transform: uppercase;">THANK YOU FOR YOUR ORDER!</h2>
    <p style="${P} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 20px 0;">Hi legend, thank you so much for supporting my art.</p>
    <p style="${P} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 20px 0;">I’m excited to share a part of my green lady world with you. I’ll pack your order with love and send it your way.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 440px; margin: 30px auto 0; border-top: 2px solid #1E7FFF; border-collapse: collapse;">
      ${rows}
      <tr><td></td><td style="${P} font-size: 14px; padding: 10px 8px; text-align: left; border-top: 2px solid #1E7FFF;">Shipping</td>
        <td style="${P} font-size: 14px; padding: 10px 0; text-align: right; border-top: 2px solid #1E7FFF;">Free</td></tr>
      <tr><td></td><td style="${P} font-weight: 700; font-size: 16px; padding: 4px 8px 12px; text-align: left;">Total</td>
        <td style="${P} font-weight: 700; font-size: 16px; padding: 4px 0 12px; text-align: right;">${money(total)}</td></tr>
    </table>
    ${address ? `<p style="${P} font-weight: 700; font-size: 14px; margin: 30px 0 6px; text-transform: uppercase;">Shipping to</p>
    <p style="${P} font-weight: 400; font-size: 14px; line-height: 1.6; margin: 0;">${address}</p>` : ''}
    <p style="${P} font-weight: 700; font-size: 16px; line-height: 1.6; margin: 30px 0 20px;">Any questions about your order? Just reply to this email.</p>
    <div style="font-size: 24px; margin: 10px 0;">🧿 🧿 🧿</div>
    <p style="${P} font-weight: 700; margin-top: 40px; font-size: 14px;">— Kristine</p>
    <p style="${P} font-weight: 400; margin-top: 30px; font-size: 11px;">You’re receiving this because you placed an order at kristinestefanija.com.</p>
  </div>
</body>
</html>`;
}

const reply = (statusCode, msg) => ({ statusCode, body: msg });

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
  const html = orderEmail({
    items: li.data.map((x) => ({ name: x.description, quantity: x.quantity, amount: x.amount_total })),
    total: s.amount_total,
    ship: (s.collected_information && s.collected_information.shipping_details) || s.shipping_details,
  });

  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Kristine Stefanija <${process.env.RESEND_FROM_EMAIL}>`, to, reply_to: REPLY_TO, subject: 'Thank you for your order 🌞', html }),
  });
  if (!sent.ok) { console.error('resend', sent.status, await sent.text()); return reply(500, 'retry'); }
  return reply(200, 'sent');
};

exports.orderEmail = orderEmail; // for tools/check.js and the preview
exports.verified = verified;
