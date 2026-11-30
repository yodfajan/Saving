// Widget แอป Saving สำหรับ iPhone (ใช้กับแอป Scriptable)
// วิธีใช้: ในแอป Saving ไปที่ ตั้งค่า > Widget บน iPhone > อัปเดต widget
// แล้วบันทึกไฟล์ไปที่ iCloud Drive > Scriptable จากนั้นเพิ่ม widget ของ Scriptable ที่หน้าจอโฮม
//
// แตะ widget: ดูสรุปและวิเคราะห์เดือนนี้
// แตะปุ่ม "+ บันทึก" (widget ขนาดกลาง/ใหญ่): บันทึกรายการ เก็บไว้ในไฟล์ saving-inbox.json
// แล้วนำเข้าในแอป: ตั้งค่า > นำเข้าจาก widget

const DATA_FILE = "saving-widget.json"
const INBOX_FILE = "saving-inbox.json"
const RUN = URLScheme.forRunningScript()

const C = {
  bg: Color.dynamic(new Color("#fbf9f6"), new Color("#1c1916")),
  ink: Color.dynamic(new Color("#2e2a26"), new Color("#f2efea")),
  muted: Color.dynamic(new Color("#8a847d"), new Color("#a8a29b")),
  brand: Color.dynamic(new Color("#a55f30"), new Color("#e0a36a")),
  pill: Color.dynamic(new Color("#f6e6d6"), new Color("#3a2c20")),
  income: Color.dynamic(new Color("#4a7fc1"), new Color("#7aa7e0")),
  expense: Color.dynamic(new Color("#9a948e"), new Color("#a9a39c")),
  kept: Color.dynamic(new Color("#e8c6a5"), new Color("#7a5434")),
  track: Color.dynamic(new Color("#efebe5"), new Color("#2f2a26")),
  bad: Color.dynamic(new Color("#c2412f"), new Color("#f08a78")),
  good: Color.dynamic(new Color("#3f7d4e"), new Color("#7fc28f")),
}

// ---------- files ----------

function files() {
  try {
    return FileManager.iCloud()
  } catch (e) {
    return FileManager.local()
  }
}

async function readJSON(name) {
  const fm = files()
  const path = fm.joinPath(fm.documentsDirectory(), name)
  if (!fm.fileExists(path)) return null
  if (fm.isFileStoredIniCloud(path) && !fm.isFileDownloaded(path)) await fm.downloadFileFromiCloud(path)
  try {
    return JSON.parse(fm.readString(path))
  } catch (e) {
    return null
  }
}

function writeJSON(name, value) {
  const fm = files()
  fm.writeString(fm.joinPath(fm.documentsDirectory(), name), JSON.stringify(value))
}

/** Records added here, minus the ones the app has already imported. */
async function loadInbox(data) {
  const inbox = (await readJSON(INBOX_FILE)) || []
  const done = new Set((data && data.importedIds) || [])
  const left = inbox.filter((r) => !done.has(r.id))
  if (left.length !== inbox.length) writeJSON(INBOX_FILE, left)
  return left
}

// ---------- formatting ----------

const locale = (lang) => (lang === "th" ? "th-TH" : "en-GB")

function money(n, lang) {
  const f = new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 0 })
  return (n < 0 ? "-฿" : "฿") + f.format(Math.abs(Math.round(n)))
}

const pct = (x) => `${Math.round(Math.abs(x) * 100)}%`

function timeLabel(iso, lang) {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  const opts = sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }
  return new Intl.DateTimeFormat(locale(lang), opts).format(d)
}

function todayISO() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ""))

// ---------- drawing ----------

function canvas(w, h) {
  const ctx = new DrawContext()
  ctx.size = new Size(w, h)
  ctx.opaque = false
  ctx.respectScreenScale = true
  return ctx
}

function roundRect(ctx, x, y, w, h, r, color) {
  if (w <= 0 || h <= 0) return
  const p = new Path()
  p.addRoundedRect(new Rect(x, y, w, h), r, r)
  ctx.addPath(p)
  ctx.setFillColor(color)
  ctx.fillPath()
}

// Spent / put aside / kept, as on the app's Home screen.
function spendBar(data, width) {
  const h = 8
  const ctx = canvas(width, h)
  roundRect(ctx, 0, 0, width, h, 4, C.track)
  if (data.income > 0) {
    const spent = Math.min(1, data.expense / data.income)
    const aside = Math.min(1 - spent, (data.saving || 0) / data.income)
    let x = 0
    for (const [part, color] of [[spent, C.expense], [aside, C.brand], [1 - spent - aside, C.kept]]) {
      const w = width * part
      if (w > 0.5) roundRect(ctx, x, 0, Math.max(0, w - 2), h, 4, color)
      x += w
    }
  } else if (data.expense > 0) {
    roundRect(ctx, 0, 0, width, h, 4, C.expense)
  }
  return ctx.getImage()
}

