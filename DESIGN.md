---
name: Saving
description: A family money book for income, spending, transfers and slips, read on the phone in any light.
colors:
  tamarind: "oklch(0.46 0.115 50)"
  tamarind-wash: "oklch(0.945 0.03 65)"
  passbook-paper: "oklch(0.972 0.007 80)"
  page-white: "oklch(0.993 0.004 80)"
  rice-husk: "oklch(0.94 0.009 80)"
  ledger-ink: "oklch(0.23 0.012 60)"
  faded-ink: "oklch(0.4 0.012 60)"
  pencil-grey: "oklch(0.5 0.012 60)"
  ruled-line: "oklch(0.885 0.01 80)"
  field-edge: "oklch(0.64 0.012 70)"
  income-blue: "oklch(0.55 0.15 255)"
  spent-charcoal: "oklch(0.42 0.02 60)"
  gain-green: "oklch(0.47 0.12 150)"
  loss-red: "oklch(0.5 0.17 27)"
  check-wash: "oklch(0.95 0.055 95)"
  check-edge: "oklch(0.6 0.13 75)"
  tamarind-night: "oklch(0.76 0.12 65)"
  passbook-night: "oklch(0.17 0.008 60)"
  page-night: "oklch(0.215 0.009 60)"
  ink-night: "oklch(0.95 0.008 80)"
typography:
  display:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: "2.6rem"
    fontFeature: "tnum"
  headline:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
  title:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  body:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  label:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.3rem"
  caption:
    fontFamily: "Noto Sans Thai, Leelawadee UI, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1.1rem"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  section: "32px"
components:
  button-primary:
    backgroundColor: "{colors.tamarind}"
    textColor: "{colors.page-white}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "48px"
  input-field:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
    height: "48px"
  input-field-needs-check:
    backgroundColor: "{colors.check-wash}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.md}"
  segmented-track:
    backgroundColor: "{colors.rice-husk}"
    rounded: "{rounded.md}"
    padding: "4px"
  segmented-option-selected:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "44px"
  category-chip:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.faded-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.md}"
    height: "64px"
  category-chip-selected:
    backgroundColor: "{colors.tamarind-wash}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.md}"
  list-row:
    textColor: "{colors.ledger-ink}"
    typography: "{typography.body}"
    height: "56px"
  nav-bar:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.faded-ink}"
    typography: "{typography.caption}"
    height: "56px"
  nav-add-button:
    backgroundColor: "{colors.tamarind}"
    textColor: "{colors.page-white}"
    rounded: "{rounded.full}"
    size: "48px"
  toast:
    backgroundColor: "{colors.ledger-ink}"
    textColor: "{colors.passbook-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "48px"
---

# Design System: Saving

## 1. Overview

**Creative North Star: "The Quiet Passbook"**

Saving looks and behaves like a Thai bank passbook (สมุดบัญชี) that a family keeps on the kitchen shelf: warm paper, dark ink, every line accounted for, one stamp of colour where something needs doing. It is calm and official without being cold. Numbers carry the hierarchy; the interface around them steps back. People open it for ten seconds at a market stall in midday sun, or for ten minutes on the sofa at night, so the light theme is built for glare and the dark theme follows the phone at night.

Density is moderate and predictable: a 16px page gutter, 56px list rows, 48px fields and buttons, 32px between sections, 12px inside groups. Screens are single-column on the phone, centred in a 512px column on larger screens. Surfaces are flat; depth comes from warm tonal steps between paper, page and husk, never from heavy shadows. Motion is limited to state: a 150ms colour change on selection, a 200ms ease-out rise for the confirmation toast, nothing else, and none at all under reduced motion.

The system explicitly rejects what PRODUCT.md names: the **generic AI template** (identical card grids, gradient accents, decorative big-number hero blocks), the **cluttered bank app** (promo banners, carousels, many competing buttons), **childish or gamified finance** (mascots, confetti, points, badges) and the **cold spreadsheet** (raw tables, tiny grey text, no visual guidance).

**Key Characteristics:**
- Warm paper neutrals, deep ledger ink, one Tamarind accent.
- One primary action per screen, everything else quiet.
- Money figures in tabular numerals; the month or the balance is the headline.
- Every guessed value from OCR is visibly marked for checking.
- 44px minimum tap targets everywhere, AA contrast in both themes.

## 2. Colors

A restrained, warm palette: tinted paper and ink neutrals, a single Tamarind accent, and a small reserved set of data and state colours.

### Primary
- **Tamarind** (oklch(0.46 0.115 50)): the colour of ripe tamarind pulp. Used only for the primary button on a screen, the round Add button in the nav, the selected tab, chip or account, links, focus rings and the "kept" part of the spend bar. White text on it reaches 7.1:1. In the dark theme it becomes **Tamarind at Night** (oklch(0.76 0.12 65)) with dark text.
- **Tamarind Wash** (oklch(0.945 0.03 65)): the soft fill behind a selected chip or the Scan pill. Tamarind text on it still reaches 6.3:1.

