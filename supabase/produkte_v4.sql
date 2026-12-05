-- NETCOOK · Version 4: Produktkatalog der Lieferanten (Preise nur auf Anfrage)

create table if not exists public.produkte (
  id              uuid primary key default gen_random_uuid(),
  lieferant       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 2 and 120),
  kategorie       text not null default 'sonstiges' check (kategorie in
                    ('gemuese','obst','kraeuter','fleisch','wild','fisch','milch','getreide','gewuerze','oele','getraenke','sonstiges')),
  einheit         text not null default '' check (char_length(einheit) <= 30),
  mindestmenge    text not null default '' check (char_length(mindestmenge) <= 40),
  lieferzeit_tage int check (lieferzeit_tage between 0 and 60),
  liefertage      text not null default '' check (char_length(liefertage) <= 60),
  herkunft        text not null default '' check (char_length(herkunft) <= 80),
  bio             boolean not null default false,
  verfuegbar      boolean not null default true,
  notiz           text not null default '' check (char_length(notiz) <= 300),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  suche           tsvector
);

create index if not exists produkte_lieferant_idx on public.produkte (lieferant);
create index if not exists produkte_suche_idx on public.produkte using gin (suche);
create index if not exists produkte_updated_idx on public.produkte (updated_at desc);

create or replace function public.produkte_suche_setzen()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.suche :=
    setweight(to_tsvector('pg_catalog.german', coalesce(new.name, '')), 'A') ||
    setweight(to_tsvector('pg_catalog.german', coalesce(new.herkunft, '') || ' ' || coalesce(new.notiz, '')), 'C');
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists produkte_suche on public.produkte;
create trigger produkte_suche
  before insert or update on public.produkte
  for each row execute function public.produkte_suche_setzen();

-- Nur Konten mit Rolle "lieferant" dürfen Produkte führen
create or replace function intern.ist_lieferant(u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = u and p.rolle = 'lieferant')
$$;
revoke execute on function intern.ist_lieferant(uuid) from public, anon;
grant execute on function intern.ist_lieferant(uuid) to authenticated;

alter table public.produkte enable row level security;

drop policy if exists "Produkte lesen" on public.produkte;
create policy "Produkte lesen" on public.produkte
  for select to authenticated
  using (lieferant = (select auth.uid())
         or (verfuegbar and exists (select 1 from public.profiles p where p.id = lieferant and p.sichtbar)));

drop policy if exists "Eigene Produkte anlegen" on public.produkte;
create policy "Eigene Produkte anlegen" on public.produkte
  for insert to authenticated
  with check (lieferant = (select auth.uid()) and intern.ist_lieferant((select auth.uid())));

drop policy if exists "Eigene Produkte ändern" on public.produkte;
create policy "Eigene Produkte ändern" on public.produkte
  for update to authenticated
  using (lieferant = (select auth.uid()))
  with check (lieferant = (select auth.uid()) and intern.ist_lieferant((select auth.uid())));

drop policy if exists "Eigene Produkte löschen" on public.produkte;
create policy "Eigene Produkte löschen" on public.produkte
  for delete to authenticated
  using (lieferant = (select auth.uid()));

revoke all on public.produkte from anon;
