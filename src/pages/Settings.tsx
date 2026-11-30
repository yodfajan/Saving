import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, FileJson, FileSpreadsheet, Plus, ShieldCheck, Smartphone, Sparkles, Trash2, Upload } from 'lucide-react'
import { exportWidgetData, importInbox } from '../lib/widget'
import { getAiKey, maskKey, setAiKey, useAiEnabled } from '../lib/aiKey'
import { CATEGORY_ICONS, CategoryIcon, IconBadge, catColor } from '../components/icons'
import { useToast } from '../components/Toast'
import { Card, Field, Hint, IconButton, InlineConfirm, Page, SectionTitle, Segmented, Switch, btnPrimary, btnSecondary, inputCls, useRovingRadio } from '../components/ui'
import { db, setSetting, type TxType } from '../db/db'
import { PALETTE } from '../db/seed'
import { useI18n, type Lang } from '../i18n/I18nProvider'
import { isStoragePersisted } from '../lib/backup'
import { useAccountsEnabled } from '../lib/features'
import { categoryName, formatDate, formatTHB, todayISO } from '../lib/format'
import { clearAll, exportCSV, exportJSON, importJSON } from '../lib/exportImport'
import { deleteCategoryUndoable } from '../lib/undo'

export default function Settings() {
  const { t, lang, setLang } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string>()
  const accountsOn = useAccountsEnabled()
  const [pendingImport, setPendingImport] = useState<File>()
  const [confirmClear, setConfirmClear] = useState(false)
  const toast = useToast()
  const { hash } = useLocation()
  const lastBackup = useLiveQuery(async () => (await db.settings.get('lastBackupAt'))?.value as number | undefined, [])
  const [persisted, setPersisted] = useState<boolean>()
  useEffect(() => {
    void isStoragePersisted().then(setPersisted)
  }, [])
  useEffect(() => {
    if (hash === '#backup') document.getElementById('backup')?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <Page title={t('set_title')} back="/">
      <div className="space-y-3 pb-4">
        <Card>
          <SectionTitle>{t('set_language')}</SectionTitle>
          <Segmented<Lang>
            value={lang}
            onChange={setLang}
            label={t('set_language')}
            options={[
              { value: 'th', label: 'ไทย' },
              { value: 'en', label: 'English' },
            ]}
          />
          <div className="mt-4">
            <ThemeField />
          </div>
        </Card>

        <Card>
          <OwnerNamesField />
        </Card>

        <Card>
          <AiKeyField />
        </Card>

        <Card>
          <BudgetField />
        </Card>

        <Card>
          <WidgetField />
        </Card>

        <Card>
          <SectionTitle>{t('rec_settingsTitle')}</SectionTitle>
          <RecurringManager />
        </Card>

        <Card>
          <SectionTitle>{t('set_categories')}</SectionTitle>
          <CategoryManager />
        </Card>

        <div id="backup">
        <Card>
          <SectionTitle>{t('set_data')}</SectionTitle>
          <p className="mb-2 flex items-start gap-2 text-label text-ink-2">
            <ShieldCheck size={18} className="shrink-0 text-brand" aria-hidden /> {t('set_privacy')}
          </p>
          <dl className="mb-3 space-y-1 rounded-xl bg-surface-2 px-3 py-2 text-label">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">{t('set_lastBackup')}</dt>
              <dd className={`text-right font-medium ${lastBackup ? '' : 'text-bad'}`}>
                {lastBackup ? formatDate(todayISO(new Date(lastBackup)), lang, 'long') : t('set_neverBackedUp')}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">{t('set_storage')}</dt>
              <dd className="text-right font-medium">
                {persisted === undefined ? '-' : persisted ? t('set_storageKept') : t('set_storageMayClear')}
              </dd>
            </div>
          </dl>
          <div className="grid gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={async () => {
                if (await exportJSON()) toast(t('safe_backupDone'))
              }}
            >
              <Download size={18} aria-hidden /> {t('set_exportJson')}
            </button>
            <button type="button" className={btnSecondary} onClick={() => exportCSV(lang)}>
              <FileSpreadsheet size={18} aria-hidden /> {t('set_exportCsv')}
            </button>
            <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
              <Upload size={18} aria-hidden /> {t('set_importJson')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  setMsg(undefined)
                  setPendingImport(f)
                }
              }}
            />
            {pendingImport && (
              <InlineConfirm
                message={t('set_importConfirm')}
                confirmLabel={t('confirm_restore')}
                onCancel={() => setPendingImport(undefined)}
                onConfirm={async () => {
                  const f = pendingImport
                  setPendingImport(undefined)
                  try {
                    await importJSON(f)
                    setMsg(t('set_importDone'))
                  } catch {
                    setMsg(t('set_importFail'))
                  }
                }}
              />
            )}
            {msg && (
              <p className="flex items-center gap-2 text-label text-ink-2" role="status">
                <FileJson size={16} aria-hidden /> {msg}
              </p>
            )}
            {confirmClear ? (
              <div className="mt-4">
                <InlineConfirm
                  message={t('set_clearConfirm')}
                  confirmLabel={t('confirm_clear')}
                  onCancel={() => setConfirmClear(false)}
                  onConfirm={async () => {
                    setConfirmClear(false)
                    await clearAll()
                    setMsg(t('set_cleared'))
                  }}
                />
              </div>
            ) : (
              <button type="button" className={`${btnSecondary} mt-4 text-bad`} onClick={() => setConfirmClear(true)}>
                <Trash2 size={18} aria-hidden /> {t('set_clear')}
              </button>
            )}
          </div>
        </Card>
        </div>
        <Card>
          <Switch
            checked={accountsOn}
            onChange={(v) => void setSetting('accountsEnabled', v)}
            label={t('set_accounts')}
            hint={t('set_accountsHint')}
          />
        </Card>
        <p className="text-center text-caption text-muted">Saving v0.3.0</p>
      </div>
    </Page>
  )
}