### Neutral
- **Passbook Paper** (oklch(0.972 0.007 80)): the page background. Warm, never pure white.
- **Page White** (oklch(0.993 0.004 80)): raised surfaces such as list panels, inputs and the nav bar.
- **Rice Husk** (oklch(0.94 0.009 80)): the second neutral layer: segmented-control tracks, empty progress tracks, hover fills.
- **Ledger Ink** (oklch(0.23 0.012 60)): primary text and money figures (15.6:1 on paper).
- **Faded Ink** (oklch(0.4 0.012 60)): labels, secondary text, inactive nav items (8.5:1).
- **Pencil Grey** (oklch(0.5 0.012 60)): captions, hints, timestamps (5.5:1). The lightest text colour allowed.
- **Ruled Line** (oklch(0.885 0.01 80)): hairline dividers between rows and around panels. Decorative only.
- **Field Edge** (oklch(0.64 0.012 70)): the 1px border of inputs and secondary buttons, kept at 3:1 so a field is findable in sunlight.

### Data and state
- **Income Blue** (oklch(0.55 0.15 255)) and **Spent Charcoal** (oklch(0.42 0.02 60)): the two chart series. Expense is a quiet charcoal on purpose; spending is information, not alarm.
- **Gain Green** (oklch(0.47 0.12 150)) and **Loss Red** (oklch(0.5 0.17 27)): positive amounts and negative balances, always paired with a + or - sign and never used alone.
- **Check Wash** (oklch(0.95 0.055 95)) with **Check Edge** (oklch(0.6 0.13 75)): the "please check, read by OCR" state on a field, plus warning notes.
- **Category palette**: eight fixed hues for category and account identity (blue, orange, aqua, yellow, magenta, green, violet, red), defined as theme-aware CSS variables (`--cat-1` to `--cat-8`) with separate dark-mode steps. They tint 40px icon badges and progress bars; they are never text colours.

### Named Rules
**The One Stamp Rule.** Tamarind appears on at most one large element per screen (the primary button) plus small selection marks. If two Tamarind buttons are visible at once, one of them is wrong.

**The Sunlight Rule.** No text lighter than Pencil Grey, no field border lighter than Field Edge. If it cannot be read at a market stall at noon, it does not ship.

**The Sign-Not-Colour Rule.** Income, expense, gain and loss are always told by sign, icon or word first; colour only confirms.

## 3. Typography

**Body Font:** Noto Sans Thai (with Leelawadee UI, system-ui, -apple-system, Segoe UI)

**Character:** One humanist sans that handles Thai and Latin with the same calm voice. No display face: the hierarchy comes from size and weight, and money gets tabular figures so columns line up like a passbook.

### Hierarchy
- **Display** (700, 2.25rem, 2.6rem): one money figure per screen, such as "kept this month", total balance, or an account balance. Tabular numerals.
- **Headline** (700, 1.5rem, 2rem): the page title. On Home the month name is the headline.
- **Title** (600, 1.25rem, 1.75rem): goal names and goal percentages.
- **Body** (400, 1rem, 1.5rem): row titles, amounts in lists, form input text, buttons. Prose stays under 65 to 75 characters per line.
- **Label** (500, 0.875rem, 1.3rem): field labels, section links, segmented options, toast text.
- **Caption** (400, 0.75rem, 1.1rem): hints, dates, nav labels, chart axes. Never smaller than 12px.

### Named Rules
**The Figure-First Rule.** On every screen the most important number is the biggest text. Headings never outsize the money they describe.

**The No-Shrinking Rule.** Nothing below 12px, and form inputs stay at 16px so phones never zoom.

## 4. Elevation

Flat by default. Depth comes from tonal layering: Passbook Paper as the page, Page White for panels and fields, Rice Husk for tracks and pressed states. Hairline Ruled Lines separate rows instead of shadows. Shadows appear only where an element genuinely floats above content.