// Spending per day this month, as thin bars.
function dailyChart(values, width, height) {
  const ctx = canvas(width, height)
  const n = Math.max(values.length, 1)
  const max = Math.max(1, ...values)
  const slot = width / n
  const bar = Math.max(2, Math.min(8, slot - 2))
  values.forEach((v, i) => {
    const h = v > 0 ? Math.max(2, (v / max) * height) : 1
    roundRect(ctx, i * slot + (slot - bar) / 2, height - h, bar, h, 1.5, v > 0 ? C.expense : C.track)
  })
  return ctx.getImage()
}

function swatch(color) {
  const ctx = canvas(8, 8)
  roundRect(ctx, 0, 0, 8, 8, 2, color)
  return ctx.getImage()
}

function text(stack, value, size, color, weight) {
  const t = stack.addText(String(value))
  t.font =
    weight === "bold" ? Font.boldRoundedSystemFont(size) : weight === "semibold" ? Font.semiboldRoundedSystemFont(size) : Font.regularRoundedSystemFont(size)
  t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.55
  return t
}

function figure(stack, label, value, color, valueColor) {
  const col = stack.addStack()
  col.layoutVertically()
  const head = col.addStack()
  head.centerAlignContent()
  head.addImage(swatch(color)).imageSize = new Size(8, 8)
  head.addSpacer(4)
  text(head, label, 10, C.muted)
  col.addSpacer(2)
  text(col, value, 14, valueColor || C.ink, "semibold")
}

function addButton(stack, label) {
  const b = stack.addStack()
  b.backgroundColor = C.pill
  b.cornerRadius = 11
  b.setPadding(4, 12, 4, 12)
  b.url = `${RUN}?view=add`
  text(b, `+ ${label}`, 12, C.brand, "semibold")
}

// ---------- widget ----------

function header(w, data, pending) {
  const top = w.addStack()
  top.centerAlignContent()
  text(top, data.monthLabel, 11, C.muted, "semibold")
  top.addSpacer()
  if (pending > 0) text(top, fill(data.labels.pending, { n: pending }), 10, C.brand, "semibold")
  else text(top, timeLabel(data.updatedAt, data.lang), 10, C.muted)
}

function headline(w, data, size) {
  const L = data.labels
  text(w, data.net < 0 ? L.overspent : L.saved, 11, C.muted)
  text(w, money(Math.abs(data.net), data.lang), size, data.net < 0 ? C.bad : C.ink, "bold")
}

function figures(w, data) {
  const L = data.labels
  const row = w.addStack()
  figure(row, L.income, money(data.income, data.lang), C.income)
  row.addSpacer()
  figure(row, L.expense, money(data.expense, data.lang), C.expense)
  row.addSpacer()
  if (data.saving > 0) figure(row, L.saving, money(data.saving, data.lang), C.brand)
  else figure(row, L.today, money(data.spentToday, data.lang), C.track)
}

function footer(w, data) {
  const L = data.labels
  const row = w.addStack()
  row.centerAlignContent()
  const parts = []
  if (data.expenseChange != null) parts.push(`${L.expense} ${data.expenseChange > 0 ? "▲" : "▼"}${pct(data.expenseChange)} ${L.vsLast}`)
  else if (data.budget) {
    const left = data.budget - data.expense
    parts.push(`${left >= 0 ? L.budgetLeft : L.budgetOver} ${money(Math.abs(left), data.lang)}`)
  } else parts.push(`${L.today} ${money(data.spentToday, data.lang)}`)
  const t = text(row, parts.join(""), 10, C.muted)
  t.lineLimit = 1
  row.addSpacer()
  addButton(row, L.add)
}

function small(w, data, pending) {
  const L = data.labels
  header(w, data, pending)
  w.addSpacer(6)
  headline(w, data, 24)
  w.addSpacer(6)
  w.addImage(spendBar(data, 127)).imageSize = new Size(127, 8)
  w.addSpacer()
  const row = w.addStack()
  figure(row, L.expense, money(data.expense, data.lang), C.expense)
  row.addSpacer()
  if (data.saving > 0) figure(row, L.saving, money(data.saving, data.lang), C.brand)
  else figure(row, L.today, money(data.spentToday, data.lang), C.track)
}

