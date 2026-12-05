// Netcook · Rezept aus einem Link übernehmen (schema.org/Recipe in JSON-LD)
import { antwort, cors, kontingent, nutzerClient, zeilen } from '../_shared/basis.ts'

const MAX_BYTES = 3_000_000

function erlaubt(u: URL): boolean {
  if (!['http:', 'https:'].includes(u.protocol)) return false
  if (u.port && !['80', '443'].includes(u.port)) return false
  const h = u.hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return false
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':') || h.startsWith('[')) return false // keine IP-Adressen
  return true
}

async function holen(start: string): Promise<{ html: string; url: string }> {
  let url = new URL(start)
  for (let i = 0; i < 4; i++) {
    if (!erlaubt(url)) throw new Error('adresse')
    const r = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'NetcookRezeptImport/1.0 (+https://www.netcook.de)', 'Accept': 'text/html' },
    })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      url = new URL(r.headers.get('location')!, url); continue
    }
    if (!r.ok) throw new Error('status ' + r.status)
    const reader = r.body!.getReader(); const teile: Uint8Array[] = []; let n = 0
    while (true) {
      const { done, value } = await reader.read(); if (done) break
      n += value.length; if (n > MAX_BYTES) { reader.cancel(); break }
      teile.push(value)
    }
    const buf = new Uint8Array(n > MAX_BYTES ? MAX_BYTES : n); let o = 0
    for (const t of teile) { const s = t.subarray(0, Math.max(0, Math.min(t.length, buf.length - o))); buf.set(s, o); o += s.length }
    return { html: new TextDecoder().decode(buf), url: url.toString() }
  }
  throw new Error('weiterleitungen')
}

function istRezept(o: Record<string, unknown>): boolean {
  const t = o['@type']; return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))
}
function findeRezept(x: unknown): Record<string, unknown> | null {
  if (!x || typeof x !== 'object') return null
  if (Array.isArray(x)) { for (const e of x) { const f = findeRezept(e); if (f) return f } return null }
  const o = x as Record<string, unknown>
  if (istRezept(o)) return o
  if (o['@graph']) return findeRezept(o['@graph'])
  return null
}
function textNur(s: string) {
  return s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return antwort({ fehler: 'methode' }, 405)
  try {
    const { sb, user } = await nutzerClient(req)
    if (!user) return antwort({ fehler: 'anmeldung', text: 'Bitte melde dich an.' }, 401)
    const { url } = await req.json().catch(() => ({ url: '' }))
    let ziel: URL
    try { ziel = new URL(String(url).trim()) } catch { return antwort({ fehler: 'url', text: 'Das ist kein gültiger Link.' }, 400) }
    if (!erlaubt(ziel)) return antwort({ fehler: 'url', text: 'Dieser Link kann nicht geladen werden.' }, 400)
    if (!(await kontingent(sb, 'link'))) return antwort({ fehler: 'limit', text: 'Tageslimit für Importe erreicht (20 pro Tag).' }, 429)

    let seite
    try { seite = await holen(ziel.toString()) } catch { return antwort({ fehler: 'laden', text: 'Die Seite konnte nicht geladen werden.' }, 502) }

    let rezept: Record<string, unknown> | null = null
    for (const m of seite.html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { rezept = findeRezept(JSON.parse(m[1].trim())); if (rezept) break } catch { /* nächstes */ }
    }
    if (!rezept) return antwort({ fehler: 'kein_rezept', text: 'Auf dieser Seite wurde kein Rezept erkannt. Probier die Foto-Erkennung mit einem Screenshot.' }, 422)

    const yieldRoh = Array.isArray(rezept.recipeYield) ? rezept.recipeYield[0] : rezept.recipeYield
    const portionen = parseInt(String(yieldRoh ?? '').match(/\d+/)?.[0] ?? '', 10)
    return antwort({
      titel: textNur(String(rezept.name ?? '')).slice(0, 120),
      zutaten: zeilen(rezept.recipeIngredient).map(textNur).filter(Boolean).slice(0, 80),
      schritte: zeilen(rezept.recipeInstructions).map(textNur).filter(Boolean).slice(0, 60),
      portionen: portionen > 0 && portionen <= 500 ? portionen : null,
      quelle: seite.url.slice(0, 300),
    })
  } catch (e) {
    console.error(e)
    return antwort({ fehler: 'intern', text: 'Import fehlgeschlagen.' }, 500)
  }
})
