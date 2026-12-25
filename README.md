# Khushbu Collection

An online jewellery shop with an admin panel. It runs on this computer, and it is ready to be hosted on Vercel.

## Start it

Double-click **Start Shop.bat**. The first start takes a few minutes. Your browser opens by itself when the shop is ready.

- Shop: http://localhost:3000
- Admin panel: http://localhost:3000/admin

The admin email and password are in the `.env` file in this folder (`ADMIN_EMAIL` and `ADMIN_PASSWORD`). Keep that file private. To stop the shop, press Ctrl+C in its window.

## Before you open to customers

1. **Prices and products.** Prices are the dollar prices from the UI specification multiplied by 85. Where the documents gave no price, the price is a placeholder. Change them under Admin, Products.
2. **Photos.** The jewellery pictures are computer-made. Replace them with photographs of your real pieces under Admin, Products. The home, About and "Wear them together" pictures are files in `apps/web/public/images`.
3. **Sample orders.** Press "Remove sample data" on the admin Overview page. Also review the sample promo code WELCOME10.
4. **Payments.** Put your Razorpay keys in `.env`. Test mode switches off as soon as they are there. In Razorpay, add the webhook `https://your-site/api/webhooks/razorpay` for `payment.captured` and `order.paid`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.
5. **Email.** Put your SendGrid, AWS SES or other SMTP details in `.env`. Until then emails are saved in `.data/outbox`.
6. **Policies.** Add your returns, privacy and terms pages. The documents did not include them.

Restart the shop after changing `.env`.

## Put it online with Vercel

1. In Vercel, import this repository. Next to **web** (Next.js), press **Import single project**. The root directory is `apps/web`. Do not import `api`: it runs inside the web project.
2. Under **Environment Variables**, import the file `.env.vercel` from this folder. It holds the online shop's admin sign-in and private keys, and it is never uploaded to GitHub. Without it the shop still opens, but nobody can sign in to the admin panel and checkout is closed. You can add it later and redeploy.
3. Press **Deploy**. The first build stops with "DATABASE_URL is missing in Vercel". That is expected.
4. Open the project's **Storage** tab, create a **Neon** database in **Singapore** and connect it to the project.
5. Under **Deployments**, redeploy. The build creates the tables, the 12 products and the admin account.

The online shop has its own database, so orders and changes on this computer do not appear there. Later settings (Razorpay, SMTP) go into Vercel's Environment Variables, followed by a redeploy. Vercel's free Hobby plan is for non-commercial use only, so a shop that sells needs the Pro plan. Sign-in rate limits are counted separately in each running copy of the server, so also consider Vercel's firewall rules when the shop gets busy.

## What is built, and what is not

| In the architecture document | Here |
|---|---|
| Next.js shop, Tailwind, your colours and fonts | Built |
| Node.js and Express API, PostgreSQL, Prisma | Built. A private PostgreSQL runs inside `.data` |
| Login with JWT in HTTP-only cookies, roles, rate limits, activity log | Built. Roles are customer, staff and admin |
| Razorpay | Built, but not tried with real keys. Stripe is not included |
| Order and customer emails with nodemailer | Built, but not tried with a real mail server |
| Shiprocket or Delhivery | Not connected. The admin types in the courier and tracking number |
| Cloudinary | Not connected. The shop resizes photos and converts them to WebP itself |
| Separate services, Kafka or RabbitMQ, Redis, search engine, read replica | One API with the same service boundaries, an in-memory cache and in-process events. This suits a new shop, and the parts can be split later |
| Privé points | Customers earn 1 point per ₹100. The documents do not say how points are spent, so spending is not built |

Orders hold their stock for 30 minutes while the customer pays. If payment does not arrive, the stock is released.

## For developers

```
apps/web    Next.js: shop in src/app/(shop), admin in src/app/admin
apps/api    Express: one file per service in src/services, database in prisma/schema.prisma
scripts     setup and launcher
```

- `npm run dev` starts everything with live reload.
- `npm run build` rebuilds the shop. Run it after changing code, then `npm start`.
- `npm test` runs the store tests. The shop must be running, because they use its database. They clean up after themselves.
- `npm run typecheck` checks both apps.
- The shop name is `STORE_NAME` in `.env`. The logo picture is `apps/web/public/images/logo.webp`.
- On Vercel the API runs inside the Next.js app (`apps/web/src/pages/api`, `apps/api/src/hosted.ts`). `EMBED_API=true` does the same on any computer.
- For other hosting: set `PUBLIC_URL`, `DATABASE_URL` and `EMBEDDED_DB=false`. If the shop and API run on different servers, also set `API_URL` and `WEB_INTERNAL_URL`.
