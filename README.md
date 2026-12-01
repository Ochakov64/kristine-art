# Kristine Stefanija · Shop

Art shop for kristinestefanija.com: originals, prints, sticker sheets and temporary tattoos.
Static site on Netlify (`index.html`, `shop.css`, `shop.js`) with a Stripe checkout function.

## Edit products

`products.json`: painting titles, `"sold": true` when an original sells, prices (in cents), and which paintings go on each sticker sheet.

## Rebuild images

Put paintings in `art/` as `01.jpg` … `12.jpg` (one entry per painting in `products.json`), then:

    python tools/build_assets.py      # needs pillow numpy opencv-python-headless rembg

This writes everything in `img/`: web sizes, cut-outs for the animations, sticker-sheet and tattoo mockups.
Hand photo for the tattoo mockup: Julen Nielfa Gracia on Unsplash (Unsplash License).

## Checkout

Set `STRIPE_SECRET_KEY` in Netlify → Site configuration → Environment variables. Until then the cart shows
"Online checkout opens soon". Shipping countries are listed at the top of `netlify/functions/checkout.js`.
Orders and receipts appear in the Stripe dashboard.

    node tools/check.js               # pricing + checkout checks
