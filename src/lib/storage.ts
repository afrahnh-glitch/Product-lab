/**
 * طبقة التخزين — محلية على الجهاز (IndexedDB) عبر واجهة مستودع موحدة.
 * يمكن لاحقاً استبدالها بمحوّل Supabase دون تغيير الواجهة (انظري supabase/schema.sql).
 * البيانات التجريبية تُخزن في مفاتيح منفصلة تماماً عن بيانات المستخدمة.
 */
import { createStore, del, entries, get, set } from 'idb-keyval'
import type { Product, Report } from './types'

const userProducts = createStore('productlab-user', 'products')
const userReports = createStore('productlab-user-reports', 'reports')
const demoProducts = createStore('productlab-demo', 'products')
const demoReports = createStore('productlab-demo-reports', 'reports')

export type DataSpace = 'user' | 'demo'

const stores = (space: DataSpace) =>
  space === 'demo' ? { products: demoProducts, reports: demoReports } : { products: userProducts, reports: userReports }

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    console.warn('[storage]', e)
    return fallback
  }
}

export const repo = {
  async listProducts(space: DataSpace): Promise<Product[]> {
    const all = await safe(() => entries<string, Product>(stores(space).products), [])
    return all.map(([, v]) => v).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },
  getProduct: (space: DataSpace, id: string) => safe(() => get<Product>(id, stores(space).products), undefined),
  async saveProduct(space: DataSpace, p: Product) {
    await set(p.id, { ...p, updatedAt: new Date().toISOString() }, stores(space).products)
  },
  deleteProduct: (space: DataSpace, id: string) => del(id, stores(space).products),

  async listReports(space: DataSpace): Promise<Report[]> {
    const all = await safe(() => entries<string, Report>(stores(space).reports), [])
    return all.map(([, v]) => v).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  getReport: (space: DataSpace, id: string) => safe(() => get<Report>(id, stores(space).reports), undefined),
  saveReport: (space: DataSpace, r: Report) => set(r.id, r, stores(space).reports),
  deleteReport: (space: DataSpace, id: string) => del(id, stores(space).reports),
}

export function uid(prefix = 'p') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}
