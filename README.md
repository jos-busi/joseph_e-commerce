# GMP SHOP (Grace Mercy and Peace Shop)

A simple e-commerce website for a small sports shop. It sells sportswear, T-shirts, shirts, trousers, shoes, and footballs, and takes bookings for football and shoe repairs.

It is plain HTML, CSS, and JavaScript with no build step and no dependencies.

## Run it

Open `index.html` in a browser. Nothing needs to be installed.

To put it online, upload the whole folder to any static host (GitHub Pages, Netlify, Cloudflare Pages, or the web hosting you already use).

## Pages

| File | What it does |
| --- | --- |
| `index.html` | Shop: category filter, search, sorting, add to cart |
| `cart.html` | Cart: change quantities, remove items, see totals |
| `checkout.html` | Checkout: customer details, delivery or pickup, payment choice, order confirmation |
| `repairs.html` | Repair services list and booking form |

## Set up for your business

Edit `js/products.js`:

- **`STORE`**: shop name (short and full), currency symbol, phone, email, address, WhatsApp number, and delivery fee.
- **`CATEGORIES`**: the product categories shown in the filter.
- **`PRODUCTS`**: your products (name, category, price, sizes, icon, colour, description). Copy an entry to add a product.
- **`REPAIR_SERVICES`**: your repair services and starting prices.

## How orders work

This is a front-end build. There is no server and no payment gateway yet, so:

- Carts, orders, and repair bookings are saved in the customer's browser (`localStorage`).
- The customer sends the order to you by **WhatsApp** (if `whatsapp` is set in `STORE`) or **email**. The message contains the full order or booking.
- Payment is cash on delivery or pickup, or bank transfer. Bank details are shown on the confirmation page, and you can edit them in `checkout.html`.

To take card payments and keep orders on a server, you will need a backend (for example Supabase, Firebase, or Node.js) and a payment provider such as Stripe or Paystack. That is a separate piece of work.
