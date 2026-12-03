(async function () {
  const $ = (s, el = document) => el.querySelector(s);
  const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => a + Math.random() * (b - a);
  // marquee: each of the two halves must be wider than the screen, or a gap shows before it loops (7 x 800px covers 4K)
  document.querySelectorAll('.marquee-track span').forEach((s) => { s.textContent = s.textContent.repeat(7); });
  const C = await (await fetch('products.json')).json();
  const P = C.paintings;
  const { describe, problem } = window.Catalog;

  // ---------------------------------------------------------------- cart (kept in this browser only)
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem('ks-cart')) || {}; } catch {}
  for (const k of Object.keys(cart)) if (!describe(C, k) || describe(C, k).sold) delete cart[k];
  const save = () => { try { localStorage.setItem('ks-cart', JSON.stringify(cart)); } catch {} renderCart(); };

  function add(key, qty = 1) {
    const d = describe(C, key);
    if (!d || d.sold) return toast('Sorry, that one has sold.');
    if (key === 'all-originals') for (const k of Object.keys(cart)) if (k.startsWith('original:')) delete cart[k];
    if (key.startsWith('original:') && cart['all-originals']) return toast('That painting is already in your cart with the full set.');
    cart[key] = d.unique ? 1 : Math.min(d.max ?? 50, (cart[key] || 0) + qty);
    save();
    $('.cart-btn').classList.remove('bump'); void $('.cart-btn').offsetWidth; $('.cart-btn').classList.add('bump');
    toast(`Added: ${d.name}`, true);
  }

  function renderCart() {
    const keys = Object.keys(cart);
    $('#cart-count').textContent = keys.reduce((n, k) => n + cart[k], 0);
    $('#cart-total').textContent = money(keys.reduce((n, k) => n + describe(C, k).price * cart[k], 0));
    $('#checkout').disabled = !keys.length;
    $('#cart-lines').innerHTML = keys.length ? keys.map((k) => {
      const d = describe(C, k);
      return `<li><img src="${d.img}" alt=""><div><p class="name">${d.name}</p>${d.unique ? '' :
        `<span class="qty"><button type="button" data-step="${k}" data-by="-1" aria-label="One fewer">−</button><output>${cart[k]}</output><button type="button" data-step="${k}" data-by="1" aria-label="One more">+</button></span>`}
        <button type="button" class="remove" data-remove="${k}">Remove</button></div><span class="line-price">${money(d.price * cart[k])}</span></li>`;
    }).join('') : '<li class="cart-empty">Your cart is empty.</li>';
  }

  $('#cart-lines').addEventListener('click', (e) => {
    const step = e.target.closest('[data-step]'), rm = e.target.closest('[data-remove]');
    if (step) {
      const k = step.dataset.step;
      cart[k] = Math.max(0, Math.min(describe(C, k).max ?? 50, cart[k] + +step.dataset.by));
      if (!cart[k]) delete cart[k];
    }
    if (rm) delete cart[rm.dataset.remove];
    if (step || rm) { $('#cart-error').hidden = true; save(); }
  });

  $('#checkout').addEventListener('click', async () => {
    const btn = $('#checkout'), err = $('#cart-error');
    const local = problem(C, cart);
    if (local) { err.textContent = local; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'One moment…'; err.hidden = true;
    try {
      const r = await fetch('/.netlify/functions/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cart }) });
      const out = await r.json().catch(() => ({}));
      if (out.url) return void (location.href = out.url);
      err.textContent = out.error || 'Could not start checkout. Please try again.';
    } catch {
      err.textContent = 'Could not reach checkout. Please check your connection and try again.';
    }
    err.hidden = false; btn.disabled = false; btn.textContent = 'Checkout';
  });

  // ---------------------------------------------------------------- toast
  let toastTimer;
  function toast(msg, withCart) {
    const t = $('#toast');
    t.innerHTML = '';
    t.append(msg);
    if (withCart) {
      const b = document.createElement('button');
      b.textContent = ' · View cart'; b.style.textDecoration = 'underline'; b.style.color = 'inherit';
      b.onclick = openCart; t.append(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  // ---------------------------------------------------------------- hero: floating painting stickers
  const stage = $('#hero-stage');
  const spots = [[3, 4, -10], [12, 50, 8], [74, 2, 9], [85, 44, -7], [30, 58, -4], [60, 56, 6]];
  let next = 0;
  spots.forEach(([x, y, r], i) => {
    const p = P[i % P.length];
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'float';
    b.style.cssText = `--x:${x}%;--y:${y}%;--r:${r}deg;--d:${rand(4.2, 6.5).toFixed(2)}s;--delay:${-rand(0, 4).toFixed(2)}s;--depth:${rand(.5, 1.4).toFixed(2)}`;
    b.innerHTML = `<img src="img/p${p.id}-sticker.webp" alt="">`;
    b.setAttribute('aria-label', 'Shuffle painting');
    b.dataset.at = i;
    if (i === 0) b.insertAdjacentHTML('beforeend', '<span class="click-me">← click me</span>');
    if (i >= 4) b.classList.add('hide-sm');
    stage.append(b);
  });
  next = spots.length;
  let drag = null, moved = false, z = 3;
  stage.addEventListener('click', (e) => {
    const b = e.target.closest('.float');
    if (!b || moved) return; // a drag is not a click
    b.querySelector('.click-me')?.remove();
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    setTimeout(() => { b.querySelector('img').src = `img/p${P[next++ % P.length].id}-sticker.webp`; }, 160);
  });
  // drag stickers anywhere inside the hero; a press that barely moves stays a click (shuffle)
  const heroBox = $('.hero');
  stage.addEventListener('dragstart', (e) => e.preventDefault()); // no ghost-image drag of the <img>
  stage.addEventListener('pointerdown', (e) => {
    moved = false;
    const b = e.target.closest('.float');
    if (!b || e.button) return;
    const r = b.getBoundingClientRect();
    drag = { b, dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY };
    b.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || (!moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6)) return;
    const { b } = drag, s = stage.getBoundingClientRect(), h = heroBox.getBoundingClientRect();
    if (!moved) { moved = true; b.classList.add('dragging', 'placed'); b.style.zIndex = ++z; }
    const x = Math.min(Math.max(e.clientX - drag.dx, h.left), h.right - b.offsetWidth) - s.left;
    const y = Math.min(Math.max(e.clientY - drag.dy, h.top), h.bottom - b.offsetHeight) - s.top;
    b.style.setProperty('--x', `${(x / s.width * 100).toFixed(2)}%`);
    b.style.setProperty('--y', `${(y / s.height * 100).toFixed(2)}%`);
  });
  const drop = () => { drag?.b.classList.remove('dragging'); drag = null; };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);
  if (!calm) {
    const hero = $('.hero');
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      stage.style.setProperty('--px', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      stage.style.setProperty('--py', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    });
    hero.addEventListener('pointerleave', () => { stage.style.setProperty('--px', 0); stage.style.setProperty('--py', 0); });
  }

  // ---------------------------------------------------------------- originals: living paintings
  $('[data-count]').textContent = P.length;
  $('#grid-originals').innerHTML = P.map((p, i) => `
    <article class="card${p.sold ? ' is-sold' : ''}" data-reveal style="--delay:${(i % 4) * 0.08}s">
      <button class="live" type="button" data-open="original:${p.id}" aria-label="View ${p.title}" style="--d:${rand(5, 8).toFixed(2)}s;--delay:${-rand(0, 5).toFixed(2)}s">
        <img class="bg" src="img/p${p.id}-bg.jpg" alt="" loading="lazy">
        <span class="fig-wrap"><img class="fig" src="img/p${p.id}-fig.webp" alt="${p.title}, painting by Kristine Stefanija" loading="lazy"></span>
        ${p.sold ? '<span class="sold-tag">Sold</span>' : ''}
      </button>
      <div class="card-row"><h3>${p.title}</h3><span>${p.sold ? 'Sold' : money(C.prices.original)}</span></div>
      <button class="btn" type="button" data-add="original:${p.id}" ${p.sold ? 'disabled' : ''}>${p.sold ? 'Sold' : 'Add to cart'}</button>
    </article>`).join('');
  if (!calm) document.querySelectorAll('.live').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--mx', 0); el.style.setProperty('--my', 0); });
  });
  const fan = $('#fan');
  fan.innerHTML = P.map((p, i) => `<img src="img/p${p.id}-sm.jpg" alt="" loading="lazy" style="--i:${i}">`).join('');
  if (P.some((p) => p.sold)) $('[data-add="all-originals"]').disabled = true;

  // ---------------------------------------------------------------- limited edition prints + postcards
  // limited edition print as it hangs: green frame, off-white mat, edition number bottom left, her signature bottom right
  const framed = (src, alt) => `<div class="framed"><div class="mat"><img src="${src}" alt="${alt}"><div class="mat-note"><img class="num" src="img/edition.png" alt="Edition number 1 of 11"><img class="sig" src="img/signature.png" alt="Signed Kristine Stefanija"></div></div></div>`;
  const printGrid = (size, price, label) => P.map((p, i) => `
    <div class="card print-card-wrap" data-reveal style="--delay:${(i % 4) * 0.09}s">
      <button class="print-card${size === 'full' ? ' is-framed' : ''}" type="button" data-open="print:${p.id}:${size}" style="--r:${rand(-3, 3).toFixed(1)}deg" aria-label="View the ${label} of ${p.title}">
        ${size === 'full' ? framed(`img/p${p.id}-sm.jpg`, `${p.title}, ${label}`) : `<img src="img/p${p.id}-sm.jpg" alt="${p.title}, ${label}" loading="lazy">`}
      </button>
      <div class="card-row"><h3>${p.title}</h3><span>${money(price)}</span></div>
    </div>`).join('');
  $('#grid-prints').innerHTML = printGrid('full', C.prices.printFull, 'limited edition print');
  $('#grid-postcards').innerHTML = printGrid('postcard', C.prices.printPostcard, 'postcard');
  // limited edition: once all 11 of a print have sold (counted from Stripe), show it sold out. The page never learns how many are left.
  fetch('/.netlify/functions/stock').then((r) => (r.ok ? r.json() : [])).then((soldOut) => {
    P.filter((p) => soldOut.includes(p.id)).forEach((p) => {
      p.printsSold = window.Catalog.EDITION;
      const card = $(`[data-open="print:${p.id}:full"]`).closest('.card');
      card.classList.add('is-sold');
      card.querySelector('.print-card').insertAdjacentHTML('beforeend', '<span class="sold-tag">Sold out</span>');
      card.querySelector('.card-row span').textContent = 'Sold out';
    });
    for (const k of Object.keys(cart)) if (describe(C, k).sold) delete cart[k];
    save();
  }).catch(() => {});

  // ---------------------------------------------------------------- stickers
  $('#grid-stickers').innerHTML = C.stickerSheets.map((s, i) => `
    <article class="card sticker-card" data-reveal style="--delay:${i * 0.15}s;--r:${[-2, 1.5, -1][i % 3]}deg">
      <button class="shot" type="button" data-open="sticker:${s.id}" aria-label="View ${s.title}">
        <img src="img/stickers-${s.id}.jpg" alt="${s.title}: A5 sheet with 4 stickers of the paintings" loading="lazy">
      </button>
      <div class="card-row"><h3>${s.title}</h3><span>${money(C.prices.stickerSheet)}</span></div>
      <button class="btn" type="button" data-add="sticker:${s.id}">Add to cart</button>
    </article>`).join('');

  // ---------------------------------------------------------------- tattoos: whole paintings stamped around
  const stampSpots = [[6, 70, 8], [86, 6, 10], [3, 8, -12], [90, 62, -9], [18, 38, 14], [78, 34, -14]];
  $('#stamps').innerHTML = stampSpots.map(([x, y, r], i) =>
    `<img src="img/p${P[i % P.length].id}-sm.jpg" alt="" loading="lazy" style="--x:${x}%;--y:${y}%;--r:${r}deg;--delay:${i * 0.12}s">`).join('');

  // ---------------------------------------------------------------- product popup
  const modal = $('#modal');
  function gallery(imgs, alt, extra = '', hung = false) {
    return `<div><div class="g-stage">${hung ? framed(imgs[0], alt) : `<img class="gallery-main" id="g-main" src="${imgs[0]}" alt="${alt}">`}${extra}</div>${imgs.length > 1 ? `<div class="thumbs">${imgs.map((src, i) =>
      `<button type="button" data-thumb="${src}" aria-pressed="${i === 0}" aria-label="Picture ${i + 1}"><img src="${src}" alt=""></button>`).join('')}</div>` : ''}</div>`;
  }
  const qty = (max = 50) => `<span class="qty"><button type="button" data-q="-1" aria-label="One fewer">−</button><output id="q" data-max="${max}">1</output><button type="button" data-q="1" aria-label="One more">+</button></span>`;

  // her story for a painting, in a hand-drawn green frame with 7 doodles round it (shown only inside the popup)
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const SPOTS = [[-1, '0', -12], [38, '0', 8], [98, '0', 14], [101, '45%', -8], [96, '100%', 10], [42, '100%', -6], [-1, '74%', 12]]; // [x %, y, rotation]: on the frame's corners and sides
  const storyBox = (p) => `<section class="story" aria-label="About ${esc(p.title)}">
      <div class="story-frame" style="--frame:${p.colors.frame};--ink:${p.colors.ink};--c1:${p.colors.fills[0]};--c2:${p.colors.fills[1]};--c3:${p.colors.fills[2]};--c4:${p.colors.fills[3]}"><h3>${esc(p.title)}</h3><p>${esc(p.story)}</p>${p.doodles.map((n, i) =>
        `<svg class="doodle" viewBox="0 0 48 48" aria-hidden="true" style="left:${SPOTS[i][0]}%;top:${SPOTS[i][1]};rotate:${SPOTS[i][2]}deg">${window.Doodles[n]}</svg>`).join('')}</div></section>`;

  const usd = (c) => `${money(c)} <span class="cur">USD</span>`; // popup prices name the currency
  // originals popup, laid out like Jobey's: tax line under the price, details in bold, then a list with icons
  const TAX = '<p class="tax">Tax included.</p>';
  const SIZE = '30 cm W × 45 cm H (11.8 × 17.7 in)';
  const ICON = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-3 3-3 15 0 18M12 3c3 3 3 15 0 18"/></svg>',
  };
  const originalFacts = (first) => `<ul class="facts icons"><li>${ICON.heart}${first}</li><li>${ICON.lock}Hand signed with certificate of authentication</li><li>${ICON.globe}Free worldwide shipping</li></ul>`;

  function openProduct(key) {
    const [kind, id, size] = key.split(':');
    const p = P.find((x) => x.id === id);
    let html;
    if (kind === 'original') {
      html = gallery([`img/p${id}.jpg`], p.title) + `<div class="info"><h2 id="modal-title">${p.title}</h2>
        <p class="price">${p.sold ? 'Sold' : usd(C.prices.original)}</p>${p.sold ? '' : TAX}
        <button class="btn" type="button" data-add="original:${id}" ${p.sold ? 'disabled' : ''}>${p.sold ? 'Sold' : 'Add to cart'}</button>
        <p class="details">${SIZE}<br>Oil on linen canvas</p>
        <p class="details">Shipped unframed</p>
        ${originalFacts('Original artwork')}</div>`;
    } else if (kind === 'all-originals') {
      html = gallery(P.map((x) => `img/p${x.id}.jpg`), 'All original paintings') + `<div class="info"><h2 id="modal-title">The whole set</h2>
        <p class="price">${usd(C.prices.allOriginals)}</p>${TAX}
        <button class="btn" type="button" data-add="all-originals" ${P.some((x) => x.sold) ? 'disabled' : ''}>Add the set to cart</button>
        <p class="details">${P.length} paintings<br>Each ${SIZE}<br>Oil on linen canvas</p>
        <p class="details">Shipped unframed</p>
        ${originalFacts(`${P.length} original artworks`)}</div>`;
    } else if (kind === 'print' && size === 'full') {
      const d = describe(C, key);
      html = gallery([`img/p${id}.jpg`], `${p.title}, limited edition print`, '', true) + `<div class="info"><h2 id="modal-title">${p.title}</h2>
        <p class="price">${d.sold ? 'Sold out' : usd(d.price)}</p>
        <div class="buy-row">${d.sold ? '' : qty(d.max)}<button class="btn" type="button" data-add-qty="${key}" ${d.sold ? 'disabled' : ''}>${d.sold ? 'Sold out' : 'Add to cart'}</button></div>
        <p class="desc"><strong>Limited edition print, hand signed and numbered.</strong> Giclée print on Photo Rag 308g heavyweight 100% cotton paper.</p>
        <p class="desc"><strong>Sold unframed.</strong> To keep shipping costs down, prints ship rolled in a protective tube. <strong>Suggested frame:</strong> floated in an acrylic box frame.</p>
        <ul class="facts"><li>Limited edition of 11</li><li>Hand signed and numbered, with certificate of authentication</li><li>30 × 45 cm (11.8 × 17.7 in), same size as the painting</li><li>Free worldwide shipping</li></ul></div>`;
    } else if (kind === 'print' && size === 'postcard') {
      html = gallery([`img/p${id}.jpg`], `${p.title}, postcard`) + `<div class="info"><h2 id="modal-title">${p.title}</h2>
        <p class="price">${usd(C.prices.printPostcard)}</p>
        <p class="desc">Postcard of the painting.</p>
        <div class="buy-row">${qty()}<button class="btn" type="button" data-add-qty="print:${id}:postcard">Add to cart</button></div>
        <ul class="facts"><li>10 × 15 cm (3.9 × 5.9 in)</li><li>Free worldwide shipping</li></ul></div>`;
    } else if (kind === 'sticker') {
      const s = C.stickerSheets.find((x) => x.id === id);
      html = gallery([`img/stickers-${id}.jpg`, `img/stickers-${id}-flat.jpg`], `${s.title}: A5 sheet with 4 stickers`) + `<div class="info"><h2 id="modal-title">${s.title}</h2>
        <p class="price">${usd(C.prices.stickerSheet)}</p>
        <p class="desc">A5 glossy sticker sheet with 4 stickers of the paintings.</p>
        <div class="buy-row">${qty()}<button class="btn" type="button" data-add-qty="sticker:${id}">Add to cart</button></div>
        <ul class="facts"><li>A5, 14.8 × 21 cm</li><li>4 stickers</li><li>Shipping included</li></ul></div>`;
    } else if (kind === 'tattoos') {
      html = gallery(['img/tattoos-arms.jpg', 'img/tattoos-sheet.jpg', 'img/tattoos-hand.jpg', 'img/tattoos-sheet-flat.jpg'], 'Temporary tattoos of the paintings on Kristine\'s arms',
        '<figure class="ref-shot"><img src="img/tattoos-arms-original.jpg" alt="The original photo: Kristine with her old flash tattoos"><figcaption>That’s a mockup but you get the point</figcaption></figure>') + `<div class="info"><h2 id="modal-title">Temporary tattoos</h2>
        <p class="price">${usd(C.prices.tattooPack)}</p>
        <p class="desc">A pack of 12 temporary tattoos of the paintings.</p>
        <div class="buy-row">${qty()}<button class="btn" type="button" data-add-qty="tattoos">Add to cart</button></div>
        <ul class="facts"><li>12 tattoos per pack</li><li>Shipping included</li></ul></div>`;
    } else return;
    if (p && (kind === 'original' || kind === 'print')) html += storyBox(p);
    // stickers: the 4 ladies on that sheet; tattoos: all 12 (the pack has every painting)
    if (kind === 'sticker') html += C.stickerSheets.find((x) => x.id === id).paintings.map((pid) => storyBox(P.find((x) => x.id === pid))).join('');
    if (kind === 'tattoos') html += P.map(storyBox).join('');
    $('#modal-body').innerHTML = html;
    modal.showModal();
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) return modal.close(); // backdrop
    const t = e.target.closest('[data-thumb]');
    if (t) {
      $('#g-main').src = t.dataset.thumb;
      modal.querySelectorAll('[data-thumb]').forEach((b) => b.setAttribute('aria-pressed', b === t));
    }
    const q = e.target.closest('[data-q]');
    if (q) $('#q').textContent = Math.max(1, Math.min(+$('#q').dataset.max, +$('#q').textContent + +q.dataset.q));
    const aq = e.target.closest('[data-add-qty]');
    if (aq) { add(aq.dataset.addQty, +$('#q').textContent); modal.close(); }
  });

  // ---------------------------------------------------------------- global clicks
  const drawer = $('#cart');
  function openCart() { $('#modal').open && modal.close(); renderCart(); drawer.showModal(); }
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]'), addBtn = e.target.closest('[data-add]');
    if (open) openProduct(open.dataset.open);
    if (addBtn && !addBtn.disabled) { add(addBtn.dataset.add); if (modal.open) modal.close(); }
    if (e.target.closest('[data-cart-open]')) openCart();
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  });
  drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.close(); });

  // ---------------------------------------------------------------- hello video (click the photo in the sun)
  const hello = $('#hello'), helloVid = hello.querySelector('video');
  $('[data-hello]').addEventListener('click', () => {
    $('.say-hi')?.remove(); // hint has done its job
    hello.showModal();
    helloVid.currentTime = 0;
    helloVid.play().catch(() => {}); // blocked autoplay just leaves the play button showing
  });
  hello.addEventListener('click', (e) => { if (e.target === hello) hello.close(); });
  hello.addEventListener('close', () => helloVid.pause());
  helloVid.addEventListener('contextmenu', (e) => e.preventDefault()); // no "Save video as…"

  // ---------------------------------------------------------------- scroll reveal
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: 0.15 });
  document.querySelectorAll('[data-reveal], .sec-tattoos').forEach((el) => io.observe(el));

  // ---------------------------------------------------------------- signup (Netlify form + welcome email, as before)
  $('#signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const email = form.email.value;
    await Promise.allSettled([
      fetch('/.netlify/functions/send-welcome-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }),
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'art-signup', email }) }),
    ]);
    form.hidden = true; $('#signup-done').hidden = false;
  });

  // ---------------------------------------------------------------- back from Stripe
  const status = new URLSearchParams(location.search).get('checkout');
  if (status === 'success') { cart = {}; save(); toast('Thank you! Your order is in. A receipt is on its way to your email.'); }
  if (status === 'cancelled') toast('Checkout cancelled. Your cart is saved.');
  if (status) history.replaceState(null, '', location.pathname);

  renderCart();
})();
