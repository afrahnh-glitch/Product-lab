import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Camera, Check, ChevronLeft, Globe, ImagePlus, Loader2, MessageSquareText, PenLine, Search, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { Badge, Button, Card, Input, Progress, Tabs, TabsContent, TabsList, TabsTrigger, Textarea, Skeleton } from '@/components/ui'
import { CameraCapture } from '@/components/CameraCapture'
import { EmptyState, ErrorState, InfoNote, ProductImage, ServiceNotice } from '@/components/common'
import { api, ClientError } from '@/lib/api'
import { ACCEPTED, compressForVision, thumbnail } from '@/lib/image'
import { IN_CLAUDE } from '@/lib/runtime'
import { uid } from '@/lib/storage'
import type { Candidate, Category, IdentifyResult, Product } from '@/lib/types'
import { cn, pct } from '@/lib/utils'
import { useLab } from '@/hooks/useLab'

type Method = 'camera' | 'upload' | 'search' | 'describe'
const MAX_PHOTOS = 4

export default function AddProduct() {
  const [params, setParams] = useSearchParams()
  const method = (params.get('tab') as Method) || 'camera'
  const category: Category = params.get('cat') === 'makeup' ? 'makeup' : 'skincare'
  const [photos, setPhotos] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ClientError | null>(null)
  const [result, setResult] = useState<{ candidates: Candidate[]; quality?: IdentifyResult['imageQuality']; notes?: string; text?: string[]; inci?: string[] | null; origin: Method } | null>(null)
  const [chosen, setChosen] = useState<Candidate | null>(null)

  const setTab = (t: string) => {
    params.set('tab', t)
    setParams(params, { replace: true })
    setResult(null)
    setChosen(null)
    setError(null)
  }

  const identify = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const r = await api.identify(photos)
      setResult({ candidates: r.candidates, quality: r.imageQuality, notes: r.notes, text: r.extractedText, inci: r.inciFromImage, origin: method })
    } catch (e) {
      setError(e as ClientError)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setResult(null)
    setChosen(null)
    setError(null)
  }

  return (
    <div className="container max-w-3xl pt-6 sm:pt-10">
      <p className="eyebrow latin text-start">Add a product</p>
      <h1 className="mt-1 text-[26px] font-semibold sm:text-3xl">أضيفي منتجاً إلى مختبرك</h1>
      <p className="mt-2 text-[15px] leading-7 text-ink-soft">لا تحتاجين إلى معرفة الاسم الكامل — صوّري العبوة، أو اكتبي جزءاً من الاسم، أو صفيه بكلماتك.</p>

      <div className="mt-5 flex items-center gap-2">
        {(['skincare', 'makeup'] as Category[]).map((c) => (
          <button
            key={c}
            onClick={() => {
              params.set('cat', c)
              setParams(params, { replace: true })
            }}
            className={cn('h-9 rounded-full px-4 text-sm transition', category === c ? 'bg-burgundy text-white' : 'bg-white text-ink-soft border hairline')}
          >
            {c === 'skincare' ? 'عناية بالبشرة' : 'مكياج'}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <ServiceNotice />
      </div>

      <AnimatePresence mode="wait">
        {chosen ? (
          <motion.div key="confirm" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <ConfirmForm candidate={chosen} photos={photos} inciFromImage={chosen.origin === 'vision' ? result?.inci ?? null : null} defaultCategory={category} onBack={() => setChosen(null)} />
          </motion.div>
        ) : (
          <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Tabs value={method} onValueChange={setTab} className="mt-6">
              <TabsList className="no-scrollbar flex w-full overflow-x-auto">
                <TabsTrigger value="camera"><Camera />تصوير</TabsTrigger>
                <TabsTrigger value="upload"><Upload />رفع صور</TabsTrigger>
                <TabsTrigger value="search"><Search />بحث</TabsTrigger>
                <TabsTrigger value="describe"><MessageSquareText />وصف</TabsTrigger>
              </TabsList>

              <TabsContent value="camera" className="mt-5 focus:outline-none">
                <CameraCapture disabled={busy || photos.length >= MAX_PHOTOS} onCapture={(d) => setPhotos((p) => [...p, d].slice(0, MAX_PHOTOS))} />
                <PhotoTray photos={photos} setPhotos={setPhotos} busy={busy} onIdentify={identify} />
              </TabsContent>

              <TabsContent value="upload" className="mt-5 focus:outline-none">
                <UploadZone disabled={busy || photos.length >= MAX_PHOTOS} onAdd={(d) => setPhotos((p) => [...p, ...d].slice(0, MAX_PHOTOS))} />
                <PhotoTray photos={photos} setPhotos={setPhotos} busy={busy} onIdentify={identify} />
              </TabsContent>

              <TabsContent value="search" className="mt-5 focus:outline-none">
                <SmartSearch category={category} onPick={setChosen} />
              </TabsContent>

              <TabsContent value="describe" className="mt-5 focus:outline-none">
                <Describe onPick={setChosen} />
              </TabsContent>
            </Tabs>

            {busy && (
              <Card className="mt-5 p-5">
                <div className="flex items-center gap-3 text-sm text-ink-soft">
                  <Loader2 className="h-5 w-5 animate-spin text-rose-muted" />
                  نقرأ النصوص على العبوة ونتعرف على المنتج…
                </div>
                <div className="mt-4 grid gap-3">
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                </div>
              </Card>
            )}
            {error && (
              <div className="mt-5">
                <ErrorState message={error.message} code={error.code} onRetry={identify} />
              </div>
            )}
            {result && <Candidates result={result} photos={photos} onPick={setChosen} onReset={reset} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------- الصور الملتقطة ---------- */
function PhotoTray({ photos, setPhotos, busy, onIdentify }: { photos: string[]; setPhotos: (f: (p: string[]) => string[]) => void; busy: boolean; onIdentify: () => void }) {
  if (!photos.length) return null
  return (
    <Card className="mt-5 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-medium">
          معاينة الصور <span className="text-ink-muted">({photos.length}/{MAX_PHOTOS})</span>
        </p>
        <button className="text-xs text-ink-muted hover:text-sep" onClick={() => setPhotos(() => [])}>
          حذف الكل
        </button>
      </div>
      <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
        {photos.map((p, i) => (
          <div key={i} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-ivory-200">
            <img src={p} alt={`صورة ${i + 1}`} className="h-full w-full object-cover" />
            <button
              onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
              className="absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-ink"
              aria-label="حذف الصورة"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <Button className="mt-4 w-full" size="lg" onClick={onIdentify} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} تعرّفي على المنتج
      </Button>
      <p className="mt-2 text-center text-xs text-ink-muted">الصور تُضغط قبل الإرسال مع الحفاظ على وضوح النصوص.</p>
    </Card>
  )
}

function UploadZone({ onAdd, disabled }: { onAdd: (d: string[]) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [working, setWorking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const handle = async (files: FileList | File[] | null) => {
    if (!files) return
    setErr(null)
    setWorking(true)
    const out: string[] = []
    let rejected = 0
    for (const f of Array.from(files).slice(0, MAX_PHOTOS)) {
      try {
        out.push(await compressForVision(f))
      } catch {
        rejected++
      }
    }
    if (rejected) setErr('بعض الملفات غير مدعومة. الصيغ المدعومة: JPG وPNG وWEBP.')
    onAdd(out)
    setWorking(false)
  }
  return (
    <>
      <button
        type="button"
        disabled={disabled || working}
        onClick={() => ref.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          handle(e.dataTransfer.files)
        }}
        className={cn(
          'flex w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition disabled:opacity-50',
          drag ? 'border-burgundy bg-rose-50' : 'border-rose-dusty bg-white hover:border-rose-muted',
        )}
      >
        {working ? <Loader2 className="h-9 w-9 animate-spin text-rose-muted" /> : <ImagePlus className="h-9 w-9 text-rose-muted" />}
        <p className="mt-3 font-medium text-ink">{working ? 'جارٍ تجهيز الصور…' : 'اختاري صوراً من معرض الصور'}</p>
        <p className="mt-1 text-sm text-ink-muted">JPG · PNG · WEBP — حتى {MAX_PHOTOS} صور للمنتج نفسه</p>
      </button>
      {err && <p className="mt-2 text-sm text-sep">{err}</p>}
      <input ref={ref} type="file" accept={ACCEPTED.join(',')} multiple hidden onChange={(e) => handle(e.target.files)} />
    </>
  )
}

/* ---------- البحث الذكي ---------- */
function SmartSearch({ category, onPick }: { category: Category; onPick: (c: Candidate) => void }) {
  const { products } = useLab()
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(false)
  const [web, setWeb] = useState<{ loading: boolean; items: Candidate[]; error: ClientError | null; done: boolean }>({ loading: false, items: [], error: null, done: false })

  const local = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (s.length < 2) return []
    return products.filter((p) => `${p.brand} ${p.name}`.toLowerCase().includes(s)).slice(0, 4)
  }, [q, products])

  useEffect(() => {
    const s = q.trim()
    setWeb({ loading: false, items: [], error: null, done: false })
    if (s.length < 3) {
      setItems([])
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      if (IN_CLAUDE && local.length && s.length < 4) return
      setLoading(true)
      try {
        const r = await api.suggest(s, ctrl.signal)
        setItems(r.candidates)
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, IN_CLAUDE ? 900 : 450)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  const runWeb = async () => {
    setWeb({ loading: true, items: [], error: null, done: false })
    try {
      const r = await api.describe(q, 'name')
      setWeb({ loading: false, items: r.candidates, error: null, done: true })
    } catch (e) {
      setWeb({ loading: false, items: [], error: e as ClientError, done: true })
    }
  }

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={IN_CLAUDE ? 'مثال: سيرافي، اورديناري نياسيناميد، cerave pm' : 'مثال: ordinary niacin أو cerave pm'}
          className="h-14 pr-12 latin text-start"
          dir="auto"
          autoFocus
          enterKeyHint="search"
          onKeyDown={(e) => e.key === 'Enter' && q.trim().length >= 3 && runWeb()}
        />
        {loading && <Loader2 className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-rose-muted" />}
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        {IN_CLAUDE
          ? 'اكتبي جزءاً من الاسم بالعربية أو الإنجليزية (مثل «سيرافي» أو «ordinary niacin») ويقترح Claude المنتجات المطابقة.'
          : 'اكتبي اسم العلامة أو جزءاً من اسم المنتج. الاقتراحات الفورية من قاعدة Open Beauty Facts المفتوحة.'}
      </p>

      {local.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-ink-muted">من مكتبتك</p>
          <div className="space-y-2">
            {local.map((p) => (
              <Link key={p.id} to={`/product/${p.id}`} className="flex items-center gap-3 rounded-2xl border hairline bg-white p-2.5">
                <ProductImage product={p} className="h-12 w-12" rounded="rounded-xl" />
                <span className="latin flex-1 truncate text-start text-sm">{p.brand} — {p.name}</span>
                <ChevronLeft className="h-4 w-4 text-ink-muted" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-ink-muted">اقتراحات</p>
          <div className="grid gap-2">
            {items.map((c, i) => (
              <SuggestionRow key={i} c={{ ...c, category: c.category ?? category }} onPick={onPick} />
            ))}
          </div>
        </div>
      )}

      {q.trim().length >= 3 && (
        <Card className="mt-5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">لم تجدي المنتج؟</p>
              <p className="text-xs text-ink-muted">{IN_CLAUDE ? `اطلبي اقتراحات أوسع من Claude لـ «${q}».` : `ابحثي في الإنترنت عن «${q}» ونقترح المنتجات المطابقة من النتائج.`}</p>
            </div>
            <Button variant="soft" onClick={runWeb} disabled={web.loading}>
              {web.loading ? <Loader2 className="animate-spin" /> : <Globe />} بحث موسّع
            </Button>
          </div>
          {web.loading && <Skeleton className="mt-4 h-16" />}
          {web.error && (
            <div className="mt-4">
              <ErrorState message={web.error.message} code={web.error.code} onRetry={runWeb} />
            </div>
          )}
          {web.done && !web.error && !web.items.length && <p className="mt-4 text-sm text-ink-muted">لم نجد منتجاً مطابقاً في النتائج. جرّبي كتابة اسم العلامة بشكل مختلف أو استخدمي الوصف.</p>}
          {web.items.length > 0 && (
            <div className="mt-4 grid gap-2">
              {web.items.map((c, i) => (
                <SuggestionRow key={i} c={c} onPick={onPick} showConfidence />
              ))}
            </div>
          )}
        </Card>
      )}
      <ManualEntry onPick={onPick} category={category} />
    </div>
  )
}

function SuggestionRow({ c, onPick, showConfidence }: { c: Candidate; onPick: (c: Candidate) => void; showConfidence?: boolean }) {
  return (
    <button onClick={() => onPick(c)} className="flex w-full items-center gap-3 rounded-2xl border hairline bg-white p-2.5 text-start transition hover:border-rose-muted/60">
      <ProductImage product={{ photos: [], imageUrl: c.imageUrl, brand: c.brand, name: c.name }} className="h-14 w-14 shrink-0" rounded="rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="latin block truncate text-start text-[11px] uppercase tracking-[0.12em] text-champagne">{c.brand}</span>
        <span className="latin block truncate text-start text-sm font-medium text-ink">{c.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
          {c.productType && <span>{c.productType}</span>}
          {c.imageSource && <span className="latin">· {c.imageSource}</span>}
          {showConfidence && <span>· تطابق {pct(c.confidence)}</span>}
        </span>
      </span>
      <ChevronLeft className="h-4 w-4 shrink-0 text-ink-muted" />
    </button>
  )
}

/* ---------- الوصف التقريبي ---------- */
const EXAMPLES = ['سيروم من ذا أورديناري لونه بني وقطارة', 'كريم أساس سائل من مايبيلين عبوة زجاجية مطفي', 'واقي شمس كوري أنبوب أبيض فيه أزرق']
function Describe({ onPick }: { onPick: (c: Candidate) => void }) {
  const [text, setText] = useState('')
  const [state, setState] = useState<{ loading: boolean; items: Candidate[]; error: ClientError | null; done: boolean; note?: string }>({ loading: false, items: [], error: null, done: false })
  const run = async () => {
    setState({ loading: true, items: [], error: null, done: false })
    try {
      const r = await api.describe(text, 'description')
      setState({ loading: false, items: r.candidates, error: null, done: true, note: r.note })
    } catch (e) {
      setState({ loading: false, items: [], error: e as ClientError, done: true })
    }
  }
  return (
    <div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="صفي المنتج بكلماتك: العلامة، اللون، شكل العبوة، القوام…" />
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        {EXAMPLES.map((e) => (
          <button key={e} onClick={() => setText(e)} className="shrink-0 rounded-full border hairline bg-white px-3 py-1.5 text-xs text-ink-soft hover:text-burgundy">
            {e}
          </button>
        ))}
      </div>
      <Button className="mt-4 w-full" size="lg" disabled={text.trim().length < 6 || state.loading} onClick={run}>
        {state.loading ? <Loader2 className="animate-spin" /> : <Sparkles />} ابحثي عن المنتج المحتمل
      </Button>
      {state.loading && (
        <div className="mt-5 grid gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      )}
      {state.error && (
        <div className="mt-5">
          <ErrorState message={state.error.message} code={state.error.code} onRetry={run} />
        </div>
      )}
      {state.done && !state.error && (
        <div className="mt-5">
          {state.items.length ? (
            <>
              <p className="mb-2 text-sm text-ink-soft">المنتجات المحتملة — اختاري المطابق لتأكيده:</p>
              <div className="grid gap-2">
                {state.items.map((c, i) => (
                  <div key={i}>
                    <SuggestionRow c={c} onPick={onPick} showConfidence />
                    {c.reason && <p className="mt-1 px-2 text-xs leading-5 text-ink-muted">{c.reason}</p>}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState title="لم نتمكن من تحديد المنتج" text={state.note || 'أضيفي تفاصيل أكثر مثل اسم العلامة أو نوع المنتج، أو جرّبي التصوير.'} />
          )}
        </div>
      )}
    </div>
  )
}

function ManualEntry({ onPick, category }: { onPick: (c: Candidate) => void; category: Category }) {
  return (
    <button
      onClick={() => onPick({ brand: '', name: '', productType: '', category, confidence: 1, origin: 'search' })}
      className="mt-5 flex w-full items-center justify-center gap-2 text-sm text-ink-muted hover:text-burgundy"
    >
      <PenLine className="h-4 w-4" /> أعرف الاسم — إدخال يدوي
    </button>
  )
}

/* ---------- نتائج التعرف ---------- */
function Candidates({ result, photos, onPick, onReset }: { result: { candidates: Candidate[]; quality?: IdentifyResult['imageQuality']; notes?: string; text?: string[] }; photos: string[]; onPick: (c: Candidate) => void; onReset: () => void }) {
  const unclear = result.quality === 'unclear' || (result.candidates[0]?.confidence ?? 0) < 0.6
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{result.candidates.length > 1 ? 'الاحتمالات الأقرب' : 'المنتج المحتمل'}</h2>
        <button onClick={onReset} className="text-sm text-ink-muted hover:text-burgundy">بدء من جديد</button>
      </div>
      {unclear && (
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl bg-warn-bg p-3.5 text-[13px] leading-6 text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>الصورة غير واضحة بما يكفي للتأكد. لن نبدأ التحليل قبل تأكيدك — يمكنك اختيار الاحتمال الصحيح أو تصوير الواجهة بإضاءة أفضل.</p>
        </div>
      )}
      {result.candidates.length === 0 ? (
        <EmptyState title="لم نتمكن من التعرف على المنتج" text={result.notes || 'جرّبي تصوير الواجهة الأمامية بحيث يظهر الاسم بوضوح، أو استخدمي البحث بالاسم.'} />
      ) : (
        <div className="grid gap-3">
          {result.candidates.map((c, i) => (
            <Card key={i} className={cn('p-4', i === 0 && 'border-rose-muted/50')}>
              <div className="flex items-start gap-4">
                <ProductImage product={{ photos: i === 0 && photos[0] ? [photos[0]] : [], imageUrl: c.imageUrl, brand: c.brand, name: c.name }} className="h-20 w-20 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="latin truncate text-start text-[11px] uppercase tracking-[0.12em] text-champagne">{c.brand || 'علامة غير مقروءة'}</p>
                  <p className="latin text-start font-medium text-ink">{c.name || 'اسم غير مقروء'}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.productType && <Badge>{c.productType}</Badge>}
                    {c.declaredConcentration && <Badge tone="rose">{c.declaredConcentration}</Badge>}
                    {c.size && <Badge tone="outline">{c.size}</Badge>}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Progress value={c.confidence * 100} className="h-1 flex-1" />
                    <span className="text-xs font-medium text-ink-soft">ثقة {pct(c.confidence)}</span>
                  </div>
                  {c.reason && <p className="mt-2 text-xs leading-5 text-ink-muted">{c.reason}</p>}
                </div>
              </div>
              <Button className="mt-4 w-full" variant={i === 0 ? 'primary' : 'secondary'} onClick={() => onPick(c)}>
                <Check /> هذا هو المنتج
              </Button>
            </Card>
          ))}
        </div>
      )}
      {result.text && result.text.length > 0 && (
        <details className="mt-4 rounded-2xl bg-white p-4 text-sm">
          <summary className="cursor-pointer text-ink-soft">النصوص المقروءة من العبوة</summary>
          <p className="latin mt-2 text-start text-xs leading-6 text-ink-muted">{result.text.join(' · ')}</p>
        </details>
      )}
      <button
        onClick={() => onPick({ brand: result.candidates[0]?.brand ?? '', name: '', productType: '', category: 'skincare', confidence: 0, origin: 'vision' })}
        className="mt-4 flex w-full items-center justify-center gap-2 text-sm text-ink-muted hover:text-burgundy"
      >
        <PenLine className="h-4 w-4" /> ليس أياً منها — أدخل الاسم بنفسي
      </button>
    </motion.div>
  )
}

/* ---------- تأكيد هوية المنتج ---------- */
function ConfirmForm({ candidate, photos, inciFromImage, defaultCategory, onBack }: { candidate: Candidate; photos: string[]; inciFromImage: string[] | null; defaultCategory: Category; onBack: () => void }) {
  const nav = useNavigate()
  const { saveProduct } = useLab()
  const [f, setF] = useState({
    brand: candidate.brand,
    name: candidate.name,
    productType: candidate.productType,
    category: candidate.category ?? defaultCategory,
    declaredConcentration: candidate.declaredConcentration ?? '',
    size: candidate.size ?? '',
  })
  const [usePhotos, setUsePhotos] = useState(candidate.origin === 'vision')
  const [saving, setSaving] = useState(false)
  const valid = f.name.trim().length >= 2 && f.brand.trim().length >= 1

  const submit = async () => {
    setSaving(true)
    const now = new Date().toISOString()
    // صور مصغرة فقط تُحفظ مع المنتج (التخزين أخف وأسرع)
    const thumbs = usePhotos ? await Promise.all(photos.slice(0, 2).map((d) => thumbnail(d, 520).catch(() => d))) : []
    const p: Product = {
      id: uid('p'),
      createdAt: now,
      updatedAt: now,
      brand: f.brand.trim(),
      name: f.name.trim(),
      productType: f.productType.trim(),
      category: f.category,
      declaredConcentration: f.declaredConcentration.trim() || null,
      size: f.size.trim() || null,
      photos: thumbs,
      imageUrl: candidate.imageUrl ?? null,
      imageSource: candidate.imageSource ?? null,
      identity: { method: candidate.origin, confidence: candidate.confidence, confirmedAt: now },
      saved: true,
      research: inciFromImage?.length
        ? {
            inci: inciFromImage, inciSourceUrl: null, inciVerified: true, versions: [], concentrations: [], directions: null, ph: null, size: null, claims: [],
            sources: [{ url: '', title: 'صورة قائمة المكونات على العبوة', domain: 'صورتك', kind: 'package', accessedAt: now }],
            notes: ['قائمة المكونات مقروءة من صورة العبوة التي التقطتِها.'], verification: { checked: inciFromImage.length, removed: [] }, fetchedAt: now, origin: 'package',
          }
        : undefined,
    }
    await saveProduct(p)
    nav(`/product/${p.id}?run=1`)
  }

  return (
    <Card className="mt-6 p-5 sm:p-6">
      <button onClick={onBack} className="mb-4 flex items-center gap-1 text-sm text-ink-muted hover:text-burgundy">
        <ChevronLeft className="h-4 w-4 rotate-180" /> رجوع
      </button>
      <h2 className="text-xl font-semibold">تأكيد هوية المنتج</h2>
      <p className="mt-1 text-sm leading-6 text-ink-soft">راجعي البيانات وصححيها إن لزم. لن يبدأ البحث والتحليل إلا بعد تأكيدك.</p>

      <div className="mt-5 flex items-center gap-4">
        <ProductImage product={{ photos: usePhotos ? photos : [], imageUrl: candidate.imageUrl, brand: f.brand, name: f.name }} className="h-24 w-24 shrink-0" />
        <div className="text-xs leading-5 text-ink-muted">
          {candidate.imageUrl && <p>الصورة من: <span className="latin">{candidate.imageSource}</span></p>}
          {photos.length > 0 && (
            <label className="mt-1 flex items-center gap-2">
              <input type="checkbox" checked={usePhotos} onChange={(e) => setUsePhotos(e.target.checked)} className="accent-burgundy" />
              استخدام صورتي كصورة للمنتج
            </label>
          )}
          {candidate.origin === 'vision' && <p className="mt-1">ثقة التعرف: {pct(candidate.confidence)}</p>}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="العلامة التجارية">
          <Input value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} className="latin text-start" dir="auto" placeholder="The Ordinary" />
        </Field>
        <Field label="اسم المنتج">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="latin text-start" dir="auto" placeholder="Niacinamide 10% + Zinc 1%" />
        </Field>
        <Field label="نوع المنتج">
          <Input value={f.productType} onChange={(e) => setF({ ...f, productType: e.target.value })} placeholder="سيروم، مرطب، كريم أساس…" />
        </Field>
        <Field label="الفئة">
          <div className="flex gap-2">
            {(['skincare', 'makeup'] as Category[]).map((c) => (
              <button
                key={c}
                onClick={() => setF({ ...f, category: c })}
                className={cn('h-12 flex-1 rounded-2xl border text-sm transition', f.category === c ? 'border-burgundy bg-burgundy text-white' : 'hairline bg-white text-ink-soft')}
              >
                {c === 'skincare' ? 'عناية' : 'مكياج'}
              </button>
            ))}
          </div>
        </Field>
        <Field label="التركيز المعلن (اختياري)">
          <Input value={f.declaredConcentration} onChange={(e) => setF({ ...f, declaredConcentration: e.target.value })} placeholder="مثل 10%" dir="ltr" />
        </Field>
        <Field label="حجم العبوة (اختياري)">
          <Input value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })} placeholder="30ml" dir="ltr" />
        </Field>
      </div>

      <div className="mt-5">
        <InfoNote>
          {inciFromImage?.length
            ? `قرأنا قائمة المكونات من صورتك (${inciFromImage.length} مكوّناً). سنحلل المنتج بناءً عليها مباشرة.`
            : IN_CLAUDE
              ? 'بعد التأكيد يجمع Claude قائمة المكونات المعروفة للمنتج ويحللها. للدقة الكاملة يمكنك لاحقاً تصوير قائمة المكونات من ظهر العبوة.'
              : 'بعد التأكيد سنبحث عن قائمة المكونات الكاملة من الموقع الرسمي وقواعد بيانات المكونات، ونتحقق من كل مكوّن مقابل نص المصدر.'}
        </InfoNote>
      </div>
      <Button className="mt-5 w-full" size="lg" disabled={!valid || saving} onClick={submit}>
        {saving ? <Loader2 className="animate-spin" /> : <Check />} تأكيد وبدء التحليل
      </Button>
      <button onClick={onBack} className="mt-3 flex w-full items-center justify-center gap-1.5 text-sm text-ink-muted">
        <Trash2 className="h-4 w-4" /> إلغاء
      </button>
    </Card>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{label}</span>
      {children}
    </label>
  )
}
