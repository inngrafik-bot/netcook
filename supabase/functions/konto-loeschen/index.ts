// Netcook · Eigenes Konto vollständig löschen (DSGVO Art. 17)
// Löscht Fotos im Storage (Beitragsbilder, Dienstplan-Fotos) und danach den Auth-Nutzer; Profil, Beiträge, Produkte,
// Meldungen und Zähler hängen per "on delete cascade" daran und werden mitgelöscht.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { antwort, cors, nutzerClient } from '../_shared/basis.ts'

function adminKey(): string {
  const k = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (k) return k
  try { const s = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return s['default'] ?? '' } catch { return '' }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return antwort({ fehler: 'methode' }, 405)
  try {
    const { user } = await nutzerClient(req)
    if (!user) return antwort({ fehler: 'anmeldung', text: 'Bitte melde dich an.' }, 401)
    const { bestaetigung } = await req.json().catch(() => ({}))
    if (bestaetigung !== 'LÖSCHEN') return antwort({ fehler: 'bestaetigung', text: 'Bitte bestätige mit LÖSCHEN.' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', adminKey(), { auth: { persistSession: false } })
    // Fotos im eigenen Ordner entfernen (in Seiten zu je 100)
    for (const bucket of ['beitragsbilder', 'dienstplaene']) {
      for (let runde = 0; runde < 50; runde++) {
        const { data: dateien, error } = await admin.storage.from(bucket).list(user.id, { limit: 100 })
        if (error || !dateien || !dateien.length) break
        await admin.storage.from(bucket).remove(dateien.map((d) => `${user.id}/${d.name}`))
        if (dateien.length < 100) break
      }
    }
    const { error } = await admin.auth.admin.deleteUser(user.id)
    if (error) { console.error(error); return antwort({ fehler: 'loeschen', text: 'Das Konto konnte nicht gelöscht werden. Bitte melde dich beim Betreiber.' }, 500) }
    return antwort({ ok: true })
  } catch (e) {
    console.error(e)
    return antwort({ fehler: 'intern', text: 'Löschen fehlgeschlagen.' }, 500)
  }
})
