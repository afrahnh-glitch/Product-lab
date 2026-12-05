import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, Home, Library, Plus, SunMoon } from 'lucide-react'
import { useEffect } from 'react'
import { cn } from '@/lib/utils'
import { useLab } from '@/hooks/useLab'

const NAV = [
  { to: '/', label: 'الرئيسية', icon: Home, end: true },
  { to: '/lab', label: 'المختبر', icon: FlaskConical },
  { to: '/add', label: 'إضافة', icon: Plus, primary: true },
  { to: '/routine', label: 'الروتين', icon: SunMoon },
  { to: '/library', label: 'مكتبتي', icon: Library },
]

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('group flex items-baseline gap-1.5 latin', className)} aria-label="PRODUCT LAB">
      <span className="font-display text-[22px] font-semibold tracking-[0.14em] text-burgundy-700">PRODUCT</span>
      <span className="font-display text-[22px] italic tracking-[0.06em] text-rose-muted">Lab</span>
    </Link>
  )
}

export function AppShell() {
  const loc = useLocation()
  const { labIds, space } = useLab()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [loc.pathname])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b hairline bg-ivory-50/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between gap-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="التنقل الرئيسي">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition',
                    n.primary ? 'bg-burgundy text-ivory-50 hover:bg-burgundy-600' : isActive ? 'bg-rose-50 text-burgundy' : 'text-ink-soft hover:text-burgundy',
                  )
                }
              >
                <n.icon className="h-4 w-4" />
                {n.primary ? 'إضافة منتج' : n.label}
                {n.to === '/lab' && labIds.length > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-champagne px-1 text-[11px] text-white">{labIds.length}</span>
                )}
              </NavLink>
            ))}
          </nav>
          {space === 'demo' && <span className="rounded-full bg-champagne-50 px-3 py-1 text-xs font-medium text-[#8a6d4d] md:hidden">وضع تجريبي</span>}
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="pb-safe md:pb-16"
        >
          <Outlet />
        </motion.main>
      </AnimatePresence>

      {/* شريط تنقل سفلي للجوال */}
      <nav
        className="fixed inset-x-3 z-40 rounded-[28px] border hairline bg-white/95 shadow-lift backdrop-blur-xl md:hidden" style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--nav-offset))' }}
        aria-label="التنقل السفلي"
      >
        <div className="grid h-[64px] grid-cols-5 items-center px-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="flex flex-col items-center justify-center gap-1">
              {({ isActive }) =>
                n.primary ? (
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-burgundy text-ivory-50 shadow-soft">
                    <n.icon className="h-6 w-6" />
                  </span>
                ) : (
                  <>
                    <span className="relative">
                      <n.icon className={cn('h-[22px] w-[22px] transition', isActive ? 'text-burgundy' : 'text-ink-muted')} strokeWidth={isActive ? 2.1 : 1.7} />
                      {n.to === '/lab' && labIds.length > 0 && (
                        <span className="absolute -left-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-champagne px-1 text-[10px] text-white">{labIds.length}</span>
                      )}
                    </span>
                    <span className={cn('text-[11px]', isActive ? 'font-semibold text-burgundy' : 'text-ink-muted')}>{n.label}</span>
                  </>
                )
              }
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
