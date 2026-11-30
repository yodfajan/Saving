# Product

## Register

product

## Users

The owner and their family, each on their own phone (mostly Android, some iPhone), sometimes on a PC. They record money in short moments: right after paying at a shop, after a bank transfer, or when a slip lands in the gallery. Some family members are less tech-savvy and use the app in Thai. Many entries come from photos (shop receipts, bank and e-wallet transfer slips) rather than typing.

## Product Purpose

Saving tracks and analyzes income and expenses, with saving goals and on-device OCR for receipts and slips. There are no bank accounts to manage: moving money between your own accounts (a bank transfer to yourself, a TrueMoney top-up) is not income or expense and is not recorded; only a transfer fee counts as an expense. Money put aside (investments, the emergency fund, savings) is its own type, "Saving": it is never an expense and shows as part of what was saved. Paying the credit card bill is an expense category. (An optional, off-by-default setting can show accounts, balances and transfers.) Data never leaves the device, with one opt-in exception: if the user saves their own Anthropic API key, each scanned photo is sent to Claude to be read (better with blurry photos and Thai names, and it suggests a category); without a key, or if that fails, the photo is read on the device. Duplicate blocking works the same either way. Success means every baht of income and spending is recorded with almost no typing, nothing is counted twice, and the Analysis tab makes it obvious where money goes and whether the family is saving.

## Brand Personality

Calm, trustworthy, clear. It should feel like a well-made banking app that puts the family in control: quiet surfaces, confident numbers, plain Thai and English copy, no drama. Encouragement is gentle and factual ("You saved 28% this month"), never noisy.

## Anti-references

- Generic AI template: identical card grids, gradient accents, decorative big-number hero blocks.
- Cluttered bank apps: promo banners, carousels, many competing buttons and menus on one screen.
- Childish or gamified finance: mascots, confetti, points, badges.
- Cold spreadsheets: raw tables, tiny gray text, no visual guidance.

## Design Principles

1. Capture first: the fastest path is a photo or a share, and the form only asks for what OCR could not read with confidence.
2. Money is never silently wrong: own-money transfers are never counted as spending, duplicates are blocked, and anything the app guessed is visibly marked for checking.
3. Calm by default: one clear primary action per screen, restrained color, numbers carry the hierarchy.
4. Family-proof: Thai-first wording, large tap targets, no hidden gestures, no jargon.
5. Private by design: everything stays on the device, and the UI says so where it matters (scanning, backup). When AI reading is on, the scan screen says plainly that photos go to Claude.

## Accessibility & Inclusion

- WCAG 2.2 AA: text contrast, 44px touch targets, labelled controls, screen-reader friendly.
- Color blindness: never rely on red/green alone for income vs expense or good vs bad; pair with sign, icon or text.
- Bright sunlight: often used outdoors at shops, so light mode needs strong contrast and must not depend on subtle tints.
- Respect reduced motion and large system font sizes where possible.