### Shadow Vocabulary
- **Selected segment** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.05)`): lifts the chosen option in a segmented control off its Rice Husk track.
- **Floating Add button** (`box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)`): the round Add button that sits above the nav edge.
- **Toast** (`box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`): the confirmation that floats above the nav.

### Named Rules
**The Paper-Not-Plastic Rule.** Panels are never shadowed. If a list or card has a drop shadow, it looks like a 2015 app; use a Ruled Line border instead.

## 5. Components

Quiet and sturdy: large, solid, easy to hit, never flashy. Every control is dependable for a family member using one thumb outdoors.

### Buttons
- **Shape:** gently rounded rectangle (12px radius), at least 48px tall.
- **Primary:** Tamarind fill, Page White text, Body type at 600 weight, 12px by 16px padding. One per screen: Save, Scan a slip or receipt, Top up.
- **Secondary:** Page White fill, 1px Field Edge border, Ledger Ink text. Used for Choose photos, Cancel, the three quick actions under Scan.
- **Text link:** Tamarind label text with a 44px tap area and underline on hover.
- **Icon button:** 44px circle, Faded Ink icon, Rice Husk fill on hover or press; Loss Red for delete.
- **Focus:** 2px Tamarind outline offset by 2px on every interactive element.

### Chips
- **Category chip:** 64px tall tile with a 32px tinted icon circle above a caption, Ruled Line border on Page White. Selected: Tamarind border on Tamarind Wash, label in Ledger Ink at 600.
- **Account chip (only with the optional accounts setting):** horizontal swipe row of chips showing a line icon, the account name and its balance. Selected: Tamarind border on Tamarind Wash. No visible scrollbar; the cut-off chip at the edge signals more.
- **Status badge:** pill on Check Wash ("Already saved", "Maybe a duplicate", "Check type") with a warning icon.

### Cards / Containers
- **Corner Style:** 16px radius.
- **Background:** Page White on Passbook Paper.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px Ruled Line.
- **Internal Padding:** 16px. List panels use 16px side padding with full-height rows inside; never a card inside a card.

### Inputs / Fields
- **Style:** Page White fill, 1px Field Edge border, 12px radius, 48px tall, Body type; the amount field uses Headline size and tabular figures.
- **Focus:** border turns Tamarind with a 2px Tamarind ring at 30% opacity.
- **Needs check:** Check Wash fill with Check Edge border and a "please check, read by OCR" caption, cleared once the user edits the field.
- **Error:** Loss Red caption under the field, announced with role alert; the field keeps its value.

### Navigation
- **Bottom bar:** Page White with a Ruled Line top border, five items (Home, Analysis, Add, Records, Goals; Accounts replaces Goals only when the optional accounts setting is on). Each item is 56px tall with a 22px line icon above a 12px caption. Inactive is Faded Ink; active is Tamarind at 600 weight. Add is a 48px Tamarind circle that rises 16px above the bar edge.
- **Sub-pages:** a 44px back chevron before the Headline title. The installed app has no browser back, so every sub-page carries one.
- **Segmented control:** Rice Husk track, 44px options, selected option on Page White with the small shadow; behaves as a radio group with arrow keys.

### Spend Bar (signature)
A single 12px bar under the "kept this month" figure: Spent Charcoal for the share of income spent, a 2px paper gap, then Tamarind for what was kept. When spending exceeds income the bar is all charcoal and the figure turns Loss Red with the words "Spent more than earned".

### Toast
A Ledger Ink pill (12px radius, 48px tall) above the nav with a check icon, a short message and an Undo text button. It stays 10 seconds when Undo is offered, pauses while touched or focused, and rises in with a 200ms ease-out.

## 6. Do's and Don'ts

### Do:
- **Do** keep one Tamarind (oklch(0.46 0.115 50)) primary button per screen; everything else is secondary, text link or icon button.
- **Do** make the most important number the largest text (Display, 2.25rem, tabular figures).
- **Do** keep every tap target at least 44px and every field and primary button at 48px.
- **Do** pair every colour meaning with a sign, icon or word: "-฿450.00", an arrow plus "up 12%", a warning icon plus "over budget".
- **Do** mark every OCR guess with Check Wash and Check Edge until the user confirms it.
- **Do** separate rows with 1px Ruled Lines and sections with 32px of space.
- **Do** use line icons from the shared icon set for categories and accounts, tinted with the category palette.
- **Do** give every sub-page a back button and every save or delete an Undo toast.

### Don't:
- **Don't** build the **generic AI template**: no identical card grids, no gradient accents, no decorative big-number hero blocks with a row of supporting stats.
- **Don't** build a **cluttered bank app**: no promo banners, no carousels, no screens with many competing buttons and menus.
- **Don't** go **childish or gamified**: no mascots, confetti, points or badges; encouragement stays factual ("You saved 28% this month").
- **Don't** become a **cold spreadsheet**: no raw tables as the default view, no tiny grey text, no screen without a clear primary action.
- **Don't** use text lighter than Pencil Grey (oklch(0.5 0.012 60)) on paper, or anything under 12px.
- **Don't** use emoji as icons; they render differently on every phone.
- **Don't** shadow panels or lists, and never nest a card inside a card.
- **Don't** use a border-left or border-right thicker than 1px as a coloured stripe on rows, notes or alerts.
- **Don't** use green or purple as the brand colour; to Thai users green reads as KBank and purple as SCB.
- **Don't** reach for a modal first; use inline disclosure (the "More: note, photo" row), a toast with Undo, or a page.
