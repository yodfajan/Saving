// Saving: home screen widget for iPhone (Scriptable)
//
// Setup
// 1. Install "Scriptable" from the App Store.
// 2. In Scriptable tap +, paste this whole script, name it "Saving".
// 3. In the Saving app: Settings > iPhone widget > Update widget,
//    then Save to Files > iCloud Drive > Scriptable (replace the old file).
// 4. Long-press the home screen > + > Scriptable > pick a size > Add,
//    then long-press the widget > Edit Widget > Script: Saving.
//
// Optional: in Edit Widget, set Parameter to your app address if it is not the one below.

const APP_URL = (args.widgetParameter || "https://yodfajan.github.io/Saving/").trim()
const FILE = "saving-widget.json"

// Colours match the app's light theme; dark versions are used when the phone is in dark mode.
const C = {
  bg: Color.dynamic(new Color("#fbf9f6"), new Color("#1c1916")),
  ink: Color.dynamic(new Color("#2e2a26"), new Color("#f2efea")),
  muted: Color.dynamic(new Color("#76706a"), new Color("#a8a29b")),
  brand: Color.dynamic(new Color("#a55f30"), new Color("#e0a36a")),
  expense: Color.dynamic(new Color("#8e8882"), new Color("#a9a39c")),
  kept: Color.dynamic(new Color("#e3bc98"), new Color("#7a5434")),
  track: Color.dynamic(new Color("#efebe5"), new Color("#2f2a26")),
  bad: Color.dynamic(new Color("#c2412f"), new Color("#f08a78")),
}

async function loadData() {
  let fm
  try {
    fm = FileManager.iCloud()
  } catch (e) {
    fm = FileManager.local()
  }
  const path = fm.joinPath(fm.documentsDirectory(), FILE)
  if (!fm.fileExists(path)) return null
  if (fm.isFileStoredIniCloud(path) && !fm.isFileDownloaded(path)) await fm.downloadFileFromiCloud(path)
  return JSON.parse(fm.readString(path))
}

function money(n, lang) {
  const f = new Intl.NumberFormat(lang === "th" ? "th-TH" : "en-GB", { maximumFractionDigits: 0 })
  return (n < 0 ? "-฿" : "฿") + f.format(Math.abs(Math.round(n)))
}

function timeLabel(iso, lang) {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  const opts = sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", opts).format(d)
}

// Spent / put aside / kept, as one bar (same as the app's Home screen).
function spendBar(data, width) {
  const h = 8
  const ctx = new DrawContext()
  ctx.size = new Size(width, h)
  ctx.opaque = false
  ctx.respectScreenScale = true
  const round = (x, w, color) => {
    if (w <= 0) return
    const p = new Path()
    p.addRoundedRect(new Rect(x, 0, w, h), 3, 3)
    ctx.addPath(p)
    ctx.setFillColor(color)
    ctx.fillPath()
  }
  round(0, width, C.track)
  if (data.income > 0) {
    const spent = Math.min(1, data.expense / data.income)
    const aside = Math.min(1 - spent, (data.saving || 0) / data.income)
    round(0, width * spent, C.expense)
    round(width * spent, width * aside, C.brand)
    round(width * (spent + aside), width * (1 - spent - aside), C.kept)
  } else if (data.expense > 0) {
    round(0, width, C.expense)
  }
  return ctx.getImage()
}

function text(stack, value, size, color, weight) {
  const t = stack.addText(value)
  t.font = weight === "bold" ? Font.boldSystemFont(size) : weight === "semibold" ? Font.semiboldSystemFont(size) : Font.systemFont(size)
  t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}

function row(stack, label, value, color) {
  const r = stack.addStack()
  r.centerAlignContent()
  text(r, label, 11, C.muted)
  r.addSpacer()
  text(r, value, 11, color || C.ink, "semibold")
}

function summary(stack, data, barWidth) {
  const L = data.labels
  // "November 2026 · Saved" on one line keeps the medium widget from overflowing.
  text(stack, `${data.monthLabel} · ${data.net < 0 ? L.overspent : L.saved}`, 11, C.muted)
  text(stack, money(Math.abs(data.net), data.lang), 24, data.net < 0 ? C.bad : C.ink, "bold")
  stack.addSpacer(6)
  stack.addImage(spendBar(data, barWidth)).imageSize = new Size(barWidth, 8)
  stack.addSpacer(6)
  row(stack, L.income, money(data.income, data.lang))
  row(stack, L.expense, money(data.expense, data.lang))
  if (data.saving > 0) row(stack, L.saving, money(data.saving, data.lang), C.brand)
}

function details(stack, data) {
  const L = data.labels
  row(stack, L.today, money(data.spentToday, data.lang))
  if (data.budget) {
    const left = data.budget - data.expense
    row(stack, left >= 0 ? L.budgetLeft : L.budgetOver, money(Math.abs(left), data.lang), left >= 0 ? C.ink : C.bad)
  }
  stack.addSpacer(6)
  for (const c of data.top) {
    const r = stack.addStack()
    r.centerAlignContent()
    const dot = r.addText("●")
    dot.font = Font.systemFont(9)
    dot.textColor = new Color(c.color)
    r.addSpacer(4)
    text(r, c.name, 11, C.ink)
    r.addSpacer()
    text(r, money(c.amount, data.lang), 11, C.ink, "semibold")
    stack.addSpacer(2)
  }
}

async function build() {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.setPadding(14, 14, 12, 14)
  w.url = APP_URL
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000)

  let data
  try {
    data = await loadData()
  } catch (e) {
    data = null
  }
  if (!data) {
    text(w, "Saving", 15, C.ink, "bold")
    w.addSpacer(4)
    const t = text(w, "เปิดแอป Saving > ตั้งค่า > อัปเดต widget\nOpen Saving > Settings > Update widget", 11, C.muted)
    t.lineLimit = 4
    return w
  }

  const family = config.widgetFamily || "medium"
  if (family === "small") {
    summary(w, data, 120)
  } else {
    const cols = w.addStack()
    const left = cols.addStack()
    left.layoutVertically()
    summary(left, data, 130)
    cols.addSpacer(16)
    const right = cols.addStack()
    right.layoutVertically()
    right.addSpacer(16)
    details(right, data)
  }
  w.addSpacer()
  text(w, `${data.labels.updated} ${timeLabel(data.updatedAt, data.lang)}`, 9, C.muted)
  return w
}

const widget = await build()
if (config.runsInWidget) Script.setWidget(widget)
else await widget.presentMedium()
Script.complete()
