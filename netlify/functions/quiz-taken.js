// The quiz (quiz.js) posts here when someone gets their result; Kristine gets an email saying who it was.
// Same idea as the "New signup" note in send-welcome-email.js. Needs RESEND_API_KEY and RESEND_FROM_EMAIL.
// ponytail: email only, nothing stored. Her inbox is the list. If the quiz ever brings ~90+ people a day, Resend's free
// 100 emails/day runs out and that day's order emails wait for Stripe's retry; then store entries and send a daily digest instead.
const { LADIES, TRAITS, readTraits } = require('../../quiz.js');
const { paintings } = require('../../products.json');

const TO = 'ssteffanie53@gmail.com'; // Kristine's Gmail, same as the order and signup notes
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// keep only what the quiz sends, trimmed; null if it isn't a real quiz result
function clean(b) {
  const name = typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : '';
  const ig = typeof b.instagram === 'string' ? b.instagram.trim().replace(/^@/, '') : '';
  const traits = Array.isArray(b.traits) && b.traits.length === TRAITS.length
    && b.traits.every((x) => typeof x === 'number' && Math.abs(x) <= 1) ? b.traits : null;
  if (!name || !Object.hasOwn(LADIES, b.lady) || !traits) return null;
  return { name, instagram: /^[A-Za-z0-9._]{1,30}$/.test(ig) ? ig : '', lady: b.lady, traits };
}

function takerEmail({ name, instagram, lady, traits }) {
  const first = paintings.find((p) => p.id === lady).title.split(' ')[0];
  return {
    subject: `${name} took the quiz: ${first}`,
    html: `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.5; color: #141a45;">
  <h2 style="margin: 0 0 12px;">${esc(name)} is ${first}, ${LADIES[lady].nick}</h2>
  <p style="margin: 0;">${instagram ? `Instagram: <a href="https://www.instagram.com/${instagram}/">@${instagram}</a>` : 'No Instagram given.'}</p>
  <h3 style="margin: 20px 0 6px;">Their traits</h3>
  <p style="margin: 0;">${readTraits(traits, lady).join('<br>')}</p>
  <p style="margin: 20px 0 0; color: #6b6b80; font-size: 13px;">Sent by the quiz at kristinestefanija.com/quiz</p>
</div>`,
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'POST only' };
  if ((event.body || '').length > 2000) return { statusCode: 413, body: 'too big' };
  let t;
  try { t = clean(JSON.parse(event.body) || {}); } catch { t = null; }
  if (!t) return { statusCode: 400, body: 'not a quiz result' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Kristine Stefanija <${process.env.RESEND_FROM_EMAIL}>`, to: TO, ...takerEmail(t) }),
  });
  if (!r.ok) console.error('resend', r.status, await r.text());
  return { statusCode: r.ok ? 200 : 502, body: r.ok ? 'sent' : 'email failed' };
};

exports.clean = clean;
exports.takerEmail = takerEmail;
