import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Camera, FileText, FlaskConical, Layers, Palette, ScanSearch, Sparkles, Droplet } from 'lucide-react'
import { useLab } from '@/hooks/useLab'
import { Button, Card } from '@/components/ui'
import { EmptyState, SectionTitle, ServiceNotice, UnsplashImage, fadeUp, StatusBadge, Disclaimer } from '@/components/common'
import { ProductCard } from '@/components/ProductCard'
import { formatDate } from '@/lib/utils'

const HERO = { id: 'photo-1620916566398-39f1143ab7be', credit: 'Mathilde Langevin', url: 'https://unsplash.com/@mathildelangevin' }
const SKIN = { id: 'photo-1642005799634-5d1bc2829b03', credit: 'Shayna Douglas', url: 'https://unsplash.com/@itsmaemedia' }
const MAKEUP = { id: 'photo-1596462502278-27bfdc403348', credit: 'Shamblen Studios', url: 'https://unsplash.com/@shamblenstudios' }

export default function Home() {
  const { products, reports, loading, space } = useLab()
  const analyzed = products.filter((p) => p.analysis || p.research?.inci).length
  const saved = products.filter((p) => p.saved).slice(0, 8)

  return (
    <div>
      {/* المنطقة الترحيبية */}
      <section className="container pt-5 sm:pt-10">
        <div className="grid items-stretch gap-5 md:grid-cols-[1.05fr_1fr] md:gap-10">
          <motion.div {...fadeUp} className="flex flex-col justify-center py-2 md:py-10">
            <p className="eyebrow latin text-start">Your Personal Beauty Intelligence Lab</p>
            <h1 className="mt-3 font-display text-[44px] font-semibold leading-[0.95] tracking-[0.04em] text-burgundy-700 latin text-start sm:text-[64px]">
              PRODUCT <span className="italic font-medium text-rose-muted">Lab</span>
            </h1>
            <p className="mt-5 max-w-md text-[17px] leading-8 text-ink-soft">
              مختبرك الذكي لفهم منتجاتك، تحليل مكوناتها، واكتشاف أفضل التركيبات لبشرتك.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to="/add">
                  <Sparkles /> ابدئي تحليل منتجاتك
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link to="/add?tab=camera">
                  <Camera /> صوّري العبوة
                </Link>
              </Button>
            </div>
            <div className="mt-8 flex items-center gap-6 text-sm text-ink-soft">
              <div>
                <p className="font-display text-3xl font-semibold text-burgundy">{loading ? '—' : analyzed}</p>
                <p className="mt-0.5 text-xs">منتجات تم تحليلها</p>
              </div>
              <div className="h-10 w-px bg-rose-dusty" />
              <div>
                <p className="font-display text-3xl font-semibold text-burgundy">{loading ? '—' : reports.length}</p>
                <p className="mt-0.5 text-xs">تقارير محفوظة</p>
              </div>
              <div className="h-10 w-px bg-rose-dusty" />
              <div>
                <p className="font-display text-3xl font-semibold text-burgundy">{loading ? '—' : products.length}</p>
                <p className="mt-0.5 text-xs">في مكتبتك</p>
              </div>
            </div>
          </motion.div>
          <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.1 }}>
            <UnsplashImage id={HERO.id} alt="عبوة منتج عناية بالبشرة على قماش ناعم" credit={HERO.credit} creditUrl={HERO.url} className="aspect-[4/3] max-h-[560px] w-full rounded-[2rem] md:aspect-auto md:h-full md:min-h-[480px]" />
          </motion.div>
        </div>
        <div className="mt-6">
          <ServiceNotice />
        </div>
      </section>

      {/* اختصارات */}
      <section className="container mt-12">
        <SectionTitle eyebrow="Explore" title="ماذا تودين أن تكتشفي؟" />
        <div className="grid gap-4 md:grid-cols-2">
          <ShortcutCard img={SKIN} title="العناية بالبشرة" text="حللي السيروم والمرطب والواقي، واختبري توافق المواد الفعالة." to="/add" lab="/lab" icon={<Droplet />} />
          <ShortcutCard img={MAKEUP} title="المكياج" text="اكتشفي قاعدة تركيبة البرايمر والأساس، واحتمال التكتل بين الطبقات." to="/add?cat=makeup" lab="/lab?mode=makeup" icon={<Palette />} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { to: '/add?tab=search', icon: ScanSearch, label: 'بحث ذكي' },
            { to: '/lab', icon: FlaskConical, label: 'مختبر التوافق' },
            { to: '/lab?mode=makeup', icon: Layers, label: 'مختبر المكياج' },
            { to: '/routine', icon: Sparkles, label: 'بناء الروتين' },
          ].map((x) => (
            <Link key={x.to} to={x.to} className="flex items-center gap-3 rounded-2xl border hairline bg-white px-4 py-3.5 text-sm font-medium text-ink transition hover:border-rose-muted/50 hover:text-burgundy">
              <x.icon className="h-5 w-5 text-rose-muted" />
              {x.label}
            </Link>
          ))}
        </div>
      </section>

      {/* آخر التحليلات */}
      <section className="container mt-14">
        <SectionTitle
          eyebrow="Recent Analyses"
          title="آخر التحليلات"
          action={
            reports.length > 0 && (
              <Link to="/library?tab=reports" className="flex items-center gap-1 text-sm text-burgundy">
                الكل <ArrowLeft className="h-4 w-4" />
              </Link>
            )
          }
        />
        {reports.length === 0 ? (
          <EmptyState icon={<FileText />} title="لا توجد تحليلات بعد" text="عند تحليل منتج أو اختبار توافق ستظهر تقاريرك هنا للرجوع إليها." />
        ) : (
          <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2">
            {reports.slice(0, 8).map((r) => (
              <Link key={r.id} to={`/report/${r.id}`} className="w-[270px] shrink-0 snap-start">
                <Card className="h-full p-5 transition hover:shadow-lift">
                  <p className="eyebrow">{r.kind === 'product' ? 'تحليل منتج' : r.kind === 'makeup' ? 'مختبر المكياج' : r.kind === 'routine' ? 'روتين' : 'مختبر التوافق'}</p>
                  <p className="mt-2 line-clamp-2 font-medium leading-6 text-ink">{r.title}</p>
                  <p className="mt-2 line-clamp-2 text-[13px] leading-6 text-ink-soft">{r.executiveSummary}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                    <span>{formatDate(r.createdAt)}</span>
                    {r.pairs?.[0] && <StatusBadge status={worst(r.pairs.map((p) => p.status))} className="text-[11px]" />}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* المنتجات المحفوظة */}
      <section className="container mt-14">
        <SectionTitle
          eyebrow="Saved Products"
          title="منتجاتك المحفوظة"
          action={
            saved.length > 0 && (
              <Link to="/library" className="flex items-center gap-1 text-sm text-burgundy">
                المكتبة <ArrowLeft className="h-4 w-4" />
              </Link>
            )
          }
        />
        {saved.length === 0 ? (
          <EmptyState
            title={space === 'demo' ? 'جارٍ تحميل البيانات التجريبية…' : 'مكتبتك فارغة'}
            text="أضيفي أول منتج بالتصوير أو البحث أو الوصف، وسنبحث عن مكوناته من المصادر الرسمية."
            action={
              <Button asChild>
                <Link to="/add">إضافة منتج</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {saved.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        )}
      </section>

      <section className="container mt-14">
        <Disclaimer />
      </section>
    </div>
  )
}

function worst(s: ('compatible' | 'precaution' | 'separate' | 'insufficient')[]) {
  const order = ['compatible', 'precaution', 'separate', 'insufficient'] as const
  return s.reduce((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a), 'compatible' as (typeof order)[number])
}

function ShortcutCard({ img, title, text, to, lab, icon }: { img: { id: string; credit: string; url: string }; title: string; text: string; to: string; lab: string; icon: React.ReactNode }) {
  return (
    <Card className="group overflow-hidden p-0">
      <div className="grid grid-cols-[42%_1fr]">
        <UnsplashImage id={img.id} alt={title} credit={img.credit} creditUrl={img.url} w={700} className="h-full min-h-[190px]" />
        <div className="flex flex-col p-5">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-rose-50 text-burgundy [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
          <h3 className="mt-3 text-lg font-semibold">{title}</h3>
          <p className="mt-1 text-[13.5px] leading-6 text-ink-soft">{text}</p>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            <Button asChild size="sm">
              <Link to={to}>أضيفي منتجاً</Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link to={lab}>المختبر</Link>
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}
