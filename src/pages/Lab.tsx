import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BookmarkPlus, Check, Droplet, FlaskConical, Loader2, Palette, Plus, Sparkles, X } from 'lucide-react'
import { useLab } from '@/hooks/useLab'
import { Button, Card, Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { Disclaimer, EmptyState, ErrorState, InfoNote, ProductImage, ReliabilityRing, UnsplashImage } from '@/components/common'
import { PairCard, PairMatrix, StatusDonut } from '@/components/CompatResults'
import { allPairs, evaluatePair, groupNotes, STATUS_META, STATUS_ORDER } from '@/engine/compat'
import { groupReliability } from '@/engine/reliability'
import { api, ClientError } from '@/lib/api'
import type { PairResult, Product, Report } from '@/lib/types'
import { uid } from '@/lib/storage'
import { cn } from '@/lib/utils'

const LAB_IMG = { id: 'photo-1575249142951-35b95b9bb5b7', credit: 'Content Pixie', url: 'https://unsplash.com/@contentpixie' }

export function summarize(pairs: PairResult[], byId: (id: string) => Product | undefined, mode: 'skincare' | 'makeup') {
  if (!pairs.length) return ''
  const worst = pairs.reduce((a, b) => (STATUS_ORDER[b.status] > STATUS_ORDER[a.status] ? b : a))
  const counts = (Object.keys(STATUS_META) as PairResult['status'][]).map((s) => [s, pairs.filter((p) => p.status === s).length] as const).filter(([, n]) => n)
  const parts = counts.map(([s, n]) => `${n} ${STATUS_META[s].label}`).join('، ')
  const name = (id: string) => byId(id)?.name ?? ''
  const headline =
    worst.status === 'compatible'
      ? `لم تظهر مؤشرات تعارض بين ${mode === 'makeup' ? 'طبقات المكياج' : 'المنتجات'} المختارة بناءً على المكونات المتاحة.`
      : worst.status === 'insufficient'
        ? 'بعض الأزواج لا يمكن الحكم عليها لغياب قوائم المكونات.'
        : `أهم ملاحظة: «${name(worst.aId)}» مع «${name(worst.bId)}» — ${worst.findings[0]?.title ?? STATUS_META[worst.status].label}.`
  return `${headline} النتيجة: ${parts}.`
}

export default function Lab() {
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') === 'makeup' ? 'makeup' : 'skincare'
  const { products, labIds, toggleLab, setLabIds, saveReport, saveProduct, health } = useLab()
  const [refetch, setRefetch] = useState<{ busy: boolean; done: number; total: number; failed: string[] }>({ busy: false, done: 0, total: 0, failed: [] })
  const selected = labIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[]
  const [results, setResults] = useState<PairResult[] | null>(null)
  const [ai, setAi] = useState<{ loading: boolean; error: ClientError | null }>({ loading: false, error: null })
  const [saved, setSaved] = useState<string | null>(null)
  const [picker, setPicker] = useState(false)

  const byId = (id: string) => products.find((p) => p.id === id)
  const pool = useMemo(() => products.filter((p) => (mode === 'makeup' ? p.category === 'makeup' : p.category === 'skincare')), [products, mode])
  const others = products.filter((p) => !pool.includes(p))

  const setMode = (m: string) => {
    params.set('mode', m)
    setParams(params, { replace: true })
    setResults(null)
    setSaved(null)
  }

  const run = async () => {
    setSaved(null)
    const pairs = allPairs(selected).map(([a, b]) => evaluatePair({ a, b, mode }))
    setResults(pairs)
    if (!health.gemini) return
    setAi({ loading: true, error: null })
    try {
      const r = await api.compat(mode, selected, pairs)
      setResults((cur) =>
        (cur ?? pairs).map((p) => {
          const n = r.pairs.find((x) => x.aId === p.aId && x.bId === p.bId)
          if (!n) return p
          const findings = n.raised
            ? [...p.findings, { id: 'ai-raise', status: n.status, title: 'ملاحظة إضافية من التحليل', detail: n.raised, ingredientsA: [], ingredientsB: [], basis: 'تحليل الذكاء الاصطناعي مقيد بمكونات موجودة فعلاً', lowConfidence: true }]
            : p.findings
          return { ...p, status: n.status, narrative: n.narrative, findings }
        }),
      )
      setAi({ loading: false, error: null })
    } catch (e) {
      setAi({ loading: false, error: e as ClientError })
    }
  }

  const missing = selected.filter((p) => !p.research?.inci?.length && !p.isDemo)
  const fetchMissing = async () => {
    setResults(null)
    setRefetch({ busy: true, done: 0, total: missing.length, failed: [] })
    const failed: string[] = []
    for (const p of missing) {
      try {
        const research = await api.research({ brand: p.brand, name: p.name, productType: p.productType, declaredConcentration: p.declaredConcentration })
        await saveProduct({ ...p, research, imageUrl: p.imageUrl || research.imageUrl || null })
        if (!research.inci?.length) failed.push(p.name)
      } catch {
        failed.push(p.name)
      }
      setRefetch((r) => ({ ...r, done: r.done + 1 }))
    }
    setRefetch((r) => ({ ...r, busy: false, failed }))
  }

  const save = async () => {
    if (!results) return
    const r: Report = {
      id: uid('r'),
      kind: mode === 'makeup' ? 'makeup' : 'compat',
      title: selected.map((p) => p.name).join(' + '),
      productIds: selected.map((p) => p.id),
      createdAt: new Date().toISOString(),
      reliability: groupReliability(selected),
      executiveSummary: summarize(results, byId, mode),
      pairs: results,
      isDemo: selected.some((p) => p.isDemo),
    }
    await saveReport(r)
    setSaved(r.id)
  }

  return (
    <div className="container max-w-5xl pt-6 sm:pt-10">
      <div className="grid items-center gap-6 md:grid-cols-[1fr_280px]">
        <div>
          <p className="eyebrow latin text-start">{mode === 'makeup' ? 'Makeup Lab' : 'Compatibility Lab'}</p>
          <h1 className="mt-1 text-[26px] font-semibold sm:text-3xl">{mode === 'makeup' ? 'مختبر المكياج' : 'مختبر توافق المنتجات'}</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-7 text-ink-soft">
            {mode === 'makeup'
              ? 'اختبري توافق طبقات المكياج: قاعدة التركيبة، واحتمال التكتل والتقشر وضعف الثبات.'
              : 'أضيفي منتجين أو أكثر، ونقارنها زوجياً: المكونات المشتركة، التداخلات المعروفة، احتمالية التهيج، والتوقيت الأنسب.'}
          </p>
        </div>
        <UnsplashImage id={LAB_IMG.id} alt="عبوة سيروم بقطارة" credit={LAB_IMG.credit} creditUrl={LAB_IMG.url} w={600} className="hidden aspect-[4/3] rounded-3xl md:block" />
      </div>

      <Tabs value={mode} onValueChange={setMode} className="mt-6">
        <TabsList>
          <TabsTrigger value="skincare"><Droplet />العناية بالبشرة</TabsTrigger>
          <TabsTrigger value="makeup"><Palette />المكياج</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* المنتجات المختارة */}
      <Card className="mt-5 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold">المنتجات في المختبر <span className="font-normal text-ink-muted">({selected.length}/6)</span></p>
          {selected.length > 0 && <button onClick={() => { setLabIds([]); setResults(null) }} className="text-xs text-ink-muted hover:text-sep">تفريغ</button>}
        </div>
        <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
          <AnimatePresence>
            {selected.map((p) => (
              <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-[104px] shrink-0">
                <ProductImage product={p} className="aspect-square w-full" />
                <p className="latin mt-1.5 line-clamp-2 text-start text-[11.5px] leading-4 text-ink">{p.name}</p>
                {!p.research?.inci && <p className="text-[10px] text-unk">بلا مكونات</p>}
                <button onClick={() => { toggleLab(p.id); setResults(null) }} className="absolute left-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white/90 shadow-soft" aria-label="إزالة">
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          {selected.length < 6 && (
            <button onClick={() => setPicker((s) => !s)} className="grid aspect-square w-[104px] shrink-0 place-items-center rounded-2xl border-2 border-dashed border-rose-dusty text-rose-muted hover:border-rose-muted">
              <span className="flex flex-col items-center gap-1 text-xs"><Plus className="h-5 w-5" /> إضافة</span>
            </button>
          )}
        </div>

        {picker && (
          <div className="mt-4 border-t hairline pt-4">
            {pool.length + others.length === 0 ? (
              <EmptyState title="مكتبتك فارغة" text="أضيفي منتجات أولاً، أو جرّبي البيانات التجريبية من صفحة المكتبة." action={<Button asChild size="sm"><Link to="/add">إضافة منتج</Link></Button>} />
            ) : (
              <>
                <PickGrid items={pool} labIds={labIds} onToggle={(id) => { toggleLab(id); setResults(null) }} />
                {others.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-ink-muted">منتجات من الفئة الأخرى ({others.length})</summary>
                    <div className="mt-3"><PickGrid items={others} labIds={labIds} onToggle={(id) => { toggleLab(id); setResults(null) }} /></div>
                  </details>
                )}
              </>
            )}
          </div>
        )}

        {missing.length > 0 && (
          <div className="mt-4 rounded-2xl bg-unk-bg/70 p-3.5">
            <p className="text-[13px] leading-6 text-ink-soft">
              {missing.length === 1 ? 'منتج واحد' : `${missing.length} منتجات`} بلا قائمة مكونات بعد، لذلك ستظهر نتيجته «معلومات غير كافية».
            </p>
            <Button variant="secondary" size="sm" className="mt-2" disabled={refetch.busy || (health.checked && !health.tavily)} onClick={fetchMissing}>
              {refetch.busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {refetch.busy ? `جارٍ البحث عن المكونات ${refetch.done}/${refetch.total}` : 'ابحثي عن مكوناتها الآن'}
            </Button>
            {!refetch.busy && refetch.failed.length > 0 && (
              <p className="mt-2 text-xs leading-5 text-sep">لم نجد قائمة موثقة لـ: <span className="latin">{refetch.failed.join('، ')}</span>. افتحي صفحة المنتج وصححي الاسم كما هو على العبوة، أو صوّري ظهر العبوة.</p>
            )}
          </div>
        )}

        <Button className="mt-4 w-full" size="lg" disabled={selected.length < 2 || refetch.busy} onClick={run}>
          <FlaskConical /> {selected.length < 2 ? 'اختاري منتجين على الأقل' : `ابدئي اختبار التوافق (${allPairs(selected).length} ${allPairs(selected).length === 1 ? 'مقارنة' : 'مقارنات'})`}
        </Button>
      </Card>

      {/* النتائج */}
      {results && (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-8 space-y-5">
          <Card className="p-5 sm:p-6">
            <p className="eyebrow">الملخص التنفيذي</p>
            <p className="mt-2 text-[16px] leading-8 text-ink">{summarize(results, byId, mode)}</p>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-6">
              <StatusDonut pairs={results} />
              <div className="flex items-center gap-3">
                <ReliabilityRing score={groupReliability(selected)} size={56} />
                <div className="text-xs leading-5 text-ink-muted">درجة موثوقية<br />البيانات المستخدمة</div>
              </div>
            </div>
            {groupNotes(selected).length > 0 && mode === 'skincare' && (
              <div className="mt-5 space-y-2">{groupNotes(selected).map((n, i) => <InfoNote key={i}>{n}</InfoNote>)}</div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {!saved ? (
                <Button onClick={save} variant="secondary"><BookmarkPlus /> حفظ التقرير</Button>
              ) : (
                <Button asChild variant="soft"><Link to={`/report/${saved}`}><Check /> تم الحفظ — عرض التقرير</Link></Button>
              )}
              {mode === 'skincare' && <Button asChild variant="ghost"><Link to="/routine">بناء روتين من هذه المنتجات</Link></Button>}
            </div>
          </Card>

          {ai.loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm text-ink-soft shadow-soft">
              <Loader2 className="h-4 w-4 animate-spin text-rose-muted" /> نكتب الشرح المفصّل لكل زوج…
            </div>
          )}
          {ai.error && <ErrorState message={`نتائج القواعد معروضة، لكن تعذّر توليد الشرح المفصّل: ${ai.error.message}`} code={ai.error.code} onRetry={run} />}
          {!health.gemini && health.checked && (
            <InfoNote>النتائج أدناه من محرك القواعد الموثق. الشرح المفصّل بالذكاء الاصطناعي يتفعّل بعد إضافة مفتاح Gemini.</InfoNote>
          )}

          <PairMatrix products={selected} pairs={results} />

          <div className="space-y-3">
            {[...results]
              .sort((x, y) => STATUS_ORDER[y.status] - STATUS_ORDER[x.status])
              .map((p, i) => (
                <PairCard key={`${p.aId}-${p.bId}`} pair={p} a={byId(p.aId)!} b={byId(p.bId)!} defaultOpen={i === 0} />
              ))}
          </div>
          <Disclaimer />
          <p className="text-center text-[11.5px] leading-5 text-ink-muted">
            <Sparkles className="me-1 inline h-3 w-3" />
            لا نعتبر وجود مكونين معاً تعارضاً تلقائياً، ولا نوصي بخلط المنتجات معاً في العبوة أو الكف.
          </p>
        </motion.section>
      )}
    </div>
  )
}

function PickGrid({ items, labIds, onToggle }: { items: Product[]; labIds: string[]; onToggle: (id: string) => void }) {
  if (!items.length) return <p className="text-sm text-ink-muted">لا توجد منتجات في هذه الفئة.</p>
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {items.map((p) => {
        const on = labIds.includes(p.id)
        return (
          <button key={p.id} onClick={() => onToggle(p.id)} className={cn('relative rounded-2xl border p-1.5 text-start transition', on ? 'border-burgundy bg-rose-50' : 'hairline bg-white')}>
            <ProductImage product={p} className="aspect-square w-full" rounded="rounded-xl" />
            <p className="latin mt-1 line-clamp-2 text-start text-[11px] leading-4">{p.name}</p>
            {on && <span className="absolute left-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full bg-burgundy text-white"><Check className="h-3 w-3" /></span>}
          </button>
        )
      })}
    </div>
  )
}
