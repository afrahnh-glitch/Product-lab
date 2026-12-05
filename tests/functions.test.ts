/* اختبار مسار الدوال الخلفية مع محاكاة استجابات Gemini وTavily (بدون شبكة) */
import assert from 'node:assert/strict'

process.env.GEMINI_API_KEY = 'test'
process.env.TAVILY_API_KEY = 'test'

const OFFICIAL = 'https://theordinary.com/en-us/niacinamide-10-zinc-1-serum-100436.html'
const DB = 'https://incidecoder.com/products/the-ordinary-niacinamide-10-zinc-1'
const PAGE_TEXT = 'Niacinamide 10% + Zinc 1%. Directions: Apply to entire face morning and evening before heavier creams. Ingredients: Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin. pH: 5.50-6.50'

let geminiReply: unknown = {}
globalThis.fetch = (async (url: string | URL) => {
  const u = String(url)
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  if (u.includes('api.tavily.com/search'))
    return ok({ results: [{ title: 'Niacinamide 10% + Zinc 1% | The Ordinary', url: OFFICIAL, content: 'Niacinamide 10%...', score: 0.9, images: ['https://theordinary.com/img/niacinamide.png'] }, { title: 'INCIDecoder', url: DB, content: '...', score: 0.8 }] })
  if (u.includes('api.tavily.com/extract')) return ok({ results: [{ url: OFFICIAL, raw_content: PAGE_TEXT, images: ['https://theordinary.com/img/niacinamide.png'] }, { url: DB, raw_content: PAGE_TEXT }], failed_results: [] })
  if (u.includes('generativelanguage.googleapis.com')) return ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(geminiReply) }] } }] })
  throw new Error('unexpected fetch ' + u)
}) as typeof fetch

