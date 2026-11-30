# Saving (ออมเงิน)

A personal saving app that runs in the browser and installs on phone or PC (PWA).

- Record income/revenue and expenses by typing them in or by scanning a receipt photo (OCR)
- Dashboard: monthly income, expense, net saved, saving rate, 6-month trend, expense by category, budget
- Accounts (bank, e-wallet such as TrueMoney, cash) with live balances. Transfers between banks and
  e-wallet top-ups move money between accounts and are never counted as income or expense. An
  optional transfer fee is paid from the source account and counted as an expense (category Fees)
- Saving goals with deposits/withdrawals, needed-per-month and projected finish date
- Thai and English UI, THB, Thai Buddhist-year dates on receipts are understood
- Data stays on the device (IndexedDB). Export CSV for Excel, back up and restore as JSON

## Run

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:5173.

## Other commands

| Command | What it does |
|---|---|
| `npm run dev:phone` | Dev server reachable from a phone on the same Wi-Fi |
| `npm test` | Unit tests (receipt and slip parsers, balances, summaries) |
| `npm run build` | Type-check and build to `dist/` (static files, host anywhere with HTTPS) |
| `npm run preview` | Serve the built app locally to test install/offline |

## Receipt OCR

OCR runs on the device with Tesseract (Thai + English). The first scan downloads the engine and
language data (about 15 MB) from a CDN; after that it is cached and works offline. Receipt photos
never leave the device. `src/ocr/parseReceipt.ts` finds the total (`ยอดสุทธิ`, `รวมทั้งสิ้น`,
`TOTAL`...), date and shop name; the form highlights the fields to double-check before saving.
`samples/test-receipt.png` is a sample receipt for trying it out.

## Transfer slips (สลิปโอนเงิน)

The same scan screen reads bank and e-wallet transfer slips (`src/ocr/parseSlip.ts`): amount, fee,
date, reference number, sender and receiver. `src/lib/slips.ts` then decides:

- sender is you, receiver is someone else: **expense** from your account
- sender is someone else, receiver is you: **income** into your account
- both are you (e.g. a top-up into TrueMoney): **transfer** between your accounts, fee as an expense

"You" is recognised by your name (Settings, "My name on transfer slips") and by the account digits
printed on slips (set per account). Pick many slips at once from the gallery to review and save them
together. Slips already saved (same reference number) are flagged so they are not counted twice.
`samples/slip-*.png` are sample slips.

**Share to the app (Android):** once the app is installed to the home screen, select slips in the
gallery or banking app, tap Share and choose Saving; they are scanned right away
(`public/share-target.js` receives them in the service worker). iPhone does not support this for web
apps, so use "Choose image" there.

**Duplicate guard:** every imported photo is fingerprinted (`src/lib/fingerprint.ts`). A photo or
slip reference that is already saved is marked "already saved"; a record with the same type, amount
and date is marked "maybe a duplicate"; the same photo twice in one batch is marked too. All of these
are unticked by default, so re-selecting a whole album never imports anything twice.

## Analysis

The Analysis tab compares 1, 3, 6 or 12 months with the period before: income, expense, net saved,
saving rate, average spend per day, spending and income by category, spending per day or month, by
day of week, who you pay the most, biggest expenses, and plain-language insights
(`src/lib/analysis.ts`). Transfers between your own accounts are left out; transfer fees count.

## Using it on a phone

Quick test on the same Wi-Fi: run `npm run dev:phone` on the PC and open the `Network:` address it
prints (for example `http://192.168.1.89:5173`) on the phone. Allow Node.js through Windows Firewall
if asked. Taking photos and picking slips from the gallery work this way; installing to the home
screen and offline mode need HTTPS.

For everyday use, deploy `dist/` to any static host with HTTPS (for example Netlify, Vercel,
Cloudflare Pages or GitHub Pages), open it on the phone and choose "Add to Home screen". Data lives
in each device's browser, so the phone and the PC have separate data (use Backup/Restore to move it).

## Git

Commit everything except what `.gitignore` excludes (`node_modules/`, `dist/`, `dev-dist/`).
`package-lock.json` should be committed. Your records are stored in the browser, not in these files.

## Note for this PC

Windows Application Control blocks Rollup's native binary here, so `package.json` overrides
`rollup` with its official WebAssembly build (`@rollup/wasm-node`). Keep that override.
