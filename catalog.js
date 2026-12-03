// Shared by the page (window.Catalog) and netlify/functions/checkout.js (require).
// Cart = { itemKey: quantity }. Keys: original:01 · all-originals · print:01:postcard|full · sticker:1 · tattoos
(function (root) {
  function describe(c, key) {
    const [kind, id, size] = String(key).split(':');
    const p = c.paintings.find((x) => x.id === id);
    const s = c.stickerSheets.find((x) => x.id === id);
    if (kind === 'original' && p)
      return { name: `${p.title} (original painting, 30 × 45 cm)`, price: c.prices.original, img: `img/p${id}-sm.jpg`, unique: true, sold: !!p.sold };
    if (kind === 'all-originals' && !id)
      return { name: `All ${c.paintings.length} original paintings`, price: c.prices.allOriginals, img: `img/p${c.paintings[0].id}-sm.jpg`, unique: true, sold: c.paintings.some((x) => x.sold) };
    if (kind === 'print' && p && size === 'postcard')
      return { name: `${p.title} (postcard, 10 × 15 cm)`, price: c.prices.printPostcard, img: `img/p${id}-sm.jpg` };
    if (kind === 'print' && p && size === 'full')
      return { name: `${p.title} (limited edition print, 30 × 45 cm)`, price: c.prices.printFull, img: `img/p${id}-sm.jpg`, max: 11 }; // edition of 11 per painting
    if (kind === 'sticker' && s)
      return { name: `${s.title} (A5, 4 stickers)`, price: c.prices.stickerSheet, img: `img/stickers-${id}.jpg` };
    if (kind === 'tattoos' && !id)
      return { name: 'Temporary tattoos (pack of 12)', price: c.prices.tattooPack, img: 'img/tattoos-hand.jpg' };
    return null;
  }

  // null when the cart can be bought, otherwise a message for the buyer
  function problem(c, cart) {
    const keys = Object.keys(cart || {});
    if (!keys.length) return 'Your cart is empty.';
    for (const k of keys) {
      const d = describe(c, k);
      const q = cart[k];
      if (!d) return 'Something in your cart is no longer available. Please remove it and try again.';
      if (!Number.isInteger(q) || q < 1 || q > (d.max || 50)) return `Please check the quantity for ${d.name}.`;
      if (d.sold) return `${d.name} has already sold. Please remove it from your cart.`;
      if (d.unique && q !== 1) return `${d.name} is one of a kind, so the quantity must be 1.`;
    }
    if (cart['all-originals'] && keys.some((k) => k.startsWith('original:')))
      return 'The full set already includes every original. Please remove the single originals.';
    return null;
  }

  const api = { describe, problem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Catalog = api;
})(this);
