// Gemeinsame Hilfen für die Netcook-Server-Funktionen
import { createClient } from 'npm:@supabase/supabase-js@2'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function antwort(daten: unknown, status = 200) {
  return new Response(JSON.stringify(daten), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function publicKey(): string {
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (anon) return anon
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}')
    return keys['default'] ?? ''
  } catch { return '' }
}

// Client im Namen des aufrufenden Nutzers (Zugriffsregeln gelten)
export async function nutzerClient(req: Request) {
  const auth = req.headers.get('Authorization') ?? ''
  const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', publicKey(), { global: { headers: { Authorization: auth } } })
  const token = auth.replace(/^Bearer\s+/i, '')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data?.user) return { sb, user: null }
  return { sb, user: data.user }
}

// Kontingent prüfen und buchen (max. 20 pro 24 h und Art)
export async function kontingent(sb: ReturnType<typeof createClient>, art: 'foto' | 'link') {
  const { data, error } = await sb.rpc('ki_kontingent_buchen', { a: art, max_pro_tag: 20 })
  if (error) throw new Error('kontingent: ' + error.message)
  return data === true
}

export function zeilen(x: unknown): string[] {
  if (!x) return []
  if (typeof x === 'string') return x.split(/\n+/).map((s) => s.trim()).filter(Boolean)
  if (Array.isArray(x)) return x.flatMap((e) => zeilen(e))
  if (typeof x === 'object') {
    const o = x as Record<string, unknown>
    if (o.itemListElement) return zeilen(o.itemListElement)
    if (typeof o.text === 'string') return [o.text.trim()]
    if (typeof o.name === 'string') return [o.name.trim()]
  }
  return []
}