/** Light (default) or follow the phone's dark mode. Device-only, so kept in localStorage. */
function ThemeField() {
  const { t } = useI18n()
  const [theme, setTheme] = useState<'light' | 'system'>(() => {
    try {
      return localStorage.getItem('saving.theme') === 'system' ? 'system' : 'light'
    } catch {
      return 'light'
    }
  })
  const change = (v: 'light' | 'system') => {
    setTheme(v)
    try {
      localStorage.setItem('saving.theme', v)
    } catch {
      /* ignore */
    }
    if (v === 'system') document.documentElement.dataset.theme = 'system'
    else delete document.documentElement.dataset.theme
  }
  return (
    <>
      <p className="mb-2 text-body font-semibold">{t('set_theme')}</p>
      <Segmented<'light' | 'system'>
        value={theme}
        onChange={change}
        label={t('set_theme')}
        options={[
          { value: 'light', label: t('set_themeLight') },
          { value: 'system', label: t('set_themeSystem') },
        ]}
      />
    </>
  )
}

/** The user's own Anthropic API key. With it, slips are read by Claude instead of on-device OCR. */
function AiKeyField() {
  const { t } = useI18n()
  const { hash } = useLocation()
  const toast = useToast()
  const on = useAiEnabled()
  const [draft, setDraft] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hash === '#ai') ref.current?.scrollIntoView({ block: 'center' })
  }, [hash])
  const valid = /^sk-ant-[\w-]{20,}$/.test(draft.trim())

  return (
    <div id="ai" ref={ref}>
      <SectionTitle>{t('ai_title')}</SectionTitle>
      {on ? (
        <>
          <p className="flex items-start gap-2 text-label">
            <Sparkles size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden />
            <span>{t('ai_on', { key: maskKey(getAiKey()) })}</span>
          </p>
          <p className="mt-2 text-caption text-muted">{t('ai_privacy')}</p>
          <button
            type="button"
            className={`${btnSecondary} mt-3`}
            onClick={() => {
              setAiKey('')
              toast(t('ai_removed'))
            }}
          >
            {t('ai_remove')}
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            setAiKey(draft)
            setDraft('')
            toast(t('ai_saved'))
          }}
        >
          <p className="mb-3 text-label text-ink-2">{t('ai_off')}</p>
          <Field
            label={t('ai_keyLabel')}
            hint={
              <Hint>
                {t('ai_keyHint')}{' '}
                <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer" className="font-medium text-brand underline underline-offset-4">
                  console.anthropic.com
                </a>
              </Hint>
            }
          >
            <input
              className={`${inputCls} font-mono`}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-invalid={draft !== '' && !valid}
            />
          </Field>
          {draft !== '' && !valid && <p className="mt-1 text-caption text-bad">{t('ai_keyInvalid')}</p>}
          <p className="mt-2 text-caption text-muted">{t('ai_privacy')}</p>
          <button type="submit" className={`${btnPrimary} mt-3`} disabled={!valid}>
            {t('ai_save')}
          </button>
        </form>
      )}
    </div>
  )
}

