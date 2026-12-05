/* حالة التطبيق المشتركة: المنتجات، التقارير، المختبر الحالي، وحالة الخدمات */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Product, Report } from '@/lib/types'
import { repo, type DataSpace } from '@/lib/storage'
import { DEMO_PRODUCTS } from '@/lib/demo'
import { api } from '@/lib/api'

interface Health {
  mode?: 'web' | 'claude'
  checked: boolean
  gemini: boolean
  tavily: boolean
  backend: boolean
}

interface LabState {
  space: DataSpace
  setSpace: (s: DataSpace) => void
  products: Product[]
  reports: Report[]
  loading: boolean
  health: Health
  refresh: () => Promise<void>
  saveProduct: (p: Product) => Promise<void>
  removeProduct: (id: string) => Promise<void>
  saveReport: (r: Report) => Promise<void>
  removeReport: (id: string) => Promise<void>
  labIds: string[]
  toggleLab: (id: string) => void
  setLabIds: (ids: string[]) => void
}

const Ctx = createContext<LabState | null>(null)

function readLab(space: DataSpace): string[] {
  try {
    return JSON.parse(localStorage.getItem(`pl-lab-${space}`) || '[]')
  } catch {
    return []
  }
}

export function LabProvider({ children }: { children: ReactNode }) {
  const [space, setSpaceState] = useState<DataSpace>(() => {
    try {
      return (localStorage.getItem('pl-space') as DataSpace) || 'user'
    } catch {
      return 'user'
    }
  })
  const [products, setProducts] = useState<Product[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [loadedSpace, setLoadedSpace] = useState<DataSpace | null>(null)
  const [labIds, setLabIdsState] = useState<string[]>(() => readLab(space))
  const setLabIds = useCallback(
    (v: string[] | ((cur: string[]) => string[])) =>
      setLabIdsState((cur) => {
        const next = typeof v === 'function' ? v(cur) : v
        try {
          localStorage.setItem(`pl-lab-${space}`, JSON.stringify(next))
        } catch {
          /* ignore */
        }
        return next
      }),
    [space],
  )
  const [health, setHealth] = useState<Health>({ checked: false, gemini: false, tavily: false, backend: false })

  const refresh = useCallback(async () => {
    setLoading(true)
    if (space === 'demo') {
      const existing = await repo.listProducts('demo')
      if (!existing.length) for (const p of DEMO_PRODUCTS) await repo.saveProduct('demo', p)
    }
    const [p, r] = await Promise.all([repo.listProducts(space), repo.listReports(space)])
    setProducts(p)
    setReports(r)
    setLoadedSpace(space)
    setLoading(false)
  }, [space])

  useEffect(() => {
    refresh()
  }, [refresh])
  useEffect(() => {
    setLabIdsState(readLab(space))
  }, [space])
  // إزالة معرّفات منتجات لم تعد موجودة
  useEffect(() => {
    if (!loading && loadedSpace === space) setLabIds((ids) => (ids.every((id) => products.some((p) => p.id === id)) ? ids : ids.filter((id) => products.some((p) => p.id === id))))
  }, [products, loading, loadedSpace, space, setLabIds])

  useEffect(() => {
    api
      .health()
      .then((h) => setHealth({ checked: true, gemini: h.gemini, tavily: h.tavily, backend: true, mode: h.mode }))
      .catch(() => setHealth({ checked: true, gemini: false, tavily: false, backend: false }))
  }, [])

  const value = useMemo<LabState>(
    () => ({
      space,
      setSpace: (s) => {
        try {
          localStorage.setItem('pl-space', s)
        } catch {
          /* ignore */
        }
        setSpaceState(s)
      },
      products,
      reports,
      loading,
      health,
      refresh,
      saveProduct: async (p) => {
        await repo.saveProduct(space, p)
        await refresh()
      },
      removeProduct: async (id) => {
        await repo.deleteProduct(space, id)
        setLabIds((ids) => ids.filter((x) => x !== id))
        await refresh()
      },
      saveReport: async (r) => {
        await repo.saveReport(space, r)
        await refresh()
      },
      removeReport: async (id) => {
        await repo.deleteReport(space, id)
        await refresh()
      },
      labIds,
      toggleLab: (id) => setLabIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-6))),
      setLabIds,
    }),
    [space, products, reports, loading, health, refresh, labIds, setLabIds],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLab() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useLab outside provider')
  return c
}