function medium(w, data, pending) {
  const body = w.addStack()
  body.layoutVertically()
  body.url = `${RUN}?view=summary`
  header(body, data, pending)
  body.addSpacer(2)
  headline(body, data, 24)
  body.addSpacer(5)
  body.addImage(spendBar(data, 301)).imageSize = new Size(301, 8)
  body.addSpacer(7)
  figures(body, data)
  w.addSpacer()
  footer(w, data)
}

function large(w, data, pending) {
  const L = data.labels
  const body = w.addStack()
  body.layoutVertically()
  body.url = `${RUN}?view=summary`
  header(body, data, pending)
  body.addSpacer(2)
  headline(body, data, 26)
  body.addSpacer(6)
  body.addImage(spendBar(data, 301)).imageSize = new Size(301, 8)
  body.addSpacer(10)
  figures(body, data)
  body.addSpacer(12)
  text(body, `${L.avgDaily} ${money(data.avgDaily, data.lang)}`, 10, C.muted)
  body.addSpacer(4)
  body.addImage(dailyChart(data.daily || [], 301, 36)).imageSize = new Size(301, 36)
  body.addSpacer(12)
  for (const c of (data.top || []).slice(0, 3)) {
    const r = body.addStack()
    r.centerAlignContent()
    r.addImage(swatch(new Color(c.color))).imageSize = new Size(8, 8)
    r.addSpacer(6)
    text(r, c.name, 12, C.ink)
    r.addSpacer()
    text(r, `${pct(c.share)}  `, 11, C.muted)
    text(r, money(c.amount, data.lang), 12, C.ink, "semibold")
    body.addSpacer(5)
  }
  if (data.insights && data.insights[0]) {
    body.addSpacer(4)
    const t = text(body, data.insights[0], 11, C.muted)
    t.lineLimit = 2
  }
  w.addSpacer()
  footer(w, data)
}

function empty(w) {
  const th = Device.language().startsWith("th")
  text(w, "Saving", 15, C.brand, "bold")
  w.addSpacer(6)
  text(w, th ? "ยังไม่มีข้อมูล" : "No data yet", 13, C.ink, "semibold")
  w.addSpacer(4)
  const hint = text(w, th ? "เปิดแอป Saving > ตั้งค่า > กด อัปเดต widget" : "Open Saving > Settings > Update widget", 11, C.muted)
  hint.lineLimit = 3
  w.addSpacer()
}

async function buildWidget(data, pending) {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.setPadding(14, 14, 14, 14)
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000)
  // Small widgets have one tap target: the summary (which also has "Add").
  w.url = `${RUN}?view=summary`
  if (!data) {
    empty(w)
    return w
  }
  const family = config.widgetFamily || "medium"
  if (family === "small") small(w, data, pending)
  else if (family === "large") large(w, data, pending)
  else medium(w, data, pending)
  return w
}

// ---------- in-app views ----------

function tableRow(table, title, value, opts = {}) {
  const r = new UITableRow()
  r.height = opts.height || 44
  const a = r.addText(title, opts.subtitle)
  a.widthWeight = 60
  a.titleFont = opts.bold ? Font.semiboldRoundedSystemFont(15) : Font.regularRoundedSystemFont(15)
  if (opts.titleColor) a.titleColor = opts.titleColor
  if (opts.subtitle) {
    a.subtitleFont = Font.regularRoundedSystemFont(12)
    a.subtitleColor = C.muted
  }
  if (value != null) {
    const b = r.addText(value)
    b.widthWeight = 40
    b.rightAligned()
    b.titleFont = Font.semiboldRoundedSystemFont(opts.big ? 22 : 15)
    if (opts.valueColor) b.titleColor = opts.valueColor
  }
  table.addRow(r)
  return r
}

function sectionHeader(table, title) {
  const r = new UITableRow()
  r.isHeader = true
  r.height = 36
  const c = r.addText(title)
  c.titleFont = Font.semiboldRoundedSystemFont(13)
  c.titleColor = C.muted
  table.addRow(r)
}