/** iPhone home screen widget via the free Scriptable app. */
function WidgetField() {
  const { t, lang } = useI18n()
  const { hash } = useLocation()
  const toast = useToast()
  const ref = useRef<HTMLDivElement>(null)
  const updated = useLiveQuery(async () => (await db.settings.get('widgetUpdatedAt'))?.value as number | undefined, [])
  const scriptUrl = `${import.meta.env.BASE_URL}scriptable/SavingWidget.js`
  useEffect(() => {
    if (hash === '#widget') ref.current?.scrollIntoView({ block: 'center' })
  }, [hash])

  const inboxRef = useRef<HTMLInputElement>(null)

  return (
    <div id="widget" ref={ref}>
      <SectionTitle>{t('wg_title')}</SectionTitle>
      <ol className="mb-3 list-decimal space-y-1.5 pl-5 text-label text-ink-2">
        <li>{t('wg_step1')}</li>
        <li>
          {t('wg_step2')}{' '}
          <button
            type="button"
            className="font-medium text-brand underline underline-offset-4"
            onClick={async () => {
              try {
                const code = await (await fetch(scriptUrl)).text()
                await navigator.clipboard.writeText(code)
                toast(t('wg_copied'))
              } catch {
                window.open(scriptUrl, '_blank')
              }
            }}
          >
            {t('wg_copy')}
          </button>
        </li>
        <li>{t('wg_step3')}</li>
        <li>{t('wg_step4')}</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btnPrimary}
          onClick={async () => {
            if (await exportWidgetData(lang, t)) toast(t('wg_done'))
          }}
        >
          <Smartphone size={18} aria-hidden /> {t('wg_update')}
        </button>
        <button type="button" className={btnSecondary} onClick={() => inboxRef.current?.click()}>
          <Download size={18} aria-hidden /> {t('wg_import')}
        </button>
      </div>
      <input
        ref={inboxRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const n = await importInbox(f)
            toast(n ? t('wg_imported', { n }) : t('wg_importNone'))
          } catch {
            toast(t('wg_importBad'))
          }
        }}
      />
      <p className="mt-2 text-caption text-muted">
        {updated ? t('wg_last', { date: formatDate(todayISO(new Date(updated)), lang, 'long') }) : t('wg_never')}
      </p>
      <p className="mt-1 text-caption text-muted">{t('wg_importHint')}</p>
    </div>
  )
}

function BudgetField() {
  const { t } = useI18n()
  const toast = useToast()
  const stored = useLiveQuery(async () => (await db.settings.get('monthlyBudget'))?.value as number | undefined, [])
  const [value, setValue] = useState('')
  useEffect(() => {
    setValue(stored ? String(stored) : '')
  }, [stored])

  return (
    <Field label={t('set_budget')} hint={<Hint>{t('set_budgetHint')}</Hint>}>
      <input
        className={`${inputCls} tabular`}
        inputMode="decimal"
        placeholder="0.00"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))}
        onBlur={async (e) => {
          const n = Number(e.currentTarget.value)
          const next = n > 0 ? Math.round(n * 100) / 100 : undefined
          if (next === stored) return
          await setSetting('monthlyBudget', next)
          toast(t('toast_settingSaved'))
        }}
      />
    </Field>
  )
}

function OwnerNamesField() {
  const { t } = useI18n()
  const { hash } = useLocation()
  const toast = useToast()
  const ref = useRef<HTMLTextAreaElement>(null)
  const stored = useLiveQuery(async () => ((await db.settings.get('ownerNames'))?.value as string[] | undefined) ?? [], [])
  const [value, setValue] = useState('')
  useEffect(() => {
    if (stored) setValue(stored.join('\n'))
  }, [stored])
  // Opened from the "set your name" tip: bring the field into view.
  useEffect(() => {
    if (hash === '#owner') ref.current?.scrollIntoView({ block: 'center' })
  }, [hash])

  return (
    <div id="owner">
      <Field label={t('set_owner')} hint={<Hint>{t('set_ownerHint')}</Hint>}>
        <textarea
          ref={ref}
          className={`${inputCls} min-h-20`}
          rows={2}
          placeholder="สมชาย ใจดี"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={async (e) => {
            const names = e.currentTarget.value
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
            if (names.join('\n') === (stored ?? []).join('\n')) return
            await setSetting('ownerNames', names)
            toast(t('toast_settingSaved'))
          }}
        />
      </Field>
    </div>
  )
}

