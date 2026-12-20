# Saporito Kitchen

A restaurant ordering demo built with Express, EJS, MySQL, and PayPal Checkout. It supports a menu, cart quantity changes, delivery details, order IDs, and PayPal Sandbox payments.

## Requirements

- Node.js 20.12 or newer
- MySQL or MariaDB
- PayPal Developer Sandbox app credentials for checkout testing

## Database setup

1. Create a database named `node_project` in phpMyAdmin or MySQL.
2. Import `database/schema.sql` to create the `products`, `orders`, `order_items`, and `payments` tables.
3. Import `database/seed-products.sql` to add the sample menu. It contains menu rows only.
4. For an existing database, run `database/fix-order-id-range.sql` to preserve orders and expand order IDs.
4. For an existing database, run `database/update-promotions.sql` to set the exact 20% and 15% demo sale prices.

The SQL files do not contain customer, order, or payment records.

## Local setup

1. Install dependencies with `npm install`.
2. Review the environment variable reference below for the app settings.
3. Set a long random `SESSION_SECRET` and your local database values in `.env`.
4. Add your PayPal Sandbox Client ID and Client Secret to `.env`. Keep the Client Secret private.
5. Start the app with `npm start`, then open `http://localhost:8080`.

PayPal Sandbox uses test accounts and does not move real money. The server creates and captures PayPal orders and confirms the captured amount before marking an order paid. The browser Client ID is public configuration; the Client Secret stays on the server.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Web server port (defaults to `8080`) |
| `SESSION_SECRET` | Secret used to sign session cookies; required |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection settings |
| `PAYPAL_ENV` | `sandbox` for testing; `live` only when intentionally going live |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | PayPal app credentials for the selected environment |
| `PAYPAL_CURRENCY` | Currency code (defaults to `USD`) |

For a hosted Sandbox demo, configure these values in the host's private environment settings. Do not commit `.env` or paste secrets into GitHub. Each person running a clone can create their own `.env` with their own Sandbox credentials.

## Notes

This is an internship/demo project. Before accepting real orders, the restaurant owner should configure a production database, review privacy and operational requirements, and intentionally switch PayPal to Live with the merchant's own credentials.

## PayPal Sandbox testing

To test PayPal checkout, use your own PayPal Sandbox Business app and a Personal Sandbox buyer account. Sandbox payments use simulated money. Cash on Delivery can be tried without PayPal.
