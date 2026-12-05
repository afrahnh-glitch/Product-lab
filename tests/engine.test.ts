/* اختبارات محرك التوافق والتحقق — تشغيل: npm test */
import assert from 'node:assert/strict'
import { evaluatePair } from '../src/engine/compat'
import { detectActives } from '../src/engine/ingredients'
import { detectBase } from '../src/engine/makeup'
import { buildRoutine } from '../src/engine/routine'
import { DEMO_PRODUCTS } from '../src/lib/demo'
import { verifyList, valueInSource, looksOfficial } from '../netlify/lib/verify'
import type { Product } from '../src/lib/types'

let passed = 0
const t = (name: string, fn: () => void) => {
  try {
    fn()
    passed++
    console.log('✓', name)
  } catch (e) {
    console.error('✗', name)
    throw e
  }
}
const P = (id: string) => DEMO_PRODUCTS.find((p) => p.id === id)!
const mk = (id: string, inci: string[] | null, extra: Partial<Product> = {}): Product => ({
  ...P('demo_retinol'),
  id,
  name: id,
  productType: 'سيروم',
  research: { ...P('demo_retinol').research!, inci, directions: null },
  ...extra,
})

t('retinol + glycolic => separate', () => {
  const r = evaluatePair({ a: P('demo_retinol'), b: P('demo_glycolic'), mode: 'skincare' })
  assert.equal(r.status, 'separate')
  assert.ok(r.findings.some((f) => f.id === 'retinoid+exfoliant'))
})

t('vitamin C + niacinamide => compatible (myth handled)', () => {
  const a = mk('c', ['Aqua', 'Ascorbic Acid', 'Glycerin'])
  const b = mk('n', ['Aqua', 'Niacinamide', 'Glycerin'])
  const r = evaluatePair({ a, b, mode: 'skincare' })
  assert.equal(r.status, 'compatible')
})

t('adapalene + BPO => precaution, tretinoin + BPO => separate', () => {
  const bpo = mk('bpo', ['Aqua', 'Benzoyl Peroxide', 'Glycerin'])
  assert.equal(evaluatePair({ a: mk('ad', ['Aqua', 'Adapalene']), b: bpo, mode: 'skincare' }).status, 'precaution')
  assert.equal(evaluatePair({ a: mk('tr', ['Aqua', 'Tretinoin']), b: bpo, mode: 'skincare' }).status, 'separate')
})

t('missing INCI => insufficient', () => {
  const r = evaluatePair({ a: P('demo_retinol'), b: mk('x', null), mode: 'skincare' })
  assert.equal(r.status, 'insufficient')
})

t('shared ingredient alone is not a conflict', () => {
  const a = mk('a1', ['Aqua', 'Squalane', 'Ceramide NP'])
  const b = mk('b1', ['Aqua', 'Squalane', 'Ceramide NP'])
  const r = evaluatePair({ a, b, mode: 'skincare' })
  assert.equal(r.status, 'compatible')
  assert.deepEqual(r.shared, ['Squalane', 'Ceramide NP'])
})

t('lactic acid after preservative => low-confidence precaution only', () => {
  const ret = mk('r', ['Aqua', 'Retinol', 'Glycerin'])
  const lowAcid = mk('l', ['Aqua', 'Glycerin', 'Squalane', 'Phenoxyethanol', 'Lactic Acid'])
  const r = evaluatePair({ a: ret, b: lowAcid, mode: 'skincare' })
  assert.equal(r.status, 'precaution')
  assert.ok(r.findings[0].lowConfidence)
})

t('detects actives', () => {
  const d = detectActives(['Aqua', 'Niacinamide', 'Zinc PCA', 'Salicylic Acid', 'Parfum'])
  assert.ok(d.some((x) => x.cls === 'niacinamide'))
  assert.ok(d.some((x) => x.cls === 'bha'))
  assert.ok(d.some((x) => x.cls === 'fragrance'))
})

t('makeup bases', () => {
  assert.equal(detectBase(P('demo_primer').research!.inci).key, 'water')
  assert.equal(detectBase(P('demo_foundation').research!.inci).key, 'silicone')
  const r = evaluatePair({ a: P('demo_primer'), b: P('demo_foundation'), mode: 'makeup' })
  assert.equal(r.status, 'precaution')
  assert.ok(r.makeup!.risks.some((x) => x.kind === 'separation'))
})

t('routine: SPF AM last, retinol PM, conflicts separated', () => {
  const plan = buildRoutine([P('demo_retinol'), P('demo_glycolic'), P('demo_vitc'), P('demo_spf')])
  assert.equal(plan.am.at(-1)!.productId, 'demo_spf')
  assert.ok(plan.pm.some((s) => s.productId === 'demo_retinol'))
  assert.ok(!plan.am.some((s) => s.productId === 'demo_retinol'))
  assert.ok(plan.separations.length >= 1)
  const pmRet = plan.pm.find((s) => s.productId === 'demo_retinol')!
  assert.ok(pmRet.alternateNights)
})

t('verifyList removes hallucinated ingredients', () => {
  const src = 'Ingredients: Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum'
  const { kept, removed } = verifyList(['Aqua (Water)', 'Niacinamide', 'Zinc PCA', 'Retinol'], src)
  assert.deepEqual(kept, ['Aqua (Water)', 'Niacinamide', 'Zinc PCA'])
  assert.deepEqual(removed, ['Retinol'])
})

t('valueInSource / looksOfficial', () => {
  assert.ok(valueInSource('10%', 'Niacinamide 10% + Zinc 1%'))
  assert.ok(!valueInSource('20%', 'Niacinamide 10% + Zinc 1%'))
  assert.ok(looksOfficial('theordinary.com', 'The Ordinary'))
  assert.ok(looksOfficial('cerave.com', 'CeraVe'))
  assert.ok(!looksOfficial('sephora.com', 'The Ordinary'))
})

console.log(`\n${passed} tests passed`)
