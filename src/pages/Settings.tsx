import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, FileJson, FileSpreadsheet, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { Card, Field, Page, SectionTitle, Segmented, btnSecondary, inputCls } from '../components/ui'
import { db, setSetting, type TxType } from '../db/db'
import { PALETTE } from '../db/seed'
import { useI18n, type Lang } from '../i18n/I18nProvider'
import { categoryName } from '../lib/format'
import { clearAll, exportCSV, exportJSON, importJSON } from '../lib/exportImport'

export default function Settings() {
  const { t, lang, setLang } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string>()

  return (
    <Page title={t('set_title')}>
      <div className="space-y-3">
        <Card>
          <SectionTitle>{t('set_language')}</SectionTitle>
          <Segmented<Lang>
            value={lang}
            onChange={setLang}
            options={[
              { value: 'th', label: 'ไทย' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Card>

        <Card>
          <BudgetField />
        </Card>

        <Card>
          <OwnerNamesField />
        </Card>

        <Card>
          <SectionTitle>{t('set_categories')}</SectionTitle>
          <CategoryManager />
        </Card>

        <Card>
          <SectionTitle>{t('set_data')}</SectionTitle>
          <p className="mb-3 flex items-start gap-2 text-xs text-ink-2">
            <ShieldCheck size={16} className="shrink-0 text-brand" aria-hidden /> {t('set_privacy')}
          </p>
          <div className="grid gap-2">
            <button type="button" className={btnSecondary} onClick={() => exportCSV(lang)}>
              <FileSpreadsheet size={18} aria-hidden /> {t('set_exportCsv')}
            </button>
            <button type="button" className={btnSecondary} onClick={() => exportJSON()}>
              <Download size={18} aria-hidden /> {t('set_exportJson')}
            </button>
            <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
              <Upload size={18} aria-hidden /> {t('set_importJson')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f || !confirm(t('set_importConfirm'))) return
                try {
                  await importJSON(f)
                  setMsg(t('set_importDone'))
                } catch {
                  setMsg(t('set_importFail'))
                }
              }}
            />
            {msg && (
              <p className="flex items-center gap-2 text-sm text-ink-2" role="status">
                <FileJson size={16} aria-hidden /> {msg}
              </p>
            )}
            <button
              type="button"
              className={`${btnSecondary} text-bad`}
              onClick={async () => {
                if (confirm(t('set_clearConfirm'))) await clearAll()
              }}
            >
              <Trash2 size={18} aria-hidden /> {t('set_clear')}
            </button>
          </div>
        </Card>
        <p className="pb-4 text-center text-xs text-muted">Saving v0.1.0</p>
      </div>
    </Page>
  )
}

function BudgetField() {
  const { t } = useI18n()
  const stored = useLiveQuery(async () => (await db.settings.get('monthlyBudget'))?.value as number | undefined, [])
  const [value, setValue] = useState('')
  useEffect(() => {
    setValue(stored ? String(stored) : '')
  }, [stored])

  return (
    <Field label={t('set_budget')} hint={<span className="mt-1 block text-xs text-muted">{t('set_budgetHint')}</span>}>
      <input
        className={`${inputCls} tabular`}
        inputMode="decimal"
        placeholder="0.00"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))}
        onBlur={() => {
          const n = Number(value)
          void setSetting('monthlyBudget', n > 0 ? Math.round(n * 100) / 100 : undefined)
        }}
      />
    </Field>
  )
}

function OwnerNamesField() {
  const { t } = useI18n()
  const stored = useLiveQuery(async () => ((await db.settings.get('ownerNames'))?.value as string[] | undefined) ?? [], [])
  const [value, setValue] = useState('')
  useEffect(() => {
    if (stored) setValue(stored.join('\n'))
  }, [stored])

  return (
    <Field label={t('set_owner')} hint={<span className="mt-1 block text-xs text-muted">{t('set_ownerHint')}</span>}>
      <textarea
        className={`${inputCls} min-h-20`}
        rows={2}
        placeholder="สมชาย ใจดี"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={(e) =>
          void setSetting(
            'ownerNames',
            e.currentTarget.value
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          )
        }
      />
    </Field>
  )
}

const ICONS = ['🍜', '☕', '🚗', '🛍️', '🧾', '🏠', '💊', '🎬', '📚', '✈️', '🐶', '🎁', '💼', '📈', '💰', '📦']

function CategoryManager() {
  const { t, lang } = useI18n()
  const [type, setType] = useState<TxType>('expense')
  const [name, setName] = useState('')
  const [icon, setIcon] = useState(ICONS[0])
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
        options={[
          { value: 'expense', label: t('expense') },
          { value: 'income', label: t('income') },
        ]}
      />
      <ul className="divide-y divide-line">
        {data?.map(({ c, count }) => (
          <li key={c.id} className="flex items-center gap-3 py-2">
            <span className="text-xl" aria-hidden>
              {c.icon}
            </span>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
            <span className="flex-1">{categoryName(c, lang)}</span>
            {count > 0 ? (
              <span className="text-xs text-muted">{t('set_inUse', { n: count })}</span>
            ) : (
              <button type="button" className="p-1 text-muted" onClick={() => db.categories.delete(c.id!)} aria-label={t('form_delete')}>
                <Trash2 size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="space-y-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t('set_icon')}>
          {ICONS.map((i) => (
            <button
              type="button"
              key={i}
              role="radio"
              aria-checked={icon === i}
              onClick={() => setIcon(i)}
              className={`h-9 w-9 rounded-lg text-lg ${icon === i ? 'bg-brand-soft ring-2 ring-brand' : 'bg-surface-2'}`}
            >
              {i}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input className={inputCls} placeholder={t('set_newCategory')} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className={`${btnSecondary} shrink-0`} disabled={!name.trim()} aria-label={t('set_add')}>
            <Plus size={18} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  )
}
