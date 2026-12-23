# Ocote, a 3D cabin configurator

Choose the size, wood, windows, roof and interior of a timber cabin. It changes in 3D as you go, by day or by night, and the price follows. Then save it, share it, download a quote and reserve it with a test deposit.

**[Try it live](https://ocote-cabins.vercel.app/en)** · [Versión en español](README.es.md)

![Home page with a larch cabin in a clearing](docs/home.webp)

> Demonstration project. Ocote is not a real company, the prices are examples and no real payments are taken.

## What it does

- **3D designer.** 2,592 possible cabins, built in code with no model files. Each cladding board is real geometry, cut around the windows.
- **Day to night.** One slider moves the sun, sky, lamps and shadows. The roof lifts off to show the furnished interior.
- **Live price.** Every option shows what it would add or take away.
- **Saved designs.** A short link keeps the cabin and the price it had that day.
- **PDF quote.** An elevation and a floor plan, drawn from the same measurements as the 3D scene.
- **Test payments.** Stripe Checkout in test mode, or a clearly labelled simulated page when there is no key.
- **Order panel.** Status changes, history and totals, plus a read-only view with sample orders.
- **English and Spanish**, on phones and computers.

![Designer at night with a charred cedar cabin](docs/designer.webp)

![Order panel with sample orders](docs/panel.webp)

## Stack

Next.js 16, React 19, TypeScript, Three.js, Node.js, PostgreSQL with Drizzle, Stripe, Vitest and Playwright.

## Run it

You need Node.js 22 and Docker (or your own PostgreSQL).

```bash
docker compose up -d
npm install
cp .env.example .env.local
# Set SESSION_SECRET with the output of: openssl rand -hex 32
npm run db:migrate
npm run db:seed        # sample orders for the panel
npm run dev            # http://localhost:3000
```

For your own access to the panel, run `npm run panel:password -- "a long password"` and copy the line it prints into `.env.local`.

To pay through Stripe, add a test key and forward the webhook:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Live keys are refused at startup on purpose.

## How it is built

```
src/domain      Cabin model, measurements, prices, order steps. No framework code.
src/scene       Three.js: cabin, landscape, sky and the stage that draws them.
src/server      Database, orders, payments, sessions, limits, PDF.
src/components  Interface.
src/app         Pages and API routes.
src/i18n        English and Spanish text, checked against each other in the tests.
```

**One set of measurements.** `src/domain/geometry.ts` describes the walls, openings and rooms. The 3D scene, the floor plans on the site, the option icons and the PDF all read from it, so they cannot disagree.

**Prices are decided on the server.** The browser sends the cabin, never an amount. Money is stored in whole cents, and a saved design keeps its quote.

### Speed

- Pages are static. Three.js loads afterwards, and a still picture of the same view shows until the first frame.
- Repeated parts are instanced and static ones are merged: the default scene takes 82 draw calls, shadows included.
- Drawing stops when nothing moves, when the tab is hidden and when the scene is off screen. Shadows are only redrawn when something changes.

### Security

- Input is validated with strict schemas, with a size limit and a same-origin check on every write.
- Stripe webhooks are checked by signature, handled once per event, and compared with the amount of the order.
- Order pages use a 32-character random token. The panel uses a signed, HTTP-only, same-site cookie and a scrypt password hash.
- Request limits live in PostgreSQL and store a keyed hash, never the address.
- Content Security Policy on every page, with a nonce per request in the panel.

### Accessibility

Options are native radio buttons and checkboxes, dialogs are native too, and the view can be turned with buttons. With reduced motion the cabin stays still. Without WebGL the designer still works, with prices and quotes.

## Tests

```bash
npm test            # prices, geometry, payments and orders, against PostgreSQL
npm run build && npm run test:e2e
```

The server tests use the database in `TEST_DATABASE_URL`, or `ocote_test` on the local server.

`npm run stills` renders the site's pictures again from the 3D scene, with the development server running.

## Deploy

The site needs a server and a database, so static hosting such as GitHub Pages is not enough. With Vercel and Neon:

1. Create a PostgreSQL database in Neon and copy its connection string.
2. Import this repository in Vercel. It detects Next.js by itself.
3. Connect both with Neon's Vercel integration, which sets `DATABASE_URL` for you, and add `DEMO_PANEL=true`. Sessions are signed with a key derived from the database password unless you set `SESSION_SECRET`. Add `APP_URL` too if you use your own domain. `ADMIN_PASSWORD_HASH` opens the panel for the owner.
4. Deploy. Each deployment runs the migrations and renews the sample orders.
5. For Stripe, add a webhook in test mode to `/api/stripe/webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`.

Any other host that runs Next.js works too. The request limits trust `X-Real-IP` and `X-Forwarded-For`, so the site should sit behind a proxy that sets them.

## License

[MIT](LICENSE), by Juan Pablo Meza. The fonts, Bricolage Grotesque and Public Sans, use the SIL Open Font License.