async function showSummary(data, pending) {
  const L = data.labels
  const table = new UITable()
  table.showSeparators = true
  let next = null

  const head = new UITableRow()
  head.isHeader = true
  head.height = 56
  const h = head.addText(L.summary, data.monthLabel)
  h.titleFont = Font.boldRoundedSystemFont(20)
  h.subtitleFont = Font.regularRoundedSystemFont(13)
  h.subtitleColor = C.muted
  table.addRow(head)

  tableRow(table, data.net < 0 ? L.overspent : L.saved, money(Math.abs(data.net), data.lang), {
    bold: true,
    big: true,
    height: 56,
    valueColor: data.net < 0 ? C.bad : C.ink,
  })
  tableRow(table, L.income, money(data.income, data.lang))
  tableRow(table, L.expense, money(data.expense, data.lang), {
    subtitle: data.expenseChange != null ? `${data.expenseChange > 0 ? "▲" : "▼"} ${pct(data.expenseChange)} ${L.vsLast}` : undefined,
    height: data.expenseChange != null ? 52 : 44,
  })
  if (data.saving > 0) tableRow(table, L.saving, money(data.saving, data.lang), { valueColor: C.brand })
  if (data.savingRate != null) tableRow(table, L.rate, pct(data.savingRate), { valueColor: data.savingRate < 0 ? C.bad : C.good })
  tableRow(table, L.avgDaily, money(data.avgDaily, data.lang))
  tableRow(table, L.today, money(data.spentToday, data.lang))
  if (data.budget) {
    const left = data.budget - data.expense
    tableRow(table, left >= 0 ? L.budgetLeft : L.budgetOver, money(Math.abs(left), data.lang), { valueColor: left >= 0 ? C.ink : C.bad })
  }

  if (data.top && data.top.length) {
    sectionHeader(table, L.topSpending)
    for (const c of data.top) tableRow(table, c.name, money(c.amount, data.lang), { subtitle: pct(c.share), height: 52 })
  }

  if (data.insights && data.insights.length) {
    sectionHeader(table, L.insights)
    for (const s of data.insights) {
      const r = new UITableRow()
      r.height = 64
      const c = r.addText(s)
      c.titleFont = Font.regularRoundedSystemFont(14)
      table.addRow(r)
    }
  }

  sectionHeader(table, `${L.updated} ${timeLabel(data.updatedAt, data.lang)}${pending ? "  ·  " + fill(L.pending, { n: pending }) : ""}`)
  const add = tableRow(table, `+ ${L.addTitle}`, null, { bold: true, titleColor: C.brand, height: 52 })
  add.dismissOnSelect = true
  add.onSelect = () => {
    next = "add"
  }

  await table.present(false)
  if (next === "add") await addRecord(data)
}

async function addRecord(data) {
  const L = data.labels
  const types = [
    ["expense", L.expense],
    ["income", L.income],
    ["saving", L.saving],
  ]
  const pickType = new Alert()
  pickType.title = L.addTitle
  pickType.message = L.chooseType
  for (const [, name] of types) pickType.addAction(name)
  pickType.addCancelAction(L.cancel)
  const ti = await pickType.presentSheet()
  if (ti < 0) return
  const type = types[ti][0]

  const form = new Alert()
  form.title = types[ti][1]
  const amountField = form.addTextField(L.amount, "")
  amountField.setDecimalPadKeyboard()
  form.addTextField(L.note, "")
  form.addAction(L.next)
  form.addCancelAction(L.cancel)
  if ((await form.presentAlert()) < 0) return
  const amount = Math.round(Number(form.textFieldValue(0).replace(/,/g, "")) * 100) / 100
  const note = form.textFieldValue(1).trim()
  if (!(amount > 0)) {
    const bad = new Alert()
    bad.title = L.invalidAmount
    bad.addAction(L.ok)
    await bad.presentAlert()
    return
  }

  const cats = (data.categories || []).filter((c) => c.type === type)
  let categoryId = cats[0] && cats[0].id
  if (cats.length > 1) {
    const pickCat = new Alert()
    pickCat.title = L.category
    pickCat.message = `${types[ti][1]} ${money(amount, data.lang)}`
    for (const c of cats) pickCat.addAction(c.name)
    pickCat.addCancelAction(L.cancel)
    const ci = await pickCat.presentSheet()
    if (ci < 0) return
    categoryId = cats[ci].id
  }

  const inbox = (await readJSON(INBOX_FILE)) || []
  inbox.push({
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    type,
    amount,
    categoryId,
    date: todayISO(),
    note: note || undefined,
    createdAt: Date.now(),
  })
  writeJSON(INBOX_FILE, inbox)

  const done = new Alert()
  done.title = L.added
  done.message = L.addedHint
  done.addAction(L.ok)
  await done.presentAlert()
}

// ---------- main ----------

const data = await readJSON(DATA_FILE)
const pending = (await loadInbox(data)).length
const view = (args.queryParameters && args.queryParameters.view) || ""

if (config.runsInWidget) {
  Script.setWidget(await buildWidget(data, pending))
} else if (!data) {
  const a = new Alert()
  a.title = "Saving"
  a.message = Device.language().startsWith("th") ? "เปิดแอป Saving > ตั้งค่า > กด อัปเดต widget ก่อน" : "Open Saving > Settings > Update widget first."
  a.addAction("OK")
  await a.presentAlert()
} else if (view === "add") {
  await addRecord(data)
} else {
  await showSummary(data, pending)
}
Script.complete()
