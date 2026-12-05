// Netcook · Rezept aus einem Foto erkennen (Claude, Anthropic API)
import { antwort, cors, kontingent, nutzerClient } from '../_shared/basis.ts'

const MODELL = 'claude-sonnet-5-5'
const MAX_BASE64 = 6_000_000

const ANWEISUNG = `Du liest ein Foto eines Rezepts (Kochbuchseite, Rezeptkarte, Handschrift oder Bildschirmfoto).
Antworte NUR mit JSON in genau dieser Form, ohne weiteren Text:
{"ist_rezept": true, "titel": "...", "portionen": 4, "zutaten": ["200 g Mehl", "..."], "schritte": ["...", "..."]}
Regeln: Übernimm Mengen und Einheiten genau so, wie sie im Bild stehen. Erfinde nichts dazu; unleserliche Stellen markierst du mit [unleserlich].
Antworte auf Deutsch. Ist kein Rezept zu sehen, antworte {"ist_rezept": false}. portionen ist eine Zahl oder null.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return antwort({ fehler: 'methode' }, 405)
  try {
    const { sb, user } = await nutzerClient(req)
    if (!user) return antwort({ fehler: 'anmeldung', text: 'Bitte melde dich an.' }, 401)
    const key = Deno.env.get('ANTHROPIC_API_KEY')
    if (!key) return antwort({ fehler: 'nicht_eingerichtet', text: 'Die Foto-Erkennung ist noch nicht eingerichtet.' }, 503)

    const { bild, typ } = await req.json().catch(() => ({}))
    const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(typ) ? typ : 'image/jpeg'
    if (typeof bild !== 'string' || bild.length < 1000) return antwort({ fehler: 'bild', text: 'Kein Bild empfangen.' }, 400)
    if (bild.length > MAX_BASE64) return antwort({ fehler: 'bild', text: 'Das Bild ist zu groß.' }, 413)
    if (!(await kontingent(sb, 'foto'))) return antwort({ fehler: 'limit', text: 'Tageslimit für Foto-Erkennung erreicht (20 pro Tag).' }, 429)

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODELL, max_tokens: 2500,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mime, data: bild } },
          { type: 'text', text: ANWEISUNG },
        ] }],
      }),
    })
    if (!r.ok) { console.error('anthropic', r.status, await r.text()); return antwort({ fehler: 'ki', text: 'Die Erkennung ist gerade nicht erreichbar. Bitte später nochmal.' }, 502) }
    const j = await r.json()
    const text: string = (j.content ?? []).map((c: { text?: string }) => c.text ?? '').join('')
    const roh = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    let erg: Record<string, unknown>
    try { erg = JSON.parse(roh) } catch { return antwort({ fehler: 'ki', text: 'Das Rezept konnte nicht gelesen werden.' }, 422) }
    if (!erg.ist_rezept) return antwort({ fehler: 'kein_rezept', text: 'Auf dem Foto wurde kein Rezept erkannt.' }, 422)
    const liste = (x: unknown) => (Array.isArray(x) ? x : []).map((s) => String(s).trim()).filter(Boolean)
    const p = Number(erg.portionen)
    return antwort({
      titel: String(erg.titel ?? '').slice(0, 120),
      zutaten: liste(erg.zutaten).slice(0, 80),
      schritte: liste(erg.schritte).slice(0, 60),
      portionen: p > 0 && p <= 500 ? Math.round(p) : null,
    })
  } catch (e) {
    console.error(e)
    return antwort({ fehler: 'intern', text: 'Erkennung fehlgeschlagen.' }, 500)
  }
})
