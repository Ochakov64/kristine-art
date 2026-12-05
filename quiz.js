// "Which green lady are you?" (/quiz/). Built like the 16personalities test: 15 statements on a 7-step agree/disagree scale.
// Each statement moves one of 5 traits; you get the lady whose traits lean the same way as yours.
(function () {
  // [left pole, right pole, why-line for left, why-line for right]
  const TRAITS = [
    ['Homebody', 'Globetrotter', 'the café already knows your order', 'your suitcase is never fully unpacked'],
    ['Hermit', 'Social butterfly', 'cancelled plans are your favorite plans', 'you make best friends in queues'],
    ['Planner', 'Jugaad', 'your calendar has colors, and they mean things', 'you can fix anything with a hair tie and a gut feeling'],
    ['Sweetheart', 'Savage', 'you apologize to furniture', 'nobody tells you what to do'],
    ['Sweatpants', 'Sequins', 'if it’s comfy, it’s an outfit', 'the supermarket is your runway'],
  ];

  // [statement, trait, +1 if agreeing pulls towards the right pole / -1 towards the left]. 3 statements per trait.
  const QUESTIONS = [
    ['Your passport has seen more action than your gym membership.', 0, 1],
    ['You can make a new best friend in the queue for street food.', 1, 1],
    ['If something breaks, you fix it with whatever’s in your bag: a hair tie, chewing gum, a dog poop bag.', 2, 1],
    ['Telling you what to do is the fastest way to make sure you won’t do it.', 3, 1],
    ['Wearing all your jewelry at once isn’t “too much”. It’s the bare minimum.', 4, 1],
    ['You’d happily live in the same neighborhood forever, as long as the café knows your order.', 0, -1],
    ['Your dream Friday night: a glass of wine, a record player and absolutely nobody else.', 1, -1],
    ['You have a color-coded calendar, and you actually look at it.', 2, -1],
    ['You say exactly what you think, even when the whole room goes quiet.', 3, 1],
    ['If it’s comfy, it’s an outfit. Even if it used to be your grandpa’s.', 4, -1],
    ['You’ve seen one photo of a place and thought “I could live there for two months”.', 0, 1],
    ['When someone cancels plans, a tiny part of you throws a party.', 1, -1],
    ['You’d follow a gut feeling with your last $10, and somehow it would work out.', 2, 1],
    ['You apologize to furniture when you bump into it.', 3, -1],
    ['You’ve dressed up to go to the supermarket. Or the post office. Because why not?', 4, 1],
  ];

  // Keyed by painting id. traits: one digit per trait in TRAITS order, 1 = the right pole.
  const LADIES = {
    '01': { traits: '10010', nick: 'The Private Investigator', tag: 'Don’t mess with her friends. She already knows where you live.',
      about: 'You’re the friend who shares her location with everyone and expects the same back. If someone doesn’t text back for a day, you don’t panic. You investigate. Give you a first name and a blurry photo and you’ll find anyone, anywhere: a monastery in the mountains, phone off, no address? Easy. You work alone, you pack light and you always have a plan. People feel safe with you, and a little bit scared of you, which is exactly the right ratio.',
      powers: ['Finds anyone, anywhere, with no address and no Wi-Fi', 'Remembers every birthday, every allergy and the full name of every ex', 'Always has a plan B (and a plan C, just in case)'],
      kryptonite: ['“Seen” with no reply', 'People who tell her to relax'],
      quote: 'Text me when you get home. Actually, no. Call me.',
      shop: 'Put Victoria on your wall and she’ll keep an eye on the whole room. Better than a security camera, and she looks better too.' },
    '02': { traits: '01110', nick: 'The Swamp Rebel', tag: 'Rules are suggestions, and she didn’t ask for suggestions.',
      about: 'You do things your way, and somehow your way works. Someone says “you can’t do that” and you’ve already done it twice. Life knocks you over, you get back up laughing, a bit muddy and louder than before. You can turn any disaster into a party trick (allegedly, a snake into a balloon dog), and you sing everywhere: in the shower, in the car, in the supermarket. The birds have opinions about it. Family gatherings are chaos, and you’re the reason why.',
      powers: ['Unbreakable. Genuinely, nothing gets her down', 'Turns any disaster into a party trick', 'Needs zero permission for anything'],
      kryptonite: ['Instructions', 'The quiet carriage on a train'],
      quote: 'Watch me.',
      shop: 'Stick Myona on your fridge and nobody will ever tell you what to eat again.' },
    '03': { traits: '10001', nick: 'The Muse With a Secret Plan', tag: 'Sitting very still. Planning twelve careers.',
      about: 'You moved to the South of France for the light and stayed for the croissants. From the outside you look calm, elegant and very good in that light, so people keep asking you to pose for their dreams. Inside there’s a painter, a songwriter, a dancer and a small oil paint business, all arguing about who goes first. You have a plan for every one of them, beautifully written in a notebook. This is your sign: stop holding still for other people and start one of them. We’re all rooting for you, Kristine most of all.',
      powers: ['Effortlessly chic, even when bored', 'Main-character lighting wherever she goes', 'Has a beautifully detailed plan for everything'],
      kryptonite: ['Actually starting', 'Being told to “hold still”'],
      quote: 'I could do that. I should do that. I’ll do that… next month.',
      shop: 'Hang Elvire where you’ll see her every morning, as a gentle reminder to start the thing.' },
    '04': { traits: '00110', nick: 'The Prickly Superpower', tag: 'What made you weird is what makes you magic.',
      about: 'For years you thought the thing that made you different was a problem. Plot twist: it’s your superpower. You can live on almost nothing, cook a feast out of three ingredients and turn what other people throw away into something beautiful. The wrong people simply bounce off you. Ouch. Your idea of a great weekend is a sunny windowsill, a project only you understand and nobody touching your hair.',
      powers: ['Thrives on very little. Like, actually very little', 'Built-in filter that keeps the wrong people away', 'Turns scraps into treasure (and bugs into paint)'],
      kryptonite: ['Hugs from strangers', 'Overwatering: plants and feelings'],
      quote: 'It’s not a flaw. It’s a feature.',
      shop: 'A Nopala sticker on your laptop: low maintenance, high protection.' },
    '05': { traits: '01101', nick: 'The Lovestruck CEO', tag: 'Married her favorite monster, then started a fashion brand.',
      about: 'You love hard, and then you build something. Your partner might be a little unusual (one eye, amazing personality), and that’s the whole point: you love people exactly as they are. Love made you brave. You quit the boring job and started making the thing you actually care about, out of whatever you could find. Sustainable, stylish and a little bit wild: that’s your brand, and your personality.',
      powers: ['Sees the beauty in everyone, and in everything (even snake skin)', 'Turns a hobby into a business before lunch', 'Always dressed for the occasion, even when there isn’t one'],
      kryptonite: ['Office jobs with a dress code', 'People who don’t recycle'],
      quote: 'It’s vintage. Well, it’s snake. Recycled snake.',
      shop: 'Celia would go for the limited edition print: only 11 exist, so it’s basically couture.' },
    '06': { traits: '00111', nick: 'The Unbothered Icon', tag: 'One good idea, a lifetime of royalties and a glass of red.',
      about: 'You knitted one little red hood, the whole world wanted one, and you’re still living off it. Respect. You love your people, but you love them best from a distance, with a glass of wine, a cigarette you swear is your last one and Françoise Hardy on the record player. The people you love have adventures in the woods. You hear about them on the phone, and honestly, that’s enough adventure for you.',
      powers: ['Has mastered the art of doing nothing, beautifully', 'Effortless 60s French elegance', 'Excellent at listening to other people’s drama'],
      kryptonite: ['Hiking', 'Phone calls before noon'],
      quote: 'Darling, I’d love to come, but I’m busy staying home.',
      shop: 'Isolda belongs above a record player. A glass of red in your hand is optional, but recommended.' },
    '07': { traits: '11001', nick: 'The Everywhere Woman', tag: 'Pandora on Monday, a Nobel Prize on Wednesday, Mars by Friday.',
      about: 'Your calendar reads like a sci-fi novel. You belong everywhere, you’ve done everything, and you still have a list. People find you exhausting and inspiring in equal amounts. Settling down? Maybe in another life. But you never miss your grandma’s birthday. It’s a week away from yours, and her village is the one place that fully charges your batteries.',
      powers: ['Fits in on any planet', 'Turns every trip into an achievement', 'Plans three continents ahead'],
      kryptonite: ['A 12-month lease', 'Free time'],
      quote: 'I’ll be home for the birthdays. Both of them.',
      shop: 'Birna travels, so her postcard should too. Send one to your grandma.' },
    '08': { traits: '01001', nick: 'The Late Bloomer Queen', tag: 'It’s never too late to start over and shine like crazy.',
      about: 'Everyone had a plan for your life. You had your own, you just took your time. Three proposals, three polite “no, thank you”s, and nobody was more relieved than you when everyone finally gave up. You wear all your jewelry at once, because every piece has a story, usually about a woman in your family. When you finally go, you go big, and your second act is better than most people’s first.',
      powers: ['Patience that pays off big', 'More is more', 'Turns family heirlooms into an empire'],
      kryptonite: ['Matchmaking aunties', 'Minimalism'],
      quote: 'I’m not late. Everyone else is early.',
      shop: 'Lupita’s print is the statement piece. Like her earrings: the bigger, the better.' },
    '09': { traits: '11101', nick: 'The Original Hippie', tag: 'Did it first, did it barefoot, and somehow got rich.',
      about: 'You were into it before it was cool, and you will mention it. You wore it first, you went there first, and you probably introduced two friends who are now married. You trust your gut, even with your last $10, and somehow it always pays off. Peace, love and a surprisingly good investment portfolio. Your house is full of cats, art and friends who came for a weekend in 1974 and never left.',
      powers: ['Lucky instincts, every single time', 'Makes everyone feel welcome', 'Knows the best market in every city'],
      kryptonite: ['Schedules', 'Anyone who says “it’s too risky”'],
      quote: 'Let’s just go. We’ll figure it out on the way.',
      shop: 'Poppy would go straight for an original. Trust your gut: it’s an investment.' },
    '10': { traits: '10100', nick: 'The Chill Extremist', tag: 'Out of breath on the stairs. Surfs with orcas.',
      about: 'You make no sense, and you love it. Stairs leave you breathless, but you’ll put on a 4mm wetsuit and surf ice-cold water next to seals and orcas. You skip every party for three years, then spend two months alone in the Panamanian countryside learning something new. People ask “but why?” and you just shrug, because you don’t owe anyone an explanation. Right now you’re probably drinking tea on a sand dune, and your phone is on silent.',
      powers: ['Calm in freezing water', 'Needs nobody’s approval', 'A great listener (mostly because she doesn’t talk)'],
      kryptonite: ['Stairs', 'Group plans', 'Explaining herself'],
      quote: 'I’m not antisocial. I’m just in Jordan.',
      shop: 'Coco’s pick: the temporary tattoos. Try something wild for a week, no explanations.' },
    '11': { traits: '11100', nick: 'The Jugaad Queen', tag: 'Three-second rule, chai radar, zero problems.',
      about: 'You can fix anything with what’s in your bag and make friends at any bus stop on Earth. You’ll eat any street food in the world (anti-parasite tablets on standby) and you wear your grandpa’s striped shirts better than he ever did. Rain? Great, free water for your paints. Your sketchbook has been to more countries than most passports, and your chai radar has never once been wrong.',
      powers: ['Built-in chai radar', 'Makes friends in any language', 'Can fix anything with a hair tie and a plastic bag'],
      kryptonite: ['Dress codes', 'Honestly, not much'],
      quote: 'It was only on the floor for two seconds.',
      shop: 'Gortensia’s sticker sheet goes straight onto your sketchbook. She’d want that.' },
    '12': { traits: '01011', nick: 'The No-Nonsense Diva', tag: '30 certificates a day, and fabulous at every one.',
      about: 'You’re the one who gets things done: 30 marriage certificates before lunch, translated, stamped and perfect. You say exactly what you think, and somehow it’s always a little funny and always right. You look fabulous every single day, even on a Tuesday at the office. People come from all over the world for what you do, and they leave a little bit scared and very impressed.',
      powers: ['Gets anything done by 5 pm', 'Always looks incredible', 'Opinions, officially stamped'],
      kryptonite: ['Incompetence', 'Unsolicited opinions (she has a motto about that)'],
      quote: 'No uterus, no opinion.',
      shop: 'Mariam’s print comes certified fabulous. No apostille needed.' },
  };
  // ponytail: nudges tuned on random answers so every lady comes up 6-10% of the time (Victoria's corner is the loneliest,
  // so she'd win 15% without one). tools/check.js prints the shares; re-tune if the statements or traits change.
  const BIAS = { '01': -0.23, '05': 0.07, '07': 0.07, '08': 0.07, '09': 0.07, '11': 0.02 };

  // answers: 15 numbers from 3 (agree) to -3 (disagree). Traits come out from -1 (left pole) to 1 (right pole).
  function result(answers) {
    const v = TRAITS.map(() => 0);
    QUESTIONS.forEach(([, t, s], i) => { v[t] += (s * answers[i]) / 9; });
    const fit = (id) => [...LADIES[id].traits].reduce((n, b, t) => n + v[t] * (b === '1' ? 1 : -1), BIAS[id] || 0);
    const ranked = Object.keys(LADIES).sort((a, b) => fit(b) - fit(a));
    return { traits: v, lady: ranked[0], runnerUp: ranked[1] };
  }

  const pct = (x) => Math.round(50 + 50 * Math.abs(x));
  // "83% Globetrotter" for each trait; a dead-even trait reads as the lady's side
  const readTraits = (traits, lady) => traits.map((x, t) => `${pct(x)}% ${TRAITS[t][x > 0 || (x === 0 && LADIES[lady].traits[t] === '1') ? 1 : 0]}`);

  if (typeof module !== 'undefined' && module.exports) return void (module.exports = { TRAITS, QUESTIONS, LADIES, result, readTraits });

  // ---------------------------------------------------------------- page
  const $ = (s, el = document) => el.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
  const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // the user's (up to) 3 strongest traits that lean the same way as their lady's
  const strongest = (traits, L) => traits.map((x, t) => ({ x, t, right: x > 0 }))
    .filter((o) => o.x !== 0 && o.right === (L.traits[o.t] === '1'))
    .sort((a, b) => Math.abs(b.x) - Math.abs(a.x)).slice(0, 3);
  const PHONE = matchMedia('(pointer: coarse)').matches; // phones get the share sheet (Instagram > Story), computers a download
  let story; // Promise<File>: the result as a 1080 x 1920 Instagram story picture, made as soon as the result shows
  const SCALE = [[3, 'Strongly agree'], [2, 'Agree'], [1, 'Slightly agree'], [0, 'Neutral'], [-1, 'Slightly disagree'], [-2, 'Disagree'], [-3, 'Strongly disagree']];
  const form = $('#quiz-form'), out = $('#result'), bar = $('#progress');
  const catalog = fetch('/products.json').then((r) => r.json());

  form.querySelector('.questions').innerHTML = QUESTIONS.map(([q], i) => `<fieldset class="q">
    <legend>${q}</legend>
    <div class="scale"><span class="end agree" aria-hidden="true">Agree</span>
      ${SCALE.map(([v, label]) => `<label class="dot s${Math.abs(v)} ${v > 0 ? 'yes' : v < 0 ? 'no' : 'meh'}"><input type="radio" name="q${i}" value="${v}" required><span class="sr">${label}</span></label>`).join('')}
      <span class="end disagree" aria-hidden="true">Disagree</span></div></fieldset>`).join('');

  const answered = () => QUESTIONS.filter((_, i) => form[`q${i}`].value !== '').length;
  form.addEventListener('change', (e) => {
    const q = e.target.closest('.q');
    if (!q) return; // the name fields
    q.classList.add('done');
    const n = answered();
    bar.style.setProperty('--p', `${(n / QUESTIONS.length) * 100}%`);
    $('.progress-text').textContent = `${n} of ${QUESTIONS.length}`;
    form.querySelector('[type=submit]').disabled = n < QUESTIONS.length;
    const next = [...form.querySelectorAll('.q')].find((f) => !f.classList.contains('done'));
    (next || $('.quiz-who')).scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = result(QUESTIONS.map((_, i) => Number(form[`q${i}`].value)));
    const who = { name: $('#who-name').value.trim(), instagram: $('#who-ig').value.trim() };
    // tell Kristine who took it (netlify/functions/quiz-taken.js); the result never waits for it
    fetch('/.netlify/functions/quiz-taken', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...who, lady: r.lady, traits: r.traits }) }).catch(() => {});
    const C = await catalog;
    out.innerHTML = render(r, C, who.name);
    story = makeStory(r, C);
    story.then((f) => { const img = $('.share-frame img'); img.src = URL.createObjectURL(f); img.hidden = false; })
      .catch((err) => { console.error(err); $('.res-share').remove(); }); // no picture, no share card
    form.hidden = true; $('.quiz-intro').hidden = true; out.hidden = false;
    scrollTo({ top: 0, behavior: 'auto' });
  });

  out.addEventListener('click', (e) => {
    if (e.target.closest('[data-share]')) shareStory();
    if (!e.target.closest('[data-retake]')) return;
    const keep = [$('#who-name').value, $('#who-ig').value];
    form.reset();
    [$('#who-name').value, $('#who-ig').value] = keep; // no need to type your name twice
    form.querySelectorAll('.q').forEach((q) => q.classList.remove('done'));
    form.querySelector('[type=submit]').disabled = true;
    bar.style.setProperty('--p', '0%'); $('.progress-text').textContent = `0 of ${QUESTIONS.length}`;
    out.hidden = true; form.hidden = false; $('.quiz-intro').hidden = false;
    scrollTo({ top: 0, behavior: 'auto' });
  });

  async function shareStory() {
    const file = await story;
    if (PHONE && navigator.canShare && navigator.canShare({ files: [file] })) {
      // the picture only: Instagram drops the image when text or a link comes with it
      try { return void (await navigator.share({ files: [file] })); } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // 1080 x 1920 story picture in her colour: signature, sticker, name, title, the user's top traits, where to take the quiz.
  // Instagram covers roughly the top 150 px and bottom 250 px with its own buttons, so everything sits between.
  async function makeStory({ traits, lady }, C) {
    const L = LADIES[lady], p = C.paintings.find((x) => x.id === lady), name = p.title.split(' ')[0];
    const load = (src) => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
    const [sticker, sig] = await Promise.all([load(`/img/p${lady}-sticker.webp`), load('/img/email/drop-signature.png'),
      document.fonts.load('100px "Bagel Fat One"'), document.fonts.load('700 40px Poppins')]);
    const W = 1080, H = 1920, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d');
    const fit = (weight, size, family, text, max) => { do g.font = `${weight} ${size}px ${family}`; while (g.measureText(text).width > max && (size -= 4) > 20); };
    const NAVY = '#141a45', LIME = '#c8ec1a', PINK = '#ffc2e0';

    g.fillStyle = p.colors.frame; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 640, 40, W / 2, 640, 760);
    glow.addColorStop(0, 'rgba(255,255,255,.22)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.drawImage(sig, (W - 560) / 2, 160, 560, (560 * sig.height) / sig.width);
    g.fillStyle = PINK; g.font = '700 38px Poppins'; g.fillText('WHICH GREEN LADY ARE YOU?', W / 2, 300);

    const sh = 620, sw = (sh * sticker.width) / sticker.height;
    g.save(); g.translate(W / 2, 650); g.rotate(-0.07);
    g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
    g.drawImage(sticker, -sw / 2, -sh / 2, sw, sh); g.restore();

    g.fillStyle = PINK; g.font = '700 42px Poppins'; g.fillText('MY GREEN LADY IS', W / 2, 1040);
    fit('400', 200, '"Bagel Fat One"', name, 940);
    g.fillStyle = NAVY; g.fillText(name, W / 2 + 10, 1215); g.fillStyle = LIME; g.fillText(name, W / 2, 1205);
    fit('400', 68, '"Bagel Fat One"', L.nick, 960); g.fillStyle = '#fff'; g.fillText(L.nick, W / 2, 1295);

    // top traits as lime pills, wrapped onto as many centred rows as they need
    g.font = '700 38px Poppins';
    const chips = strongest(traits, L).map((o) => `${pct(o.x)}% ${TRAITS[o.t][o.right ? 1 : 0]}`), cw = chips.map((t) => g.measureText(t).width + 56);
    const rows = [];
    chips.forEach((_, i) => { const r = rows[rows.length - 1]; if (r && r.reduce((n, j) => n + cw[j] + 20, cw[i]) <= 960) r.push(i); else rows.push([i]); });
    rows.forEach((r, k) => {
      let x = (W - r.reduce((n, j) => n + cw[j] + 20, -20)) / 2;
      const y = 1350 + k * 100;
      for (const j of r) {
        g.beginPath(); g.roundRect(x, y, cw[j], 80, 40);
        g.fillStyle = LIME; g.fill(); g.lineWidth = 6; g.strokeStyle = NAVY; g.stroke();
        g.fillStyle = NAVY; g.fillText(chips[j], x + cw[j] / 2, y + 53);
        x += cw[j] + 20;
      }
    });

    const foot = 'Take the quiz at kristinestefanija.com/quiz';
    fit('700', 36, 'Poppins', foot, 860);
    const fw = g.measureText(foot).width + 64;
    g.beginPath(); g.roundRect((W - fw) / 2, 1580, fw, 84, 42); g.fillStyle = NAVY; g.fill();
    g.fillStyle = LIME; g.fillText(foot, W / 2, 1635);

    const blob = await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('toBlob failed'))), 'image/jpeg', 0.92));
    return new File([blob], `my-green-lady-${name.toLowerCase()}.jpg`, { type: 'image/jpeg' });
  }

  function render({ traits, lady, runnerUp }, C, who) {
    const L = LADIES[lady], p = C.paintings.find((x) => x.id === lady);
    const name = p.title.split(' ')[0], other = C.paintings.find((x) => x.id === runnerUp).title.split(' ')[0];
    const why = strongest(traits, L).map((o) => `<strong>${pct(o.x)}% ${TRAITS[o.t][o.right ? 1 : 0]}</strong> (${TRAITS[o.t][o.right ? 3 : 2]})`);
    const sheet = C.stickerSheets.find((s) => s.paintings.includes(lady));
    const picks = [[`original:${lady}`, 'Go all in'], [`print:${lady}:full`, 'The smart move'], [`print:${lady}:postcard`, 'Send her to a friend'],
      [`sticker:${sheet.id}`, 'Stick her everywhere'], ['tattoos', 'Wear her for a week']]
      .map(([key, kicker]) => [key, kicker, window.Catalog.describe(C, key)]).filter(([, , d]) => !d.sold);
    const c = p.colors;
    return `<section class="res-hero" style="--frame:${c.frame}">
        <img class="res-sticker" src="/img/p${lady}-sticker.webp" alt="${p.title}" width="499" height="700">
        <div><p class="res-kicker">${who ? `${esc(who)}, your` : 'Your'} green lady is</p><h1>${name}</h1><p class="res-nick">${L.nick}</p><p class="res-tag">${L.tag}</p></div>
      </section>
      <div class="res-body" style="--frame:${c.frame};--fill:${c.fills[2]}">
        <div class="res-card"><h2>Your traits</h2>
          ${traits.map((x, t) => `<div class="trait"><p class="trait-read">${readTraits(traits, lady)[t]}</p>
            <div class="trait-track" aria-hidden="true"><span style="left:${50 + 50 * x}%"></span></div>
            <p class="trait-ends"><span>${TRAITS[t][0]}</span><span>${TRAITS[t][1]}</span></p></div>`).join('')}
          <p class="res-note">Jugaad: making it work with whatever you’ve got.</p></div>
        <div class="res-card"><h2>Why ${name}?</h2>
          <p>${why.length ? `You’re ${list(why)}. Just like her.` : `You sat right on the fence for every question, and so does ${name}: she keeps her options open.`}</p></div>
        <div class="res-card res-share">
          <div class="share-frame"><img alt="Your result as an Instagram story picture" width="1080" height="1920" hidden></div>
          <div class="share-text"><h2>Share it on your story</h2>
            <p>${PHONE ? 'Tap the button, pick Instagram, then Story.' : 'Download the picture, send it to your phone and post it to your Instagram story.'}
            Tag <strong>@kristinestefanija</strong> and add a link sticker to <strong>kristinestefanija.com/quiz</strong> so your friends can find their green lady too.</p></div>
          <button class="btn btn-pink" type="button" data-share>${PHONE ? 'Share to your story' : 'Download for your story'}</button>
        </div>
        <div class="res-card"><h2>This is you</h2><p>${L.about}</p><p class="res-quote">“${L.quote}”</p></div>
        <div class="res-two">
          <div class="res-card"><h2>Superpowers</h2><ul class="stars">${L.powers.map((x) => `<li>${x}</li>`).join('')}</ul></div>
          <div class="res-card"><h2>Kryptonite</h2><ul class="stars">${L.kryptonite.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        </div>
        <section class="story" aria-label="${name}’s story">${window.doodleFrame(p, `<h3>${name}’s story</h3><p>${p.story}</p>`)}</section>
        <div class="res-card"><h2>Kristine’s picks for you</h2><p>${L.shop}</p>
          <ul class="picks">${picks.map(([key, kicker, d]) => `<li><a href="/?open=${key}"><img src="/${d.img}" alt="" width="64" height="64" loading="lazy">
            <span><span class="pick-kicker">${kicker}</span><span class="pick-name">${d.name}</span></span><span class="pick-price">${money(d.price)}</span></a></li>`).join('')}</ul></div>
        <p class="res-runner">There’s a little bit of <strong>${other}</strong> in you too.</p>
        <div class="res-actions"><button class="btn" type="button" data-retake>Retake the quiz</button><a class="btn btn-lime" href="/#originals">Meet all 12 ladies</a></div>
      </div>`;
  }
})();
