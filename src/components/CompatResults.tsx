import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, Layers, Sparkles } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import type { CompatStatus, PairResult, Product } from '@/lib/types'
import { STATUS_META } from '@/engine/compat'
import { Badge, Card } from './ui'
import { ProductImage, StatusBadge } from './common'
import { cn } from '@/lib/utils'

export const STATUS_COLOR: Record<CompatStatus, string> = { compatible: '#4F7A63', precaution: '#A8742F', separate: '#A4475A', insufficient: '#9C94A0' }

export function StatusDonut({ pairs }: { pairs: PairResult[] }) {
  const data = (Object.keys(STATUS_META) as CompatStatus[])
    .map((s) => ({ s, v: pairs.filter((p) => p.status === s).length }))
    .filter((d) => d.v > 0)
  return (
    <div className="flex items-center gap-5">
      <div className="h-28 w-28 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="v" innerRadius={34} outerRadius={52} paddingAngle={3} stroke="none" isAnimationActive>
              {data.map((d) => <Cell key={d.s} fill={STATUS_COLOR[d.s]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.s} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[d.s] }} />
            <span className="w-4 font-semibold text-ink">{d.v}</span>
            <span className="text-ink-soft">{STATUS_META[d.s].label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PairMatrix({ products, pairs }: { products: Product[]; pairs: PairResult[] }) {
  if (products.length < 3) return null
  const get = (a: string, b: string) => pairs.find((p) => (p.aId === a && p.bId === b) || (p.aId === b && p.bId === a))
  return (
    <div className="no-scrollbar overflow-x-auto">
      <table className="border-separate border-spacing-1.5">
        <thead>
          <tr>
            <th />
            {products.map((p) => (
              <th key={p.id} className="w-12"><ProductImage product={p} className="mx-auto h-10 w-10" rounded="rounded-xl" /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {products.map((row) => (
            <tr key={row.id}>
              <td className="pe-2"><ProductImage product={row} className="h-10 w-10" rounded="rounded-xl" /></td>
              {products.map((col) => {
                if (row.id === col.id) return <td key={col.id} className="h-10 w-12 rounded-xl bg-ivory-100" />
                const p = get(row.id, col.id)
                return (
                  <td key={col.id} title={p ? STATUS_META[p.status].label : ''}>
                    <a href={p ? `#pair-${p.aId}-${p.bId}` : undefined} className="block h-10 w-12 rounded-xl" style={{ background: p ? `${STATUS_COLOR[p.status]}26` : undefined }}>
                      <span className="grid h-full place-items-center">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: p ? STATUS_COLOR[p.status] : '#ddd' }} />
                      </span>
                    </a>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PairCard({ pair, a, b, defaultOpen }: { pair: PairResult; a: Product; b: Product; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const n = pair.narrative
  return (
    <motion.div id={`pair-${pair.aId}-${pair.bId}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="scroll-mt-24">
      <Card className="overflow-hidden">
        <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-4 text-start sm:p-5">
          <div className="flex -space-x-3 space-x-reverse">
            <ProductImage product={a} className="h-12 w-12 ring-2 ring-white" rounded="rounded-full" />
            <ProductImage product={b} className="h-12 w-12 ring-2 ring-white" rounded="rounded-full" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="latin truncate text-start text-[13.5px] font-medium text-ink">{a.name}</p>
            <p className="latin truncate text-start text-[13.5px] font-medium text-ink"><span className="text-rose-muted">+</span> {b.name}</p>
            <StatusBadge status={pair.status} className="mt-1.5 text-[11.5px]" />
          </div>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-muted transition', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="space-y-4 border-t hairline bg-ivory-50/60 p-4 sm:p-5">
            {n?.summary && <p className="text-[15px] leading-8 text-ink">{n.summary}</p>}

            {pair.findings.length > 0 && (
              <div className="space-y-2.5">
                {pair.findings.map((f) => (
                  <div key={f.id} className="rounded-2xl bg-white p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={f.status} className="text-[11px]" />
                      <p className="font-medium text-ink">{f.title}</p>
                      {f.lowConfidence && <Badge tone="outline">تقدير</Badge>}
                    </div>
                    <p className="mt-2 text-[13.5px] leading-7 text-ink-soft">{f.detail}</p>
                    {(f.ingredientsA.length > 0 || f.ingredientsB.length > 0) && (
                      <p className="latin mt-1.5 text-start text-[11.5px] text-ink-muted">{[...f.ingredientsA, ...f.ingredientsB].join(' · ')}</p>
                    )}
                    <p className="mt-1.5 text-[11px] text-champagne">الأساس: {f.basis}</p>
                  </div>
                ))}
              </div>
            )}

            {pair.makeup && (
              <div className="rounded-2xl bg-white p-3.5">
                <p className="flex items-center gap-2 font-medium"><Layers className="h-4 w-4 text-rose-muted" /> قاعدة التركيبة</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {[{ p: a, base: pair.makeup.baseA }, { p: b, base: pair.makeup.baseB }].map(({ p, base }) => (
                    <div key={p.id} className="rounded-xl bg-ivory-100 p-3">
                      <p className="latin truncate text-start text-xs text-ink-muted">{p.name}</p>
                      <p className="mt-0.5 font-semibold text-burgundy">{base.label}</p>
                      <p className="mt-1 text-[11.5px] leading-5 text-ink-soft">{base.evidence.join('؛ ')}</p>
                    </div>
                  ))}
                </div>
                <ul className="mt-3 space-y-2">
                  {pair.makeup.risks.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13.5px] leading-7 text-ink-soft">
                      <Badge tone={r.level === 'notable' ? 'sep' : r.level === 'possible' ? 'warn' : 'ok'} className="mt-1 shrink-0">
                        {{ pilling: 'تكتل', separation: 'تجانس', longevity: 'ثبات', flaking: 'تقشر' }[r.kind]}
                      </Badge>
                      {r.text}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs font-medium text-ink">نصائح التطبيق</p>
                <ul className="mt-1 space-y-1 text-[13px] leading-6 text-ink-soft">{pair.makeup.tips.map((t, i) => <li key={i}>• {t}</li>)}</ul>
              </div>
            )}

            {n && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  ['احتمالية التهيج' + (pair.makeup ? ' / التكتل' : ''), n.irritation],
                  ['التداخلات', n.interactions],
                  ['في الروتين نفسه؟', n.sameRoutine],
                  ['التوقيت', n.timing],
                  ['فوائد الجمع', n.benefits],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-white p-3.5">
                      <p className="text-xs font-semibold text-champagne">{k}</p>
                      <p className="mt-1 text-[13.5px] leading-7 text-ink-soft">{v}</p>
                    </div>
                  ))}
              </div>
            )}
            {n?.notes?.length ? <ul className="space-y-1 text-[12.5px] leading-6 text-ink-muted">{n.notes.map((x, i) => <li key={i}>• {x}</li>)}</ul> : null}

            {pair.shared.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-ink-soft">مكونات مشتركة</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{pair.shared.slice(0, 16).map((s) => <Badge key={s} tone="outline" className="latin">{s}</Badge>)}</div>
                <p className="mt-1.5 text-[11px] text-ink-muted">وجود مكوّن مشترك لا يعني تعارضاً بالضرورة.</p>
              </div>
            )}
            {!n && pair.status !== 'insufficient' && (
              <p className="flex items-center gap-1.5 text-xs text-ink-muted"><Sparkles className="h-3.5 w-3.5" /> الشرح المفصّل يُولَّد بالذكاء الاصطناعي عند توفر الخدمة.</p>
            )}
          </div>
        )}
      </Card>
    </motion.div>
  )
}
