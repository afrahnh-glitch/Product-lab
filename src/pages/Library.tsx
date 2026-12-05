import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Beaker, Database, FileText, Search, Trash2, UserRound } from 'lucide-react'
import { useLab } from '@/hooks/useLab'
import { Badge, Button, Card, Input, Tabs, TabsContent, TabsList, TabsTrigger, Skeleton } from '@/components/ui'
import { ConfirmButton, EmptyState, InfoNote } from '@/components/common'
import { IN_CLAUDE } from '@/lib/runtime'
import { ProductCard } from '@/components/ProductCard'
import { cn, formatDate } from '@/lib/utils'

const KIND = { product: 'تحليل منتج', compat: 'مختبر التوافق', makeup: 'مختبر المكياج', routine: 'روتين' }

export default function Library() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'products'
  const { products, reports, loading, space, setSpace, removeReport, health } = useLab()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<'all' | 'skincare' | 'makeup'>('all')
  const list = products.filter((p) => (cat === 'all' || p.category === cat) && `${p.brand} ${p.name} ${p.productType}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="container max-w-5xl pt-6 sm:pt-10">
      <p className="eyebrow latin text-start">My Library</p>
      <h1 className="mt-1 text-[26px] font-semibold sm:text-3xl">مكتبتي</h1>

      {/* مساحة البيانات */}
      <div className="mt-5 grid grid-cols-2 gap-2 rounded-3xl bg-ivory-200/70 p-1.5 sm:w-[420px]">
        {([
          ['user', 'بياناتي', UserRound],
          ['demo', 'بيانات تجريبية', Database],
        ] as const).map(([k, label, Icon]) => (
          <button key={k} onClick={() => setSpace(k)} className={cn('flex h-11 items-center justify-center gap-2 rounded-[1.1rem] text-sm font-medium transition', space === k ? 'bg-white text-burgundy shadow-soft' : 'text-ink-soft')}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {space === 'demo' && (
        <div className="mt-3">
          <InfoNote>أنتِ في مساحة البيانات التجريبية: منتجات خيالية بعلامة «Demo Lab» لتجربة المختبر والروتين. هذه المساحة منفصلة تماماً عن بياناتك الحقيقية.</InfoNote>
        </div>
      )}

      <Tabs value={tab} onValueChange={(t) => { params.set('tab', t); setParams(params, { replace: true }) }} className="mt-6">
        <TabsList>
          <TabsTrigger value="products"><Beaker />المنتجات ({products.length})</TabsTrigger>
          <TabsTrigger value="reports"><FileText />التقارير ({reports.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="mt-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحثي في مكتبتك" className="pr-11" />
            </div>
            <div className="flex gap-1.5">
              {(['all', 'skincare', 'makeup'] as const).map((c) => (
                <button key={c} onClick={() => setCat(c)} className={cn('h-12 rounded-2xl px-4 text-sm', cat === c ? 'bg-burgundy text-white' : 'border hairline bg-white text-ink-soft')}>
                  {c === 'all' ? 'الكل' : c === 'skincare' ? 'عناية' : 'مكياج'}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-5">
            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>
            ) : list.length === 0 ? (
              <EmptyState
                title={products.length ? 'لا توجد نتائج' : 'مكتبتك فارغة'}
                text={products.length ? 'جرّبي كلمة بحث أخرى.' : 'أضيفي منتجك الأول، أو جرّبي البيانات التجريبية.'}
                action={!products.length && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button asChild><Link to="/add">إضافة منتج</Link></Button>
                    {space === 'user' && <Button variant="secondary" onClick={() => setSpace('demo')}>تجربة البيانات التجريبية</Button>}
                  </div>
                )}
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="reports" className="mt-5">
          {reports.length === 0 ? (
            <EmptyState icon={<FileText />} title="لا توجد تقارير محفوظة" text="احفظي تحليل منتج أو نتيجة مختبر التوافق للرجوع إليها لاحقاً." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {reports.map((r) => (
                <Card key={r.id} className="relative p-5 transition hover:shadow-lift">
                  <Link to={`/report/${r.id}`} className="block">
                    <div className="flex items-center gap-2">
                      <Badge tone="rose">{KIND[r.kind]}</Badge>
                      <Badge tone="outline">موثوقية {r.reliability}</Badge>
                    </div>
                    <p className="latin mt-3 line-clamp-2 text-start font-medium leading-6">{r.title}</p>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-6 text-ink-soft">{r.executiveSummary}</p>
                    <p className="mt-3 text-xs text-ink-muted">{formatDate(r.createdAt)}</p>
                  </Link>
                  <ConfirmButton onConfirm={() => removeReport(r.id)} label="" confirmLabel="تأكيد الحذف" icon={<Trash2 className="h-4 w-4" />} className="absolute left-4 top-4" />
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Card className="mt-10 p-5">
        <p className="text-sm font-semibold">حالة الخدمات</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {IN_CLAUDE ? (
            <>
              <Badge tone={health.gemini ? 'ok' : 'warn'}>Claude {health.gemini ? 'متصل' : 'غير متاح'}</Badge>
              <Badge tone="ok">محرك التوافق يعمل محلياً</Badge>
            </>
          ) : (
            <>
              <Badge tone={health.backend ? 'ok' : 'unk'}>الخادم {health.backend ? 'متصل' : 'غير متاح'}</Badge>
              <Badge tone={health.gemini ? 'ok' : 'warn'}>Gemini {health.gemini ? 'مفعّل' : 'بانتظار المفتاح'}</Badge>
              <Badge tone={health.tavily ? 'ok' : 'warn'}>Tavily {health.tavily ? 'مفعّل' : 'بانتظار المفتاح'}</Badge>
              <Badge tone="ok">محرك التوافق يعمل محلياً</Badge>
            </>
          )}
        </div>
        <p className="mt-3 text-xs leading-5 text-ink-muted">
          {IN_CLAUDE
            ? 'بياناتك محفوظة في مساحتك الخاصة داخل Claude، تصلين إليها من أي جهاز، ولا يراها غيرك.'
            : 'بياناتك محفوظة على هذا الجهاز فقط (IndexedDB). المفاتيح محفوظة على الخادم ولا تصل إلى المتصفح.'}
        </p>
      </Card>
    </div>
  )
}
