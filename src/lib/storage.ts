/**
 * طبقة التخزين — محلية على الجهاز (IndexedDB) عبر واجهة مستودع موحدة.
 * يمكن لاحقاً استبدالها بمحوّل Supabase دون تغيير الواجهة (انظري supabase/schema.sql).
 * البيانات التجريبية تُخزن في مفاتيح منفصلة تماماً عن بيانات المستخدمة.
 */
import { createStore, del, entries, set } from 'idb-keyval'
import type { Product, Report } from './types'
import { IN_CLAUDE, useCapability } from './runtime'

/* eslint-disable @typescript-eslint/no-explicit-any */
/** داخل Claude: بيانات المستخدمة في مساحتها الخاصة data/users/<id> (لا يراها غيرها، حتى صاحبة الصفحة) */
let colPromise: Promise<any | null> | null = null
function userCollection(): Promise<any | null> {
  if (!IN_CLAUDE) return Promise.resolve(null)
  colPromise ??= (async () => {
    const [db, user] = await Promise.all([useCapability('db'), useCapability('user')])
    const id = user ? await user.id().catch(() => null) : null
    return db && id ? db.collection('data/users/' + id) : null
  })()
  return colPromise
}

async function cloudList<T>(prefix: string): Promise<T[] | null> {
  const col = await userCollection()
  if (!col) return null
  const snap = await col.get()
  return snap.docs.filter((d: any) => d.exists && d.id.startsWith(prefix)).map((d: any) => d.data().v as T)
}
const docId = (prefix: string, id: string) => (prefix + id).replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')

export const storageInfo = { cloud: IN_CLAUDE }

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

const cloud = (space: DataSpace) => IN_CLAUDE && space === 'user'

export const repo = {
  async listProducts(space: DataSpace): Promise<Product[]> {
    const fromCloud = cloud(space) ? await safe(() => cloudList<Product>('p_'), null) : null
    const all = fromCloud ?? (await safe(() => entries<string, Product>(stores(space).products), [])).map(([, v]) => v)
    return all.filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },
  async saveProduct(space: DataSpace, p: Product) {
    const v = { ...p, updatedAt: new Date().toISOString() }
    const col = cloud(space) ? await userCollection() : null
    if (col) await col.doc(docId('p_', p.id)).set({ v })
    else await set(p.id, v, stores(space).products)
  },
  async deleteProduct(space: DataSpace, id: string) {
    const col = cloud(space) ? await userCollection() : null
    if (col) await col.doc(docId('p_', id)).delete()
    else await del(id, stores(space).products)
  },

  async listReports(space: DataSpace): Promise<Report[]> {
    const fromCloud = cloud(space) ? await safe(() => cloudList<Report>('r_'), null) : null
    const all = fromCloud ?? (await safe(() => entries<string, Report>(stores(space).reports), [])).map(([, v]) => v)
    return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  async saveReport(space: DataSpace, r: Report) {
    const col = cloud(space) ? await userCollection() : null
    if (col) await col.doc(docId('r_', r.id)).set({ v: r })
    else await set(r.id, r, stores(space).reports)
  },
  async deleteReport(space: DataSpace, id: string) {
    const col = cloud(space) ? await userCollection() : null
    if (col) await col.doc(docId('r_', id)).delete()
    else await del(id, stores(space).reports)
  },
}

export function uid(prefix = 'p') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}
