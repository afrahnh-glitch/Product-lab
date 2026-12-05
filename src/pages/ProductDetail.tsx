import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertTriangle, BookmarkPlus, Check, CheckCircle2, ChevronLeft, Circle, ExternalLink, FlaskConical, Layers, Loader2, RefreshCw, ShieldAlert, Sparkles, Trash2, UserRound, Users,
} from 'lucide-react'
import { useLab } from '@/hooks/useLab'
import { api, ClientError } from '@/lib/api'
import type { Product, Report } from '@/lib/types'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Separator, Skeleton } from '@/components/ui'
import { ConfirmButton, Disclaimer, EmptyState, ErrorState, EvidenceTag, InfoNote, ProductImage, ReliabilityRing, SourceList } from '@/components/common'
import { IN_CLAUDE } from '@/lib/runtime'
import { compressForVision } from '@/lib/image'
import { Camera, ClipboardPaste, ScanText } from 'lucide-react'
import { parseInciBlocks } from '@/engine/inciText'
import { Textarea, Input } from '@/components/ui'
import { CLASS_INFO, detectActives } from '@/engine/ingredients'
import { productReliability } from '@/engine/reliability'
import { detectBase } from '@/engine/makeup'
import { uid } from '@/lib/storage'
import { cn, formatDate } from '@/lib/utils'

type Stage = 'idle' | 'research' | 'analyze' | 'done' | 'error'

