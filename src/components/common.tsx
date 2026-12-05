import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { AlertCircle, ExternalLink, FlaskConical, Info, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react'
import type { CompatStatus, Product, SourceRef } from '@/lib/types'
import { STATUS_META } from '@/engine/compat'
import { cn, formatDate } from '@/lib/utils'
import { Badge, Button } from './ui'
import { useLab } from '@/hooks/useLab'

/* صورة المنتج: صورة المستخدمة ← صورة رسمية/قاعدة بيانات ← حرف أول أنيق (بدون صور عشوائية) */
export function ProductImage({ product, className, rounded = 'rounded-2xl' }: { product: Pick<Product, 'photos' | 'imageUrl' | 'brand' | 'name'>; className?: string; rounded?: string }) {
  const [failed, setFailed] = useState(false)
  const src = product.photos?.[0] || (!failed ? product.imageUrl : null)
  if (src)
    return (
      <div className={cn('overflow-hidden bg-ivory-100', rounded, className)}>
        <img src={src} alt={`${product.brand} ${product.name}`} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      </div>
    )
  // حرفان من اسم المنتج (أو العلامة) للتمييز بين المنتجات بلا صورة
  const words = (product.name || product.brand || '•').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  const initial = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '•').slice(0, 2)).toUpperCase()
  return (
    <div className={cn('grid place-items-center bg-gradient-to-br from-rose-50 via-ivory-100 to-champagne-50 [container-type:inline-size]', rounded, className)} aria-label={`${product.brand} ${product.name}`}>
      <span className="font-display text-[clamp(0.9rem,32cqw,2.6rem)] italic tracking-wide text-rose-muted">{initial}</span>
    </div>
  )
}

export function UnsplashImage({ id, alt, credit, creditUrl, className, w = 1200 }: { id: string; alt: string; credit: string; creditUrl: string; className?: string; w?: number }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <figure className={cn('relative overflow-hidden bg-ivory-200', className)}>
      <img
        src={`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`}
        srcSet={`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${Math.round(w / 2)}&q=80 ${Math.round(w / 2)}w, https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80 ${w}w`}
        sizes="(max-width: 768px) 100vw, 50vw"
        alt={alt}
        onLoad={() => setLoaded(true)}
        className={cn('h-full w-full object-cover transition-opacity duration-700', loaded ? 'opacity-100' : 'opacity-0')}
      />
      <figcaption className="absolute bottom-2 left-2 rounded-full bg-white/70 px-2 py-0.5 text-[10px] text-ink-soft backdrop-blur latin">
        <a href={`${creditUrl}?utm_source=product_lab&utm_medium=referral`} target="_blank" rel="noreferrer">
          {credit} / Unsplash
        </a>
      </figcaption>
    </figure>
  )
}

