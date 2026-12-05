import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { Check, ChevronLeft, Copy, Printer, Trash2 } from 'lucide-react'
import { IN_CLAUDE } from '@/lib/runtime'
import { STATUS_META } from '@/engine/compat'
import { useLab } from '@/hooks/useLab'
import { Badge, Button, Card, Skeleton } from '@/components/ui'
import { ConfirmButton, Disclaimer, EmptyState, ProductImage, ReliabilityRing, SourceList } from '@/components/common'
import { PairCard, PairMatrix, StatusDonut } from '@/components/CompatResults'
import { Separations, SlotCard } from './Routine'
import { reliabilityLabel } from '@/engine/reliability'
import { detectActives, CLASS_INFO } from '@/engine/ingredients'
import { formatDate } from '@/lib/utils'
import type { SourceRef } from '@/lib/types'

const KIND = { product: 'تقرير تحليل منتج', compat: 'تقرير مختبر التوافق', makeup: 'تقرير مختبر المكياج', routine: 'روتين العناية' }

export default function ReportView() {
  const { id } = useParams()
  const nav = useNavigate()
  const { reports, products, loading, removeReport } = useLab()
  const r = reports.find((x) => x.id === id)
  const [copied, setCopied] = useState(false)
  const copySummary = async () => {
    if (!r) return
    const name = (pid: string) => products.find((p) => p.id === pid)?.name ?? ''
    const lines = [
      `PRODUCT LAB — ${r.title}`,
      r.executiveSummary,
      ...(r.pairs ?? []).map((p) => `• ${name(p.aId)} + ${name(p.bId)}: ${STATUS_META[p.status].label}${p.findings[0] ? ` — ${p.findings[0].title}` : ''}`),
      `موثوقية البيانات: ${r.reliability}/100`,
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* الحافظة غير متاحة */
    }
  }
  if (loading && !r) return <div className="container max-w-4xl pt-8"><Skeleton className="h-80" /></div>
  if (!r) return <div className="container max-w-xl pt-10"><EmptyState title="التقرير غير موجود" action={<Button asChild><Link to="/library?tab=reports">التقارير</Link></Button>} /></div>

  const ps = r.productIds.map((pid) => products.find((p) => p.id === pid)).filter(Boolean) as NonNullable<(typeof products)[number]>[]
  const byId = (pid: string) => products.find((p) => p.id === pid)
  const sources = dedupeSources(ps.flatMap((p) => p.research?.sources ?? []))

  return (
    <div className="container max-w-4xl pt-5 sm:pt-8 print:pt-0">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <button onClick={() => nav(-1)} className="flex items-center gap-1 text-sm text-ink-muted hover:text-burgundy"><ChevronLeft className="h-4 w-4 rotate-180" /> رجوع</button>
        <div className="flex gap-1">
          {!IN_CLAUDE && <Button variant="ghost" size="sm" onClick={() => window.print()}><Printer /> طباعة / PDF</Button>}
          <Button variant="ghost" size="sm" onClick={copySummary}>{copied ? <Check /> : <Copy />} {copied ? 'تم النسخ' : 'نسخ الملخص'}</Button>
          <ConfirmButton onConfirm={async () => { await removeReport(r.id); nav('/library?tab=reports') }} label="" confirmLabel="تأكيد الحذف" icon={<Trash2 className="h-4 w-4" />} className="px-2" />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="bg-gradient-to-bl from-rose-50 via-ivory-50 to-white p-6 sm:p-8">
          <p className="latin text-start font-display text-sm tracking-[0.2em] text-rose-muted">PRODUCT LAB · REPORT</p>
          <h1 className="mt-2 text-[24px] font-semibold leading-snug sm:text-[28px]">{KIND[r.kind]}</h1>
          <p className="latin mt-1 text-start text-ink-soft">{r.title}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{formatDate(r.createdAt)}</Badge>
            {r.isDemo && <Badge tone="champagne">يحتوي بيانات تجريبية</Badge>}
          </div>
          <div className="mt-6 flex items-start gap-4">
            <ReliabilityRing score={r.reliability} />
            <div>
              <p className="eyebrow">الملخص التنفيذي</p>
              <p className="mt-1.5 text-[15.5px] leading-8">{r.executiveSummary}</p>
              <p className="mt-1 text-xs text-ink-muted">موثوقية البيانات: {reliabilityLabel(r.reliability)}</p>
            </div>
          </div>
        </div>

        <div className="space-y-8 p-6 sm:p-8">
          {/* صور المنتجات */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">المنتجات</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ps.map((p) => (
                <Link key={p.id} to={`/product/${p.id}`} className="block">
                  <ProductImage product={p} className="aspect-square w-full" />
                  <p className="latin mt-1.5 text-start text-[11px] uppercase tracking-wider text-champagne">{p.brand}</p>
                  <p className="latin line-clamp-2 text-start text-sm">{p.name}</p>
                </Link>
              ))}
              {ps.length < r.productIds.length && <p className="col-span-full text-xs text-ink-muted">بعض المنتجات حُذفت من المكتبة.</p>}
            </div>
          </section>

          {/* جدول المكونات */}
          {ps.some((p) => p.research?.inci) && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">جدول المكونات الفعالة</h2>
              <div className="overflow-x-auto rounded-2xl border hairline">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="bg-ivory-100 text-xs text-ink-muted">
                    <tr><th className="px-3 py-2 text-start font-medium">المنتج</th><th className="px-3 py-2 text-start font-medium">المواد الفعالة المكتشفة</th><th className="px-3 py-2 text-start font-medium">عدد المكونات</th></tr>
                  </thead>
                  <tbody>
                    {ps.map((p) => {
                      const d = detectActives(p.research?.inci).filter((x) => CLASS_INFO[x.cls].potent || ['niacinamide', 'vitc_derivative', 'peptide', 'brightening', 'sunscreen_chemical', 'sunscreen_mineral'].includes(x.cls))
                      return (
                        <tr key={p.id} className="border-t hairline align-top">
                          <td className="latin px-3 py-2.5 text-start">{p.name}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">{d.length ? d.map((x) => <Badge key={x.ingredient + x.cls} tone="rose" className="text-[10.5px]">{x.ingredient}</Badge>) : <span className="text-xs text-ink-muted">{p.research?.inci ? 'لا يوجد' : 'قائمة غير متوفرة'}</span>}</div>
                          </td>
                          <td className="px-3 py-2.5 text-ink-soft">{p.research?.inci?.length ?? '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* نتائج التوافق */}
          {r.pairs && r.pairs.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">مقارنة المنتجات ونتائج التوافق</h2>
              <div className="mb-4"><StatusDonut pairs={r.pairs} /></div>
              <div className="mb-4"><PairMatrix products={ps} pairs={r.pairs} /></div>
              <div className="space-y-3">
                {r.pairs.map((p, i) => {
                  const a = byId(p.aId)
                  const b = byId(p.bId)
                  return a && b ? <PairCard key={i} pair={p} a={a} b={b} defaultOpen /> : null
                })}
              </div>
            </section>
          )}

          {r.routine && (
            <section className="space-y-4">
              <h2 className="text-lg font-semibold">الروتين</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <SlotCard title="صباحاً" icon={null} steps={r.routine.am} byId={byId} tone="am" />
                <SlotCard title="مساءً" icon={null} steps={r.routine.pm} byId={byId} tone="pm" />
              </div>
              {r.routine.separations.length > 0 && <Separations plan={r.routine} byId={byId} />}
            </section>
          )}

          {/* التوصيات */}
          {r.kind === 'product' && ps[0]?.analysis && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">التوصيات وما يجب معرفته</h2>
              <ul className="space-y-2">{ps[0].analysis.mustKnow.map((m, i) => <li key={i} className="flex gap-2 text-[14.5px] leading-7"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-burgundy" />{m}</li>)}</ul>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-lg font-semibold">روابط المصادر</h2>
            <SourceList sources={sources} />
          </section>
          <Disclaimer />
        </div>
      </Card>
    </div>
  )
}

function dedupeSources(s: SourceRef[]) {
  const m = new Map<string, SourceRef>()
  s.forEach((x) => m.set(x.url, x))
  return [...m.values()]
}
