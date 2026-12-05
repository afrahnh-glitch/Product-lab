import { Link } from 'react-router-dom'
import { Check, FlaskConical, Plus } from 'lucide-react'
import type { Product } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useLab } from '@/hooks/useLab'
import { productReliability } from '@/engine/reliability'
import { ProductImage } from './common'
import { Badge } from './ui'

export function ProductCard({ p, compact }: { p: Product; compact?: boolean }) {
  const { labIds, toggleLab } = useLab()
  const inLab = labIds.includes(p.id)
  const rel = productReliability(p)
  return (
    <div className="group relative">
      <Link to={`/product/${p.id}`} className="block rounded-3xl border hairline bg-white p-3 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
        <ProductImage product={p} className={cn('w-full', compact ? 'aspect-square' : 'aspect-[4/5]')} />
        <div className="px-1 pb-1 pt-3">
          <p className="latin truncate text-start text-[11px] font-medium uppercase tracking-[0.14em] text-champagne">{p.brand || '—'}</p>
          <p className="latin mt-0.5 line-clamp-2 text-start text-[14px] font-medium leading-5 text-ink">{p.name}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {p.productType && <Badge tone="neutral">{p.productType}</Badge>}
            {p.isDemo && <Badge tone="champagne">تجريبي</Badge>}
            {!p.research?.inci && <Badge tone="unk">بلا مكونات</Badge>}
            {p.research?.inci && !compact && <Badge tone="outline">موثوقية {rel.score}</Badge>}
          </div>
        </div>
      </Link>
      <button
        onClick={() => toggleLab(p.id)}
        aria-label={inLab ? 'إزالة من المختبر' : 'إضافة إلى المختبر'}
        className={cn(
          'absolute left-5 top-5 grid h-9 w-9 place-items-center rounded-full shadow-soft backdrop-blur transition',
          inLab ? 'bg-burgundy text-white' : 'bg-white/85 text-burgundy hover:bg-white',
        )}
      >
        {inLab ? <Check className="h-4 w-4" /> : <span className="relative"><FlaskConical className="h-4 w-4" /><Plus className="absolute -bottom-1 -left-1.5 h-2.5 w-2.5" strokeWidth={3} /></span>}
      </button>
    </div>
  )
}