export default function ProductDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const { products, loading, saveProduct, removeProduct, labIds, toggleLab, saveReport, health } = useLab()
  const product = products.find((p) => p.id === id)
  const [stage, setStage] = useState<Stage>('idle')
  const [error, setError] = useState<{ step: 'research' | 'analyze'; err: ClientError } | null>(null)
  const [savedReport, setSavedReport] = useState<string | null>(null)
  const started = useRef(false)
  const [exp, setExp] = useState<{ loading: boolean; error: ClientError | null }>({ loading: false, error: null })
  const expTried = useRef<string | null>(null)
  const loadExperiences = useCallback(
    async (p: Product, fresh = false) => {
      if (!api.experiences) return
      setExp({ loading: true, error: null })
      try {
        const experiences = await api.experiences(p, fresh)
        await saveProduct({ ...p, experiences })
        setExp({ loading: false, error: null })
      } catch (e) {
        setExp({ loading: false, error: e as ClientError })
      }
    },
    [saveProduct],
  )
  // بعد اكتمال التحليل نجلب تجارب المستخدمين تلقائياً (مرة واحدة لكل منتج)
  useEffect(() => {
    if (!product || product.isDemo || !api.experiences || product.experiences) return
    if (stage === 'research' || stage === 'analyze' || !product.research) return
    if (expTried.current === product.id) return
    expTried.current = product.id
    loadExperiences(product)
  }, [product, stage, loadExperiences])

  const run = useCallback(
    async (p: Product, from: 'research' | 'analyze' = 'research', fresh = false) => {
      setError(null)
      let cur = fresh ? { ...p, experiences: undefined } : p
      try {
        if (from === 'research') {
          setStage('research')
          const research = await api.research(p, fresh)
          cur = { ...cur, research, imageUrl: cur.imageUrl || research.imageUrl || null, imageSource: cur.imageSource || (research.imageSourceUrl ? new URL(research.imageSourceUrl).hostname : null) }
          await saveProduct(cur)
        }
      } catch (e) {
        setError({ step: 'research', err: e as ClientError })
        setStage('error')
        return
      }
      if (!cur.research?.inci?.length) {
        setStage('done')
        return
      }
      try {
        setStage('analyze')
        const analysis = await api.analyze(cur)
        cur = { ...cur, analysis }
        await saveProduct(cur)
        setStage('done')
      } catch (e) {
        setError({ step: 'analyze', err: e as ClientError })
        setStage('error')
      }
    },
    [saveProduct],
  )

  useEffect(() => {
    if (!product || started.current) return
    if (params.get('run') === '1' && !product.isDemo) {
      started.current = true
      params.delete('run')
      setParams(params, { replace: true })
      run(product, product.research?.inci?.length ? 'analyze' : 'research')
    }
  }, [product, params, setParams, run])

  if (loading && !product)
    return (
      <div className="container max-w-4xl pt-8">
        <Skeleton className="h-72" />
      </div>
    )
  if (!product)
    return (
      <div className="container max-w-xl pt-10">
        <EmptyState title="المنتج غير موجود" text="ربما حُذف أو أنه في مساحة بيانات أخرى." action={<Button asChild><Link to="/library">المكتبة</Link></Button>} />
      </div>
    )

  const r = product.research
  const a = product.analysis
  const rel = productReliability(product)
  const actives = detectActives(r?.inci)
  const inLab = labIds.includes(product.id)
  const running = stage === 'research' || stage === 'analyze'
  const base = product.category === 'makeup' ? detectBase(r?.inci) : null

  const makeReport = async () => {
    const rep: Report = {
      id: uid('r'),
      kind: 'product',
      title: `${product.brand} ${product.name}`,
      productIds: [product.id],
      createdAt: new Date().toISOString(),
      reliability: rel.score,
      executiveSummary: a?.summary || (r?.inci ? `تم العثور على قائمة مكونات من ${r.sources.length} مصدر. المواد الفعالة المكتشفة: ${[...new Set(actives.map((x) => CLASS_INFO[x.cls].label))].join('، ') || 'لا يوجد'}.` : 'لم تتوفر قائمة مكونات كاملة.'),
      isDemo: product.isDemo,
    }
    await saveReport(rep)
    setSavedReport(rep.id)
  }

  return (
    <div className="container max-w-5xl pt-5 sm:pt-8">
      <button onClick={() => nav(-1)} className="mb-4 flex items-center gap-1 text-sm text-ink-muted hover:text-burgundy">
        <ChevronLeft className="h-4 w-4 rotate-180" /> رجوع
      </button>

      {/* رأس المنتج */}
      <div className="grid gap-6 md:grid-cols-[320px_1fr]">
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
          <ProductImage product={product} className="mx-auto aspect-[4/3] w-full max-w-md md:aspect-square" rounded="rounded-[2rem]" />
          {(product.imageSource || product.photos.length > 0) && (
            <p className="mt-2 text-center text-[11px] text-ink-muted">
              {product.photos.length ? 'صورتك للعبوة' : <>الصورة من <span className="latin">{product.imageSource}</span></>}
            </p>
          )}
        </motion.div>
        <div>
          <p className="latin text-start text-xs font-medium uppercase tracking-[0.2em] text-champagne">{product.brand}</p>
          <h1 className="latin mt-1 text-start text-[26px] font-semibold leading-tight sm:text-[32px]">{product.name}</h1>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.productType && <Badge tone="rose">{product.productType}</Badge>}
            <Badge>{product.category === 'makeup' ? 'مكياج' : 'عناية بالبشرة'}</Badge>
            {product.declaredConcentration && <Badge tone="champagne">التركيز المعلن <span className="latin">{product.declaredConcentration}</span></Badge>}
            {product.size && <Badge tone="outline">{product.size}</Badge>}
            {product.isDemo && <Badge tone="champagne">منتج تجريبي خيالي</Badge>}
          </div>

          {a?.summary && (
            <div className="mt-5">
              <p className="eyebrow mb-1.5">الملخص التنفيذي</p>
              <p className="text-[15.5px] leading-8 text-ink">{a.summary}</p>
            </div>
          )}

          <div className="mt-5 flex items-center gap-4 rounded-2xl bg-white p-4 shadow-soft">
            <ReliabilityRing score={rel.score} />
            <div className="flex-1">
              <p className="text-sm font-semibold text-burgundy">{rel.label}</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-muted">درجة موثوقية البيانات مبنية على المصادر التي وُجدت فعلاً.</p>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {rel.items.map((i) => (
                  <span key={i.label} className={cn('flex items-center gap-1 text-[11px]', i.ok ? 'text-ok' : 'text-ink-muted')}>
                    {i.ok ? <Check className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5" />} {i.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => toggleLab(product.id)} variant={inLab ? 'soft' : 'primary'}>
              {inLab ? <Check /> : <FlaskConical />} {inLab ? 'في المختبر' : 'أضيفي إلى المختبر'}
            </Button>
            {inLab && labIds.length >= 2 && (
              <Button asChild variant="secondary">
                <Link to={product.category === 'makeup' ? '/lab?mode=makeup' : '/lab'}>اختبار التوافق ({labIds.length})</Link>
              </Button>
            )}
            {(a || r) && !savedReport && (
              <Button variant="secondary" onClick={makeReport}>
                <BookmarkPlus /> حفظ التقرير
              </Button>
            )}
            {savedReport && (
              <Button asChild variant="soft">
                <Link to={`/report/${savedReport}`}><Check /> تم الحفظ — عرض</Link>
              </Button>
            )}
            {!product.isDemo && !running && (
              <Button variant="ghost" onClick={() => run(product, 'research', true)} disabled={!health.tavily && health.checked}>
                <RefreshCw /> {r ? 'تحديث البيانات' : 'بدء التحليل'}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* مراحل المعالجة */}
      {(running || stage === 'error') && <Pipeline stage={stage} errStep={error?.step} />}
      {error && (
        <div className="mt-4">
          <ErrorState message={error.err.message} code={error.err.code} onRetry={() => run(product, error.step)} />
        </div>
      )}

      {!r && !running && !error && (
        <div className="mt-8">
          <EmptyState icon={<Sparkles />} title="لم يُحلل بعد" text="ابدئي البحث عن المكونات وتحليل المنتج." action={<Button onClick={() => run(product)}>بدء التحليل</Button>} />
          {!product.isDemo && (
            <div className="mt-4 space-y-4">
              <PharmacyCard
                product={product}
                onDone={async (research) => {
                  const next = { ...product, research }
                  await saveProduct(next)
                  run(next, 'analyze')
                }}
              />
              <ReadInciCard
                product={product}
                onDone={async (research) => {
                  const next = { ...product, research }
                  await saveProduct(next)
                  run(next, 'analyze')
                }}
              />
            </div>
          )}
        </div>
      )}

      {r && (
        <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {r.origin !== 'package' && r.origin !== 'pharmacy' && !product.isDemo && (
              <PharmacyCard
                product={product}
                onDone={async (research) => {
                  const next = { ...product, research, analysis: undefined }
                  await saveProduct(next)
                  run(next, 'analyze')
                }}
              />
            )}
            {r.origin !== 'package' && r.origin !== 'pharmacy' && !product.isDemo && (
              <ReadInciCard
                product={product}
                onDone={async (research) => {
                  const next = { ...product, research, analysis: undefined }
                  await saveProduct(next)
                  run(next, 'analyze')
                }}
              />
            )}
            {/* ما الذي يجب أن تعرفيه */}
            {a?.mustKnow?.length ? (
              <Card className="border-rose-muted/30 bg-gradient-to-bl from-rose-50 to-white">
                <CardHeader><CardTitle>ما الذي يجب أن تعرفيه؟</CardTitle></CardHeader>
                <CardContent>
                  <ul className="space-y-2.5">
                    {a.mustKnow.map((m, i) => (
                      <li key={i} className="flex items-start gap-3 text-[14.5px] leading-7">
                        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-burgundy" />
                        {m}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}

            {a?.warnings?.length ? (
              <div className="rounded-3xl border border-warn/25 bg-warn-bg p-5">
                <p className="flex items-center gap-2 font-semibold text-warn"><ShieldAlert className="h-5 w-5" /> تنبيهات تستدعي الحذر</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-7 text-[#7a5524]">
                  {a.warnings.map((w, i) => <li key={i}>• {w}</li>)}
                </ul>
              </div>
            ) : null}

            {/* المكونات الفعالة */}
            <Card>
              <CardHeader>
                <CardTitle>المكونات الفعالة ووظيفتها</CardTitle>
                <p className="text-xs text-ink-muted">«منشور» = وارد في مصادر الشركة · «استنتاج» = تحليل بناءً على المكونات</p>
              </CardHeader>
              <CardContent>
                {a?.keyActives?.length ? (
                  <div className="divide-y divide-[#F2E7E3]">
                    {a.keyActives.map((k) => (
                      <div key={k.name} className="flex items-start gap-3 py-3 first:pt-0">
                        <div className="min-w-0 flex-1">
                          <p className="latin text-start font-medium text-burgundy">{k.name}</p>
                          <p className="mt-0.5 text-[14px] leading-7 text-ink-soft">{k.role}</p>
                        </div>
                        <EvidenceTag e={k.evidence} />
                      </div>
                    ))}
                  </div>
                ) : actives.length ? (
                  <div className="divide-y divide-[#F2E7E3]">
                    {dedupe(actives).map((d) => (
                      <div key={d.ingredient} className="py-3 first:pt-0">
                        <p className="font-medium text-burgundy"><span className="latin">{d.ingredient}</span> — {CLASS_INFO[d.cls].label}</p>
                        <p className="mt-0.5 text-[14px] leading-7 text-ink-soft">{CLASS_INFO[d.cls].role}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-ink-muted">{r.inci ? 'لم تُكتشف مواد فعالة معروفة في قاعدة المعرفة.' : 'لا تتوفر قائمة مكونات.'}</p>
                )}
                {r.concentrations.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {r.concentrations.map((c, i) => (
                      <a key={i} href={c.sourceUrl || undefined} target="_blank" rel="noreferrer"><Badge tone="champagne">{c.ingredient} <span className="latin">{c.value}</span></Badge></a>
                    ))}
                  </div>
                )}
                {!r.concentrations.length && !product.declaredConcentration && r.inci && (
                  <p className="mt-4 text-xs text-ink-muted">تركيزات المواد الفعالة غير معلنة في المصادر التي وجدناها.</p>
                )}
              </CardContent>
            </Card>

            {a && (
              <div className="grid gap-5 md:grid-cols-2">
                <ListCard title="الفوائد المحتملة" items={a.benefits} tone="ok" />
                <ListCard title="العيوب والآثار الجانبية المحتملة" items={a.drawbacks} tone="warn" />
                <SkinCard title="قد يناسب" icon={<UserRound className="h-4 w-4" />} items={a.suitedSkin} />
                <SkinCard title="يحتاج إلى احتياط" icon={<AlertTriangle className="h-4 w-4" />} items={a.cautionSkin} caution />
              </div>
            )}

            {api.experiences && !product.isDemo && (
              <ExperiencesCard
                data={product.experiences}
                loading={exp.loading}
                error={exp.error}
                onRetry={() => loadExperiences(product, !!product.experiences)}
              />
            )}

            {base && (
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><Layers className="h-5 w-5 text-rose-muted" /> قاعدة التركيبة (تقديرية)</CardTitle></CardHeader>
                <CardContent>
                  <Badge tone="rose" className="text-sm">{base.label}</Badge>
                  <ul className="mt-3 space-y-1 text-sm text-ink-soft">{base.evidence.map((e, i) => <li key={i}>• {e}</li>)}</ul>
                  {base.filmFormers.length > 0 && <p className="mt-2 text-xs text-ink-muted">مكونات مكوّنة للغشاء: <span className="latin">{base.filmFormers.join(', ')}</span></p>}
                </CardContent>
              </Card>
            )}

            {/* طريقة الاستخدام */}
            <Card>
              <CardHeader><CardTitle>طريقة الاستخدام المعلنة</CardTitle></CardHeader>
              <CardContent>
                {r.directions ? (
                  <>
                    <p className="text-[14.5px] leading-7">{r.directions.text}</p>
                    {r.directions.sourceUrl ? (
                      <a href={r.directions.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-burgundy">المصدر <ExternalLink className="h-3 w-3" /></a>
                    ) : (
                      <p className="mt-2 text-xs text-ink-muted">{r.origin === 'package' ? 'من صورة العبوة' : r.origin === 'pharmacy' ? 'من بيانات المنتج' : 'من معرفة Claude العامة — تأكدي من العبوة'}</p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">لم نعثر على طريقة استخدام منشورة. اتبعي التعليمات المطبوعة على العبوة.</p>
                )}
              </CardContent>
            </Card>

            {/* جدول المكونات */}
            <IngredientsTable product={product} />
          </div>

          <aside className="space-y-5">
            {r.notes.length > 0 && (
              <Card className="p-5">
                <p className="mb-2 text-sm font-semibold">ملاحظات حول البيانات</p>
                <ul className="space-y-2 text-[13px] leading-6 text-ink-soft">{r.notes.map((n, i) => <li key={i}>• {n}</li>)}</ul>
              </Card>
            )}
            <Card className="p-5">
              <p className="mb-3 text-sm font-semibold">المصادر المستخدمة</p>
              <SourceList sources={r.sources} />
              {r.fromCache && <p className="mt-3 text-[11px] text-ok">نتيجة محفوظة من بحث سابق — ظهرت فوراً. «تحديث البيانات» يعيد البحث.</p>}
              <p className="mt-3 text-[11px] text-ink-muted">آخر تحديث: {formatDate(r.fetchedAt)}{a?.model && <> · التحليل بواسطة <span className="latin">{a.model}</span></>}</p>
            </Card>
            {r.claims.length > 0 && (
              <Card className="p-5">
                <p className="mb-2 text-sm font-semibold">ادعاءات الشركة المنشورة</p>
                <ul className="space-y-2 text-[13px] leading-6 text-ink-soft">{r.claims.map((c, i) => <li key={i}>• {c.text}</li>)}</ul>
              </Card>
            )}
            <Disclaimer />
            {!product.isDemo && (
              <ConfirmButton
                onConfirm={async () => {
                  await removeProduct(product.id)
                  nav('/library')
                }}
                label="حذف المنتج"
                icon={<Trash2 className="h-4 w-4" />}
                className="w-full py-2"
              />
            )}
          </aside>
        </div>
      )}
    </div>
  )
}

function dedupe<T extends { ingredient: string }>(xs: T[]) {
  const seen = new Set<string>()
  return xs.filter((x) => (seen.has(x.ingredient) ? false : (seen.add(x.ingredient), true)))
}

function Pipeline({ stage, errStep }: { stage: Stage; errStep?: 'research' | 'analyze' }) {
  const steps = [
    IN_CLAUDE
      ? { key: 'research', label: 'جمع قائمة المكونات المعروفة للمنتج', sub: 'Claude · مع تمييز ما يحتاج تحققاً من العبوة' }
      : { key: 'research', label: 'البحث في المصادر الرسمية وقواعد المكونات', sub: 'Tavily · استخراج INCI · التحقق من كل مكوّن' },
    { key: 'analyze', label: 'تحليل المكونات والفوائد والاحتياطات', sub: IN_CLAUDE ? 'Claude · مبني على قائمة المكونات فقط' : 'Gemini · مبني على البيانات الموثقة فقط' },
  ] as const
  const idx = stage === 'research' ? 0 : stage === 'analyze' ? 1 : stage === 'done' ? 2 : errStep === 'analyze' ? 1 : 0
  return (
    <Card className="mt-6 p-5">
      <div className="space-y-4">
        {steps.map((s, i) => {
          const state = i < idx ? 'done' : i === idx ? (stage === 'error' ? 'error' : 'active') : 'todo'
          return (
            <div key={s.key} className="flex items-start gap-3">
              <span className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full', state === 'done' ? 'bg-ok-bg text-ok' : state === 'active' ? 'bg-rose-50 text-burgundy' : state === 'error' ? 'bg-sep-bg text-sep' : 'bg-ivory-200 text-ink-muted')}>
                {state === 'done' ? <CheckCircle2 className="h-4 w-4" /> : state === 'active' ? <Loader2 className="h-4 w-4 animate-spin" /> : state === 'error' ? <AlertTriangle className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
              </span>
              <div>
                <p className={cn('text-sm font-medium', state === 'todo' ? 'text-ink-muted' : 'text-ink')}>{s.label}</p>
                <p className="latin text-start text-[11px] text-ink-muted">{s.sub}</p>
              </div>
            </div>
          )
        })}
      </div>
      {stage !== 'error' && <p className="mt-4 text-xs text-ink-muted">قد يستغرق ذلك حتى دقيقة لأننا نقرأ المصادر فعلياً.</p>}
    </Card>
  )
}

function ListCard({ title, items, tone }: { title: string; items: { text: string; evidence: 'published' | 'inference' }[]; tone: 'ok' | 'warn' }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {items.length ? (
          <ul className="space-y-3">
            {items.map((b, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[14px] leading-7">
                <span className={cn('mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full', tone === 'ok' ? 'bg-ok' : 'bg-warn')} />
                <span className="flex-1">{b.text}</span>
                <EvidenceTag e={b.evidence} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">لا يوجد.</p>
        )}
      </CardContent>
    </Card>
  )
}

function SkinCard({ title, items, icon, caution }: { title: string; items: string[]; icon: React.ReactNode; caution?: boolean }) {
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">{icon}{title}</CardTitle></CardHeader>
      <CardContent>
        {items.length ? (
          <div className="flex flex-wrap gap-2">
            {items.map((s, i) => (
              <span key={i} className={cn('rounded-2xl px-3 py-1.5 text-[13px] leading-6', caution ? 'bg-warn-bg text-[#7a5524]' : 'bg-ok-bg text-[#3c5f4c]')}>{s}</span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">لا توجد معلومات كافية.</p>
        )}
      </CardContent>
    </Card>
  )
}

function IngredientsTable({ product }: { product: Product }) {
  const r = product.research!
  const [showAll, setShowAll] = useState(false)
  if (!r.inci?.length)
    return (
      <Card className="p-5">
        <p className="font-semibold">جدول المكونات</p>
        <div className="mt-3">
          <InfoNote>لم نعثر على قائمة المكونات الكاملة لهذا المنتج في المصادر المتاحة. لن نقدم تحليلاً للتوافق قبل توفرها — يمكنك تصوير ظهر العبوة لقراءة المكونات.</InfoNote>
        </div>
      </Card>
    )
  const actives = detectActives(r.inci)
  const list = showAll ? r.inci : r.inci.slice(0, 14)
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>جدول المكونات (INCI)</CardTitle>
          {r.origin === 'pharmacy' ? (
            <Badge tone="ok"><Check /> من صيدلية معتمدة</Badge>
          ) : r.origin === 'package' ? (
            <Badge tone="ok"><Check /> من صورة العبوة</Badge>
          ) : r.origin === 'knowledge' ? (
            <Badge tone="warn">من معرفة Claude · غير متحقق مباشرة</Badge>
          ) : (
            r.inciVerified && <Badge tone="ok"><Check /> مُتحقق منه</Badge>
          )}
        </div>
        <p className="text-xs text-ink-muted">بالترتيب المعلن (من الأعلى نسبة إلى الأقل عادة). {r.verification.removed.length ? `استُبعد ${r.verification.removed.length} عنصر لم يظهر في نص المصدر.` : ''}</p>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-2xl border hairline">
          <table className="w-full text-sm">
            <thead className="bg-ivory-100 text-xs text-ink-muted">
              <tr>
                <th className="w-10 px-3 py-2 text-start font-medium">#</th>
                <th className="px-3 py-2 text-start font-medium">المكوّن</th>
                <th className="px-3 py-2 text-start font-medium">الفئة</th>
              </tr>
            </thead>
            <tbody>
              {list.map((ing, i) => {
                const d = actives.filter((x) => x.index === i)
                return (
                  <tr key={i} className={cn('border-t hairline', d.length && 'bg-rose-50/40')}>
                    <td className="px-3 py-2 text-xs text-ink-muted">{i + 1}</td>
                    <td className="latin px-3 py-2 text-start">{ing}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {d.map((x) => <Badge key={x.cls} tone={CLASS_INFO[x.cls].potent ? 'rose' : 'neutral'} className="text-[10.5px]">{CLASS_INFO[x.cls].label}{x.likelyLow ? ' ·منخفض غالباً' : ''}</Badge>)}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {r.inci.length > 14 && (
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => setShowAll((s) => !s)}>
            {showAll ? 'عرض أقل' : `عرض كل المكونات (${r.inci.length})`}
          </Button>
        )}
        {r.inciSourceUrl?.startsWith('https://') && (
          <a href={r.inciSourceUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 text-xs text-burgundy">
            مصدر القائمة <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {r.versions.length > 0 && (
          <div className="mt-5">
            <Separator className="mb-4" />
            <p className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-champagne" /> إصدارات أو قوائم مختلفة</p>
            <p className="mt-1 text-xs text-ink-muted">لم ندمج هذه القوائم مع القائمة الأساسية — قد تخص تركيبة أو سوقاً مختلفاً.</p>
            {r.versions.map((v, i) => (
              <details key={i} className="mt-3 rounded-2xl bg-ivory-100 p-3">
                <summary className="cursor-pointer text-sm">{v.label} {v.note && <span className="text-xs text-ink-muted">— {v.note}</span>}</summary>
                <p className="latin mt-2 text-start text-xs leading-6 text-ink-soft">{v.inci.join(', ')}</p>
                <a href={v.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-burgundy">المصدر <ExternalLink className="h-3 w-3" /></a>
              </details>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** قراءة قائمة المكونات من صورة ظهر العبوة — أدق مصدر لأنها من المنتج الذي بين يديك */
function ReadInciCard({ product, onDone }: { product: Product; onDone: (r: NonNullable<Product['research']>) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ClientError | null>(null)
  const r = product.research
  const handle = async (files: FileList | null) => {
    if (!files?.length) return
    setErr(null)
    setBusy(true)
    try {
      const imgs: string[] = []
      for (const f of Array.from(files).slice(0, 3)) imgs.push(await compressForVision(f))
      const research = await api.readInci(imgs, product)
      onDone({ ...research, imageUrl: r?.imageUrl, imageSourceUrl: r?.imageSourceUrl })
    } catch (e) {
      setErr(e instanceof ClientError ? e : new ClientError('X', 'تعذّرت قراءة الصورة.'))
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <Card className="border-champagne/40 bg-gradient-to-bl from-champagne-50 to-white p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-champagne shadow-soft"><ScanText className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="font-semibold text-ink">{r?.origin === 'knowledge' ? 'تأكدي من المكونات من العبوة نفسها' : 'صوّري قائمة المكونات'}</p>
          <p className="mt-1 text-[13px] leading-6 text-ink-soft">
            {r?.origin === 'knowledge'
              ? 'القائمة الحالية من معرفة Claude العامة وقد تختلف عن إصدار عبوتك. صوّري الجزء المكتوب فيه Ingredients على ظهر العبوة لنحلل المكونات الفعلية.'
              : 'صوّري الجزء المكتوب فيه Ingredients على ظهر العبوة، ونقرأ القائمة كما هي ونحلل المنتج بدقة.'}
          </p>
          {r?.verifyLinks?.length ? (
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              {r.verifyLinks.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-burgundy">{l.label} <ExternalLink className="h-3 w-3" /></a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <Button className="mt-4 w-full" variant="champagne" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <Camera />} {busy ? 'نقرأ قائمة المكونات…' : 'تصوير أو اختيار صورة المكونات'}
      </Button>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => handle(e.target.files)} />
      {err && <div className="mt-3"><ErrorState message={err.message} code={err.code} /></div>}
    </Card>
  )
}

const PHARMACIES = [
  { key: 'nahdi', name: 'النهدي', domain: 'nahdionline.com' },
  { key: 'dawaa', name: 'الدواء', domain: 'al-dawaa.com' },
  { key: 'habib', name: 'صيدلية الحبيب', domain: '' },
] as const

/** قائمة المكونات من صيدلية معتمدة (النهدي، الدواء، الحبيب): تفتحين صفحة المنتج وتلصقين القائمة */
function PharmacyCard({ product, onDone }: { product: Product; onDone: (r: NonNullable<Product['research']>) => void }) {
  const [open, setOpen] = useState(false)
  const [ph, setPh] = useState<(typeof PHARMACIES)[number]['key']>('nahdi')
  const [link, setLink] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const q = encodeURIComponent(`${product.brand} ${product.name}`.trim())
  const searchUrl = (d: (typeof PHARMACIES)[number]) =>
    d.domain ? `https://www.google.com/search?q=site:${d.domain}+${q}` : `https://www.google.com/search?q=${encodeURIComponent('صيدلية الحبيب')}+${q}`

  const save = () => {
    setErr(null)
    const raw = text.trim()
    const blocks = parseInciBlocks(/ingredients?|inci|المكونات|مكونات/i.test(raw) ? raw : `Ingredients: ${raw}`)
    const inci = blocks[0]
    if (!inci || inci.length < 5) {
      setErr('لم نتعرف على قائمة مكونات في النص. انسخي القائمة كاملة كما تظهر في صفحة الصيدلية (يفضل القائمة الإنجليزية INCI).')
      return
    }
    const meta = PHARMACIES.find((x) => x.key === ph)!
    const url = /^https:\/\//.test(link.trim()) ? link.trim() : ''
    const now = new Date().toISOString()
    const arabicOnly = inci.every((x) => !/[a-z]/i.test(x))
    onDone({
      inci,
      inciSourceUrl: url || null,
      inciVerified: true,
      versions: [],
      concentrations: [],
      directions: product.research?.directions ?? null,
      ph: null,
      size: null,
      claims: [],
      sources: [{ url, title: `${meta.name} — قائمة المكونات`, domain: url ? new URL(url).hostname.replace(/^www\./, '') : meta.name, kind: 'pharmacy', accessedAt: now }],
      notes: [
        `قائمة المكونات منقولة من ${meta.name}.`,
        ...(arabicOnly ? ['القائمة باللغة العربية؛ اكتشاف المواد الفعالة يعمل بأسماء INCI الإنجليزية، فقد لا تظهر بعض التنبيهات.'] : []),
      ],
      verification: { checked: inci.length, removed: [] },
      fetchedAt: now,
      origin: 'pharmacy',
      imageUrl: product.research?.imageUrl,
      imageSourceUrl: product.research?.imageSourceUrl,
    })
  }

  return (
    <Card className="border-rose-muted/30 p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-50 text-burgundy"><ClipboardPaste className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="font-semibold text-ink">قائمة المكونات من صيدلية معتمدة</p>
          <p className="mt-1 text-[13px] leading-6 text-ink-soft">افتحي صفحة المنتج في النهدي أو الدواء أو صيدلية الحبيب، انسخي قائمة المكونات والصقيها هنا.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {PHARMACIES.map((d) => (
          <a key={d.key} href={searchUrl(d)} target="_blank" rel="noreferrer" onClick={() => { setPh(d.key); setOpen(true) }}
            className="flex h-11 items-center justify-center gap-1 rounded-2xl border hairline bg-white text-[13px] font-medium text-burgundy hover:border-rose-muted">
            {d.name} <ExternalLink className="h-3 w-3" />
          </a>
        ))}
      </div>
      {!open ? (
        <Button variant="soft" className="mt-3 w-full" onClick={() => setOpen(true)}><ClipboardPaste /> لصق قائمة المكونات</Button>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex gap-1.5">
            {PHARMACIES.map((d) => (
              <button key={d.key} onClick={() => setPh(d.key)} className={cn('h-9 flex-1 rounded-full text-xs transition', ph === d.key ? 'bg-burgundy text-white' : 'border hairline bg-white text-ink-soft')}>{d.name}</button>
            ))}
          </div>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" placeholder="Aqua, Glycerin, Niacinamide, ..." className="latin text-start" />
          <Input value={link} onChange={(e) => setLink(e.target.value)} dir="ltr" placeholder="رابط صفحة المنتج (اختياري)" />
          {err && <p className="text-[13px] leading-6 text-sep">{err}</p>}
          <Button className="w-full" disabled={text.trim().length < 20} onClick={save}><Check /> اعتماد القائمة وتحليل المنتج</Button>
        </div>
      )}
    </Card>
  )
}

const TONE = {
  positive: { label: 'إيجابي', cls: 'bg-ok-bg text-ok', dot: 'bg-ok' },
  negative: { label: 'سلبي', cls: 'bg-sep-bg text-sep', dot: 'bg-sep' },
  mixed: { label: 'متباين', cls: 'bg-warn-bg text-warn', dot: 'bg-warn' },
} as const

/** تجارب المستخدمين — آراء شخصية منشورة، كل نقطة مربوطة بمصادرها */
function ExperiencesCard({ data, loading, error, onRetry }: { data?: Product['experiences']; loading: boolean; error: ClientError | null; onRetry: () => void }) {
  const counts = data ? (['positive', 'mixed', 'negative'] as const).map((t) => [t, data.themes.filter((x) => x.tone === t).length] as const) : []
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-rose-muted" /> تجارب المستخدمين</CardTitle>
          {data?.basedOn ? <Badge tone="outline">من {data.basedOn} مصادر</Badge> : null}
        </div>
        <p className="text-xs leading-5 text-ink-muted">ملخص لما يتكرر في Reddit والمراجعات المنشورة. آراء شخصية وليست دليلاً علمياً، وقد تختلف تجربتك.</p>
      </CardHeader>
      <CardContent>
        {loading && !data ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-ink-soft"><Loader2 className="h-4 w-4 animate-spin text-rose-muted" /> نقرأ التجارب المنشورة…</div>
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : error && !data ? (
          <ErrorState message={error.message} code={error.code} onRetry={onRetry} />
        ) : !data ? null : data.themes.length === 0 ? (
          <p className="text-sm text-ink-muted">{data.caveats[0] ?? 'لم نجد تجارب منشورة كافية عن هذا المنتج.'}</p>
        ) : (
          <>
            {data.summary && <p className="text-[15px] leading-8 text-ink">{data.summary}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {counts.filter(([, n]) => n).map(([t, n]) => (
                <span key={t} className={cn('rounded-full px-3 py-1 text-xs font-medium', TONE[t].cls)}>{TONE[t].label} · {n}</span>
              ))}
            </div>
            <ul className="mt-4 space-y-3">
              {data.themes.map((t, i) => (
                <li key={i} className="rounded-2xl bg-ivory-50 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className={cn('mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full', TONE[t.tone].dot)} />
                    <p className="flex-1 text-[14px] leading-7 text-ink">{t.text}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 ps-4">
                    {t.skinTypes.map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}
                    <span className="text-[11px] text-ink-muted">ذُكر في {t.sourceIds.length} {t.sourceIds.length === 1 ? 'مصدر' : 'مصادر'}:</span>
                    {t.sourceIds.map((id) => {
                      const src = data.sources.find((s) => s.id === id)
                      return src ? (
                        <a key={id} href={src.url} target="_blank" rel="noreferrer" className="latin rounded-full border hairline bg-white px-2 py-0.5 text-[10.5px] text-burgundy">{src.domain.replace(/^(www|old)\./, '')}</a>
                      ) : null
                    })}
                  </div>
                </li>
              ))}
            </ul>
            {data.caveats.length > 0 && <ul className="mt-4 space-y-1 text-[12px] leading-5 text-ink-muted">{data.caveats.map((c, i) => <li key={i}>• {c}</li>)}</ul>}
            <div className="mt-3 flex items-center justify-between text-[11px] text-ink-muted">
              <span>{data.fromCache ? 'نتيجة محفوظة' : 'محدّثة'} · {formatDate(data.fetchedAt)}</span>
              <button onClick={onRetry} disabled={loading} className="flex items-center gap-1 text-burgundy">{loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} تحديث</button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
