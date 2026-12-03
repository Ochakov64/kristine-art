// GET -> ["03", ...]: paintings whose limited edition print has sold out. Counts stay private (only checkout.js uses them).
// Sales are counted from completed Stripe Checkouts.
// checkout.js tags each session with metadata { "print:01:full": "<qty>" }.
const { EDITION } = require('../../catalog.js');

async function printsSold() {
  const key = process.env.STRIPE_SECRET_KEY;
  const sold = {};
  if (!key) return sold;
  // ponytail: re-reads every completed session on each call; move to a webhook + stored counter if sales reach the thousands
  for (let after = ''; ;) {
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions?status=complete&limit=100${after && `&starting_after=${after}`}`,
      { headers: { Authorization: `Bearer ${key}` } });
    const page = await r.json();
    if (!r.ok) throw new Error(`stripe ${r.status}: ${page.error && page.error.message}`);
    for (const s of page.data) for (const [k, v] of Object.entries(s.metadata || {})) {
      const m = /^print:(\w+):full$/.exec(k);
      if (m) sold[m[1]] = (sold[m[1]] || 0) + Number(v);
    }
    if (!page.has_more) return sold;
    after = page.data[page.data.length - 1].id;
  }
}

exports.printsSold = printsSold;
exports.handler = async () => {
  try {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'Netlify-CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300' },
      body: JSON.stringify(Object.entries(await printsSold()).filter(([, n]) => n >= EDITION).map(([id]) => id)),
    };
  } catch (e) {
    console.error(e.message);
    return { statusCode: 502, headers: { 'Content-Type': 'application/json' }, body: '[]' };
  }
};
