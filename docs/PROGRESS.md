# GMP SHOP: progress and handover

Last updated: 2 January 2027.

This document records what is built, what is live, what is blocked, and what to do next.
It is meant for the shop owner and for anyone who picks the project up later.

## 1. Overview

- **Shop:** GMP SHOP (Grace Mercy and Peace Shop), Kenya, prices in KSh.
- **Website:** static HTML, CSS and JavaScript, no build step. Hosted on Vercel at gmpshop.vercel.app, deployed from the `main` branch of the owner's GitHub repository.
- **Backend:** Supabase project `mm-happy-shop` (id `pneobqhebdmwiarfdtsw`). Postgres with row-level security, plpgsql functions, Edge Functions, and pg_cron.
- **Outside services:**
  - EmailJS: owner and customer emails. Working and tested.
  - Africa's Talking: SMS. Blocked (see section 5).
  - Paystack: online card and M-Pesa payments. Working in test mode.

## 2. What is built and working

### Catalogue and cart
- Products are managed in the admin page. Each product has photos, price, stock and an on/off switch.
- The cart shows product photos. Quantity cannot go above the stock shown in admin.
- Stock is reduced by the database when an order is placed, and restored for unpaid online orders that expire.

### Checkout
- Delivery choices:
  - **Pickup station.** Per-area stations: Kalobeyei Village 1, 2 and 3 (free); Kakuma 1 (KSh 150), Kakuma 2, 3 and 4 (KSh 100 each).
  - **Home delivery.** Kalobeyei only, KSh 20. It stays available even when all Kalobeyei stations are switched off.
  - **Pick up at shop.**
- Ready time: 5 hours for Kalobeyei, 12 hours for Kakuma. Working hours are 08:00 to 16:00 Kenya time. An order outside those hours is ready at 08:00 the next working day.
- Payment options on the page:
  - **Pay online with Paystack (card or M-Pesa).** The default. Completes the order automatically.
  - **Pay by M-Pesa when collecting.** Only with a pickup station. Paid in person; the admin records it manually. Admins cannot yet record a payment in the admin page (see section 5).
  - The manual M-Pesa and bank transfer options were removed from the page because they do not complete orders automatically. Their confirmation-page code is still there but cannot be reached. Cash is not offered.
- After placing an order, the customer sees an animated green checkmark with "Success".

### Admin page (`admin.html`)
- Admin sign-in only (role `admin`). Sign in at https://gmpshop.vercel.app/admin.html.
- Products: add, edit, stock, on/off.
- Orders: view, status, payment status.
- Pickup stations: one on/off button per station. Home delivery is not affected by these switches.
- "View shop" opens the shop in a new tab, so the admin tab stays open.

### Partner page (`partner.html`)
- Sign-in for pickup-station staff (role `partner`). They see only orders for their own station.
- They can mark an order ready or collected. Both actions send a customer SMS through the queue.

### Repair bookings
- `repairs.html` saves bookings and sends emails through EmailJS.

### Emails (EmailJS): working and tested
- The shop owner receives an email for each order and repair booking. The owner's inbox is set inside the EmailJS template, not in the website code.
- The customer receives an order confirmation when they give an email address.

### Online payment (Paystack): working in test mode
- Flow:
  1. The order is placed with status `awaiting_payment` and payment status `unpaid`. Stock is reserved.
  2. The customer pays in the Paystack window.
  3. The `paystack-verify` Edge Function asks Paystack directly whether the payment succeeded and the amount matches. It does not trust the browser.
  4. If both are correct, `mark_order_paid` marks the order paid and queues the pickup SMS.
- Unpaid online orders are cancelled after 30 minutes by a scheduled job (every 5 minutes), and their stock is returned.
- The customer can press "Pay now" to try again while the order is held.
- Paystack needs an email address from the customer. The checkout checks this in the browser and in the database.

## 3. Database and functions

Run in this order on a fresh project (all of these are already applied to mm-happy-shop):