const call = async (mod: string, body: unknown) => {
  const fn = (await import(`../netlify/functions/${mod}.mts`)).default as (r: Request) => Promise<Response>
  const res = await fn(new Request('http://x/api/' + mod, { method: 'POST', body: JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}

// research: Gemini "hallucinates" Retinol and a wrong concentration — must be removed
geminiReply = {
  sources: [{ id: 1, matchesProduct: true, isOfficialBrandSite: true }, { id: 2, matchesProduct: true, isOfficialBrandSite: false }],
  inciLists: [{ sourceId: 1, ingredients: ['Aqua (Water)', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA', 'Dimethyl Isosorbide', 'Tamarindus Indica Seed Gum', 'Xanthan gum', 'Isoceteth-20', 'Ethoxydiglycol', 'Phenoxyethanol', 'Chlorphenesin', 'Retinol'] }],
  directions: { text: 'يوضع على كامل الوجه صباحاً ومساءً قبل الكريمات الأثقل.', sourceId: 1 },
  concentrations: [{ ingredient: 'Niacinamide', value: '10%', sourceId: 1 }, { ingredient: 'Zinc', value: '5%', sourceId: 1 }],
  ph: { value: '5.50-6.50', sourceId: 1 },
  claims: [{ text: 'يقلل مظهر الشوائب', sourceId: 1 }],
  image: { url: 'https://theordinary.com/img/niacinamide.png', sourceId: 1 },
}
const r = await call('research', { brand: 'The Ordinary', name: 'Niacinamide 10% + Zinc 1%' })
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.ok(!r.body.inci.includes('Retinol'), 'hallucinated Retinol removed')
assert.equal(r.body.inci.length, 11)
assert.equal(r.body.inciVerified, true)
assert.deepEqual(r.body.verification.removed, ['Retinol'])
assert.equal(r.body.concentrations.length, 1, 'unverifiable 5% removed')
assert.equal(r.body.sources[0].kind, 'official')
assert.equal(r.body.imageUrl, 'https://theordinary.com/img/niacinamide.png')
console.log('✓ research verifies against source text')

// analyze: keyActive not in INCI must be dropped
geminiReply = { summary: 'سيروم', keyActives: [{ name: 'Niacinamide', role: 'x', evidence: 'published' }, { name: 'Hyaluronic Acid', role: 'y', evidence: 'inference' }], benefits: [], drawbacks: [], suitedSkin: [], cautionSkin: [], mustKnow: ['a'], warnings: [] }
const a = await call('analyze', { brand: 'The Ordinary', name: 'N', productType: 'سيروم', category: 'skincare', research: r.body })
assert.equal(a.status, 200)
assert.deepEqual(a.body.keyActives.map((k: { name: string }) => k.name), ['Niacinamide'])
console.log('✓ analyze drops actives absent from INCI')

// compat: AI cannot lower; can raise only with real ingredient evidence
geminiReply = { pairs: [{ aId: 'a', bId: 'b', summary: 's', irritation: '', interactions: '', sameRoutine: '', timing: '', benefits: '', notes: [], raiseTo: 'separate', raiseIngredients: ['Unobtainium'] }] }
const c1 = await call('compat', { mode: 'skincare', products: [{ id: 'a', brand: '', name: 'A', productType: '', inci: ['Aqua', 'Niacinamide'] }, { id: 'b', brand: '', name: 'B', productType: '', inci: ['Aqua', 'Glycerin'] }], pairs: [{ aId: 'a', bId: 'b', status: 'compatible', findings: [], shared: [] }] })
assert.equal(c1.body.pairs[0].status, 'compatible', 'raise without evidence ignored')
geminiReply = { pairs: [{ aId: 'a', bId: 'b', summary: 's', raiseTo: 'separate', raiseIngredients: ['Niacinamide'], raiseReason: 'r' }] }
const c2 = await call('compat', { mode: 'skincare', products: [{ id: 'a', brand: '', name: 'A', productType: '', inci: ['Aqua', 'Niacinamide'] }, { id: 'b', brand: '', name: 'B', productType: '', inci: ['Aqua', 'Glycerin'] }], pairs: [{ aId: 'a', bId: 'b', status: 'compatible', findings: [], shared: [] }] })
assert.equal(c2.body.pairs[0].status, 'precaution', 'raise capped at one step')
console.log('✓ compat guardrails')

// missing key
delete process.env.GEMINI_API_KEY
const m = await call('identify', { images: ['data:image/jpeg;base64,AAAA'] })
assert.equal(m.status, 503)
assert.equal(m.body.error.code, 'MISSING_GEMINI_KEY')
console.log('✓ missing key returns clear error')
console.log('\nall function tests passed')

// ---- parser fallback: Gemini fails, INCI still extracted from page text ----
process.env.GEMINI_API_KEY = 'test'
const { parseInciBlocks, headingMatch } = await import('../netlify/lib/inci')
const CERAVE_MD = `# Moisturizing Cream | CeraVe
[Skincare](/skincare) [Body](/body) ${'Menu item, '.repeat(400)}
## Ingredients
AQUA/WATER, GLYCERIN, CETEARYL ALCOHOL, CAPRYLIC/CAPRIC TRIGLYCERIDE, CETYL ALCOHOL, CETEARETH-20, PETROLATUM, POTASSIUM PHOSPHATE, CERAMIDE NP, CERAMIDE AP, CERAMIDE EOP, CARBOMER, DIMETHICONE, BEHENTRIMONIUM METHOSULFATE, SODIUM LAUROYL LACTYLATE, SODIUM HYALURONATE, CHOLESTEROL, PHENOXYETHANOL, DISODIUM EDTA, DIPOTASSIUM PHOSPHATE, TOCOPHEROL, PHYTOSPHINGOSINE, XANTHAN GUM, ETHYLHEXYLGLYCERIN.
Ingredient lists are subject to change.
## How to use
Apply liberally as often as needed.`
const blocks = parseInciBlocks(CERAVE_MD)
assert.equal(blocks[0][0], 'AQUA/WATER')
assert.equal(blocks[0].at(-1), 'ETHYLHEXYLGLYCERIN')
assert.equal(blocks[0].length, 24)
assert.ok(headingMatch('CeraVe', 'Moisturising Cream', 'Moisturizing Cream | CeraVe', 'https://www.cerave.com/skincare/moisturizers/moisturizing-cream', CERAVE_MD) >= 0.99, 'UK/US spelling matches')
console.log('✓ deterministic INCI parser + spelling-tolerant matching')

globalThis.fetch = (async (url: string | URL) => {
  const u = String(url)
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
  if (u.includes('api.tavily.com/search')) return ok({ results: [{ title: 'Moisturizing Cream | CeraVe', url: 'https://www.cerave.com/skincare/moisturizers/moisturizing-cream', content: 'x', raw_content: CERAVE_MD, score: 0.9 }] })
  if (u.includes('generativelanguage')) return new Response('{"error":{"message":"overloaded"}}', { status: 503 })
  throw new Error('unexpected ' + u)
}) as typeof fetch
const fb = await call('research', { brand: 'CeraVe', name: 'Moisturising Cream' })
assert.equal(fb.status, 200, JSON.stringify(fb.body))
assert.equal(fb.body.inci.length, 24)
assert.equal(fb.body.sources[0].kind, 'official')
assert.ok(fb.body.notes.some((n: string) => n.includes('الاستخراج المباشر')))
console.log('✓ research falls back to parser when Gemini fails')

// ---- experiences: themes must cite real sources ----
process.env.GEMINI_API_KEY = 'test'
const REDDIT = 'https://www.reddit.com/r/SkincareAddiction/comments/abc/cerave_moisturizing_cream_review/'
globalThis.fetch = (async (url: string | URL) => {
  const u = String(url)
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
  if (u.includes('api.tavily.com/search')) return ok({ results: [{ title: 'CeraVe Moisturizing Cream review', url: REDDIT, content: 'x', raw_content: 'CeraVe Moisturizing Cream review: great for my dry skin, a bit heavy for oily skin' }] })
  if (u.includes('generativelanguage')) return ok({ candidates: [{ content: { parts: [{ text: JSON.stringify({ summary: 's', themes: [{ text: 'مرطب جيد للبشرة الجافة', tone: 'positive', skinTypes: ['جافة'], sourceIds: [1] }, { text: 'رأي بلا مصدر', tone: 'negative', skinTypes: [], sourceIds: [99] }], caveats: [] }) }] } }] })
  throw new Error('unexpected ' + u)
}) as typeof fetch
const ex = await call('experiences', { brand: 'CeraVe', name: 'Moisturizing Cream' })
assert.equal(ex.status, 200, JSON.stringify(ex.body))
assert.equal(ex.body.themes.length, 1, 'theme without a real source dropped')
assert.equal(ex.body.sources[0].url, REDDIT)
console.log('✓ experiences keep only themes backed by real sources')