/** Monthly recurring entries: pause/resume or delete (with Undo). */
function RecurringManager() {
  const { t, lang } = useI18n()
  const toast = useToast()
  const rules = useLiveQuery(() => db.recurring.orderBy('createdAt').toArray(), [])
  const cats = useLiveQuery(() => db.categories.toArray(), [])
  const catMap = new Map((cats ?? []).map((c) => [c.id!, c]))
  if (!rules) return null
  if (!rules.length) return <p className="text-label text-muted">{t('rec_empty')}</p>
  return (
    <ul className="divide-y divide-line">
      {rules.map((r) => {
        const c = catMap.get(r.categoryId)
        const name = r.merchant || categoryName(c, lang)
        return (
          <li key={r.id} className="flex items-center gap-2 py-1">
            <div className="min-w-0 flex-1">
              <Switch
                checked={r.active}
                onChange={(v) => void db.recurring.update(r.id!, { active: v })}
                label={name}
                hint={`${formatTHB(r.type === 'income' ? r.amount : -r.amount, lang, { sign: true })} · ${t('rec_everyMonth', { day: r.day })}`}
              />
            </div>
            <IconButton
              label={`${t('form_delete')} ${name}`}
              onClick={async () => {
                const snapshot = r
                await db.recurring.delete(r.id!)
                toast(t('toast_deleted'), { undo: () => db.recurring.put(snapshot) })
              }}
            >
              <Trash2 size={18} />
            </IconButton>
          </li>
        )
      })}
    </ul>
  )
}

const ICONS = ['🍜', '☕', '🚗', '🛍️', '🧾', '🏠', '💊', '🎬', '📚', '✈️', '🐶', '🎁', '💼', '📈', '💰', '📦'].filter((i) => CATEGORY_ICONS[i])

function CategoryManager() {
  const { t, lang } = useI18n()
  const toast = useToast()
  const [type, setType] = useState<TxType>('expense')
  const [name, setName] = useState('')
  const [icon, setIcon] = useState(ICONS[0])
  const iconRoving = useRovingRadio(ICONS.length, ICONS.indexOf(icon), (n) => setIcon(ICONS[n]))
  const iconLabel = (i: string) => `${t('set_icon')} ${ICONS.indexOf(i) + 1}`
  const data = useLiveQuery(async () => {
    const [cats, txs] = await Promise.all([db.categories.where('type').equals(type).toArray(), db.transactions.where('type').equals(type).toArray()])
    const counts = new Map<number, number>()
    for (const x of txs) counts.set(x.categoryId, (counts.get(x.categoryId) ?? 0) + 1)
    return cats.map((c) => ({ c, count: counts.get(c.id!) ?? 0 }))
  }, [type])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    await db.categories.add({ type, nameTh: n, nameEn: n, icon, color: PALETTE[(data?.length ?? 0) % PALETTE.length] })
    setName('')
  }

  return (
    <div className="space-y-3">
      <Segmented<TxType>
        value={type}
        onChange={setType}
        label={t('set_categories')}
        options={[
          { value: 'expense', label: t('expense') },
          { value: 'income', label: t('income') },
          { value: 'saving', label: t('savingType') },
        ]}
      />
      <ul className="divide-y divide-line">
        {data?.map(({ c, count }) => (
          <li key={c.id} className="flex min-h-14 items-center gap-3">
            <IconBadge color={catColor(c.color)} size={36}>
              <CategoryIcon icon={c.icon} size={17} />
            </IconBadge>
            <span className="min-w-0 flex-1 truncate text-body">{categoryName(c, lang)}</span>
            {count > 0 ? (
              <span className="text-caption text-muted">{t('set_inUse', { n: count })}</span>
            ) : (
              <IconButton
                label={`${t('form_delete')} ${categoryName(c, lang)}`}
                onClick={async () => toast(t('toast_deleted'), { undo: await deleteCategoryUndoable(c.id!) })}
              >
                <Trash2 size={18} />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="space-y-3 border-t border-line pt-4">
        <span className="block text-label font-medium text-ink-2" id="icon-label">
          {t('set_icon')}
        </span>
        <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-labelledby="icon-label">
          {ICONS.map((i, n) => (
            <button
              type="button"
              key={i}
              ref={iconRoving.ref(n)}
              role="radio"
              aria-checked={icon === i}
              aria-label={iconLabel(i)}
              tabIndex={iconRoving.tabIndex(n)}
              onKeyDown={iconRoving.onKeyDown(n)}
              onClick={() => setIcon(i)}
              className={`flex aspect-square min-h-11 items-center justify-center rounded-lg ${
                icon === i ? 'bg-brand-soft text-brand ring-2 ring-brand' : 'bg-surface-2 text-ink-2'
              }`}
            >
              <CategoryIcon icon={i} size={18} />
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder={t('set_newCategory')}
            aria-label={t('set_newCategory')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className={`${btnSecondary} shrink-0`} disabled={!name.trim()} aria-label={t('set_add')}>
            <Plus size={18} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  )
}