1. `supabase/schema.sql`: base tables.
2. `supabase/pickup-stations.sql`: roles, pickup stations, partner rules, SMS queue.
3. `supabase/home-delivery.sql`: home delivery fee.
4. `supabase/pickup-areas.sql`: one station row per area. Its order function was later updated so home delivery does not depend on the `active` flag (applied).
5. `supabase/sms-sender.sql`: SMS queue columns and the `send-sms` schedule (every minute).
6. `supabase/paystack.sql`: payment status columns, `mark_order_paid`, and the 30-minute cancellation schedule.

Edge Functions (deployed):

| Function | Purpose | JWT check |
|---|---|---|
| `send-sms` | Sends queued SMS through Africa's Talking. Called by a schedule with a secret header. | Off (protected by `SMS_CRON_SECRET`) |
| `paystack-verify` | Confirms a Paystack payment and marks the order paid. | Off |

Secrets in Supabase (names only, values are never written here):
- `AT_USERNAME`, `AT_API_KEY`, `SMS_CRON_SECRET`. `AT_SENDER_ID` and `AT_SANDBOX` are not set.
- `PAYSTACK_SECRET_KEY`. Currently the **test** secret key.

## 4. Configuration in the website

`js/config.js`:
- `BACKEND`: Supabase URL and publishable key. These are public by design.
- `EMAILJS`: public key, service id and two template ids. Public by design.
- `PAYSTACK`: public key. Currently the **test** public key.

`js/products.js`:
- `STORE` holds the shop details. **Still placeholders:** shop phone, shop email, address, M-Pesa number or paybill and account name, bank details, and the home-delivery fee placeholder of 5 used outside Kalobeyei.

Never put secret keys in website files or in git. Secret keys go only in Supabase Secrets.

## 5. Blocked or open

### SMS (Africa's Talking): blocked
- The SMS sender is set up and runs, but Africa's Talking returned `UserInBlacklist` for test numbers, so messages fail after 3 attempts.
- Account balance: KES 10 (Basic plan). Top-up is needed.
- Sender ID "GMP SHOP" is not yet approved. Until it is approved, messages may not be delivered as expected.
- A support email was drafted. It has not been confirmed as sent.
- Next steps: send the support email, top up, get the sender ID approved, then test with a number that is not blocked.

### Direct M-Pesa (Safaricom Daraja): paused
- The owner decided to pause this and continue with Paystack. Reason: Daraja is not ready yet.
- Nothing from it is live. The code is not in the repository.
- The unfinished code is kept outside the repo, in the session scratchpad folder: `mpesa-paused/` (the SQL migration `mpesa.sql` and three Edge Functions).
- When restarting: create the Daraja sandbox app, add the Daraja secrets in Supabase, run `mpesa.sql`, deploy the three functions with JWT off, then add the checkout option behind a config flag.

### Paystack go-live
- Still in test mode. Before taking real money:
  1. Verify the business on Paystack.
  2. Switch the Paystack secret key in Supabase Secrets to the live key.
  3. Switch the public key in `js/config.js` to the live key.
  4. Run one live payment with a small amount and confirm the order is paid and the pickup SMS is queued.

### Recording pay-on-collection payments
- The admin page can change an order's status, but it cannot mark the payment as received. Collected orders stay "unpaid" until this is added.
- Planned: a "Mark as paid" button in admin for orders with payment "collect", which sets the payment status to paid and the time paid.

### Shop data
- Fill in the `STORE` placeholders in `js/products.js` (section 4).
- Restock products, or add them, through admin.
- Delete test orders before launch.

## 6. Git

- Project repository: the owner's own copy on GitHub. The shop setup work was merged to `main` through PR #1 in the owner's repository, and the live site was checked after the merge.
- Working branch: `supabase-shop-setup`. The working tree was clean at the time of this document.
- Do not commit secrets. Commits use the owner's git identity.

## 7. Suggested next steps (in order)

1. Finish Paystack end-to-end in test mode: one order per delivery type, and check the confirmation, emails and owner inbox.
2. Fill in the `STORE` details and restock products.
3. Resolve the Africa's Talking block, top up, and get the sender ID approved.
4. Take Paystack live (section 5).
5. Later: come back to direct M-Pesa (section 5) and tidy the code.
