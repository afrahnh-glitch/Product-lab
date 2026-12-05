import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { BookmarkPlus, Check, Moon, Repeat, Split, Sun } from 'lucide-react'
import { useLab } from '@/hooks/useLab'
import { Badge, Button, Card } from '@/components/ui'
import { Disclaimer, EmptyState, InfoNote, ProductImage } from '@/components/common'
import { buildRoutine } from '@/engine/routine'
import { groupReliability } from '@/engine/reliability'
import type { Product, Report, RoutinePlan, RoutineStep } from '@/lib/types'
import { uid } from '@/lib/storage'
import { cn } from '@/lib/utils'

export default function Routine() {
  const { products, saveReport, labIds } = useLab()
  const skincare = products.filter((p) => p.category === 'skincare')
  const [owned, setOwned] = useState<string[]>(() => labIds.filter((id) => skincare.some((p) => p.id === id)))
  const [saved, setSaved] = useState<string | null>(null)
  const chosen = skincare.filter((p) => owned.includes(p.id))
  const plan = useMemo(() => (chosen.length ? buildRoutine(chosen) : null), [chosen])
  const byId = (id: string) => products.find((p) => p.id === id)

  const save = async () => {
    if (!plan) return
    const r: Report = {
      id: uid('r'),
      kind: 'routine',
      title: `روتين من ${chosen.length} منتجات`,
      productIds: chosen.map((p) => p.id),
      createdAt: new Date().toISOString(),
      reliability: groupReliability(chosen),
      executiveSummary: `صباحاً ${plan.am.length} خطوات، ومساءً ${plan.pm.length} خطوات.${plan.separations.length ? ` يُفضّل الفصل بين ${plan.separations.length} أزواج.` : ''}`,
      routine: plan,
      isDemo: chosen.some((p) => p.isDemo),
    }
    await saveReport(r)
    setSaved(r.id)
  }

  return (
    <div className="container max-w-5xl pt-6 sm:pt-10">
      <p className="eyebrow latin text-start">Routine Builder</p>
      <h1 className="mt-1 text-[26px] font-semibold sm:text-3xl">بناء روتين العناية</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-7 text-ink-soft">اختاري المنتجات التي تملكينها، ونرتبها تلقائياً صباحاً ومساءً، ونوضح ما يُفضّل الفصل بينه.</p>

      {skincare.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="لا توجد منتجات عناية بعد" text="أضيفي منتجاتك أولاً ليُبنى الروتين منها." action={<Button asChild><Link to="/add">إضافة منتج</Link></Button>} />
        </div>
      ) : (
        <>
          <Card className="mt-6 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">المنتجات التي أملكها</p>
              <button className="text-xs text-burgundy" onClick={() => setOwned(owned.length === skincare.length ? [] : skincare.map((p) => p.id))}>
                {owned.length === skincare.length ? 'إلغاء الكل' : 'اختيار الكل'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {skincare.map((p) => {
                const on = owned.includes(p.id)
                return (
                  <button key={p.id} onClick={() => { setOwned((o) => (on ? o.filter((x) => x !== p.id) : [...o, p.id])); setSaved(null) }} className={cn('relative rounded-2xl border p-1.5 text-start transition', on ? 'border-burgundy bg-rose-50' : 'hairline bg-white')}>
                    <ProductImage product={p} className="aspect-square w-full" rounded="rounded-xl" />
                    <p className="latin mt-1 line-clamp-2 text-start text-[11px] leading-4">{p.name}</p>
                    {on && <span className="absolute left-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full bg-burgundy text-white"><Check className="h-3 w-3" /></span>}
                  </button>
                )
              })}
            </div>
          </Card>

          {plan && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <SlotCard title="الروتين الصباحي" icon={<Sun className="h-5 w-5" />} steps={plan.am} byId={byId} tone="am" />
                <SlotCard title="الروتين المسائي" icon={<Moon className="h-5 w-5" />} steps={plan.pm} byId={byId} tone="pm" />
              </div>
              {plan.separations.length > 0 && <Separations plan={plan} byId={byId} />}
              <div className="space-y-2">{plan.notes.map((n, i) => <InfoNote key={i}>{n}</InfoNote>)}</div>
              <div className="flex flex-wrap gap-2">
                {!saved ? <Button variant="secondary" onClick={save}><BookmarkPlus /> حفظ الروتين</Button> : <Button asChild variant="soft"><Link to={`/report/${saved}`}><Check /> تم الحفظ</Link></Button>}
              </div>
              <Disclaimer />
            </motion.div>
          )}
        </>
      )}
    </div>
  )
}

export function SlotCard({ title, icon, steps, byId, tone }: { title: string; icon: React.ReactNode; steps: RoutineStep[]; byId: (id: string) => Product | undefined; tone: 'am' | 'pm' }) {
  return (
    <Card className="overflow-hidden">
      <div className={cn('flex items-center gap-2 px-5 py-4', tone === 'am' ? 'bg-gradient-to-l from-champagne-50 to-white text-[#8a6d4d]' : 'bg-gradient-to-l from-burgundy-50 to-white text-burgundy')}>
        {icon}
        <h3 className="font-semibold text-inherit">{title}</h3>
        <span className="me-auto text-xs opacity-75">{steps.length} خطوات</span>
      </div>
      {steps.length === 0 ? (
        <p className="p-5 text-sm text-ink-muted">لا توجد خطوات.</p>
      ) : (
        <ol className="relative p-5">
          {steps.map((s, i) => {
            const p = byId(s.productId)
            if (!p) return null
            return (
              <li key={s.productId + s.slot} className="relative flex gap-3 pb-5 last:pb-0">
                {i < steps.length - 1 && <span className="absolute right-[19px] top-10 h-[calc(100%-2.5rem)] w-px bg-rose-dusty" />}
                <span className="z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-sm font-semibold text-burgundy ring-1 ring-rose-dusty">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <ProductImage product={p} className="h-11 w-11 shrink-0" rounded="rounded-xl" />
                    <div className="min-w-0">
                      <p className="text-xs text-champagne">{s.stepLabel}</p>
                      <Link to={`/product/${p.id}`} className="latin block truncate text-start text-sm font-medium text-ink hover:text-burgundy">{p.name}</Link>
                    </div>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-6 text-ink-soft">
                    <span className="font-medium">التكرار: </span>
                    {s.frequency}
                    {s.frequencySource === 'manufacturer' && <Badge tone="rose" className="ms-1.5">تعليمات الشركة</Badge>}
                  </p>
                  {s.alternateNights && <Badge tone="warn" className="mt-1.5"><Repeat /> بالتناوب</Badge>}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}

export function Separations({ plan, byId }: { plan: RoutinePlan; byId: (id: string) => Product | undefined }) {
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2 font-semibold"><Split className="h-5 w-5 text-sep" /> منتجات يُفضّل الفصل بينها</p>
      <ul className="mt-3 space-y-2">
        {plan.separations.map((s, i) => (
          <li key={i} className="rounded-2xl bg-sep-bg/60 p-3 text-[13.5px] leading-6">
            <span className="latin font-medium">{byId(s.aId)?.name}</span> <span className="text-ink-muted">و</span> <span className="latin font-medium">{byId(s.bId)?.name}</span>
            <span className="block text-xs text-sep">{s.reason}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