const STATUS_TONE: Record<CompatStatus, 'ok' | 'warn' | 'sep' | 'unk'> = { compatible: 'ok', precaution: 'warn', separate: 'sep', insufficient: 'unk' }
export function StatusBadge({ status, className }: { status: CompatStatus; className?: string }) {
  return (
    <Badge tone={STATUS_TONE[status]} className={cn('px-3 py-1 text-[13px]', className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', { 'bg-ok': status === 'compatible', 'bg-warn': status === 'precaution', 'bg-sep': status === 'separate', 'bg-unk': status === 'insufficient' })} />
      {STATUS_META[status].label}
    </Badge>
  )
}

const KIND_LABEL: Record<SourceRef['kind'], string> = {
  official: 'رسمي',
  retailer: 'متجر',
  database: 'قاعدة مكونات',
  scientific: 'علمي',
  community: 'مجتمعي',
  other: 'مصدر آخر',
}
export function SourceList({ sources }: { sources: SourceRef[] }) {
  if (!sources.length) return <p className="text-sm text-ink-muted">لا توجد مصادر.</p>
  return (
    <ul className="space-y-2">
      {sources.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noreferrer" className="group flex items-start gap-3 rounded-2xl border hairline bg-white p-3 transition hover:border-rose-muted/50">
            <Badge tone={s.kind === 'official' ? 'rose' : s.kind === 'database' ? 'champagne' : 'neutral'} className="mt-0.5 shrink-0">
              {KIND_LABEL[s.kind]}
            </Badge>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink group-hover:text-burgundy">{s.title}</span>
              <span className="mt-0.5 block text-xs text-ink-muted">
                <span className="latin">{s.domain}</span> · تاريخ الوصول {formatDate(s.accessedAt)}
              </span>
            </span>
            <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-ink-muted" />
          </a>
        </li>
      ))}
    </ul>
  )
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-rose-dusty bg-white/60 px-6 py-10 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-rose-muted [&_svg]:h-6 [&_svg]:w-6">{icon ?? <FlaskConical />}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-sm leading-6 text-ink-soft">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry, code }: { message: string; onRetry?: () => void; code?: string }) {
  const missingKey = code?.startsWith('MISSING_')
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border p-4', missingKey ? 'border-champagne/40 bg-champagne-50' : 'border-sep/20 bg-sep-bg')}>
      {missingKey ? <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-champagne" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-sep" />}
      <div className="flex-1 text-sm leading-6">
        <p className={missingKey ? 'text-[#7a5f42]' : 'text-sep'}>{message}</p>
        {missingKey && <p className="mt-1 text-xs text-ink-soft">التكامل جاهز، ويعمل بمجرد إضافة المفتاح في متغيرات البيئة على الخادم.</p>}
      </div>
      {onRetry && !missingKey && (
        <Button variant="ghost" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw /> إعادة المحاولة
        </Button>
      )}
    </div>
  )
}

export function ServiceNotice() {
  const { health } = useLab()
  if (!health.checked || (health.gemini && health.tavily)) return null
  const missing = !health.backend ? 'الخدمات الخلفية' : [!health.gemini && 'Gemini', !health.tavily && 'Tavily'].filter(Boolean).join(' و')
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-champagne/30 bg-champagne-50/70 p-3.5 text-[13px] leading-6 text-[#6f5640]">
      <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        {health.backend
          ? `مفتاح ${missing} غير مُعدّ بعد، لذلك التعرف بالصور والبحث في الإنترنت متوقفان. يمكنك تجربة مختبر التوافق بالبيانات التجريبية.`
          : 'الخدمات الخلفية غير متاحة في هذه النسخة. يمكنك استخدام البيانات التجريبية ومحرك التوافق.'}
      </p>
    </div>
  )
}

export function Disclaimer({ compact }: { compact?: boolean }) {
  return (
    <div className={cn('flex items-start gap-2.5 text-ink-muted', compact ? 'text-[11.5px] leading-5' : 'rounded-2xl bg-ivory-100 p-4 text-[12.5px] leading-6')}>
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-champagne" />
      <p>
        معلومات تجميلية وتثقيفية فقط، ولا تُعد تشخيصاً للأمراض الجلدية أو الحساسية. عند وجود حالة جلدية أو تهيج مستمر استشيري طبيبة الجلدية، وجرّبي أي منتج جديد على مساحة صغيرة أولاً.
      </p>
    </div>
  )
}

export function EvidenceTag({ e }: { e: 'published' | 'inference' }) {
  return e === 'published' ? (
    <Badge tone="rose" className="shrink-0">منشور</Badge>
  ) : (
    <Badge tone="outline" className="shrink-0">استنتاج</Badge>
  )
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-1 latin text-start">{eyebrow}</p>}
        <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
      </div>
      {action}
    </div>
  )
}

export function ReliabilityRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = size / 2 - 5
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F4E4E1" strokeWidth="5" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={score >= 80 ? '#713E50' : score >= 55 ? '#B98291' : '#B99B79'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * score) / 100 }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-semibold text-burgundy">{score}</span>
    </div>
  )
}

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50/70 p-3.5 text-[13px] leading-6 text-ink-soft">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-rose-muted" />
      <div>{children}</div>
    </div>
  )
}

export const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
}
