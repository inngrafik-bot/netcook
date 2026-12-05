-- NETCOOK · Version 3: Rezepte und Ideen veröffentlichen, Volltextsuche, Meldungen

create table if not exists public.beitraege (
  id           uuid primary key default gen_random_uuid(),
  autor        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  art          text not null check (art in ('rezept','idee')),
  titel        text not null check (char_length(btrim(titel)) between 3 and 120),
  text         text not null default '' check (char_length(text) <= 4000),
  zutaten      text not null default '' check (char_length(zutaten) <= 3000),
  zubereitung  text not null default '' check (char_length(zubereitung) <= 6000),
  portionen    int check (portionen between 1 and 500),
  tags         text[] not null default '{}' check (cardinality(tags) <= 12),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  suche        tsvector
);

create index if not exists beitraege_created_idx on public.beitraege (created_at desc);
create index if not exists beitraege_autor_idx on public.beitraege (autor);
create index if not exists beitraege_suche_idx on public.beitraege using gin (suche);

-- Suchtext pflegen (deutsch, Titel und Stichwörter zählen mehr)
create or replace function public.beitraege_suche_setzen()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.suche :=
    setweight(to_tsvector('pg_catalog.german', coalesce(new.titel, '')), 'A') ||
    setweight(to_tsvector('pg_catalog.german', coalesce(array_to_string(new.tags, ' '), '')), 'A') ||
    setweight(to_tsvector('pg_catalog.german', coalesce(new.zutaten, '')), 'B') ||
    setweight(to_tsvector('pg_catalog.german', coalesce(new.text, '') || ' ' || coalesce(new.zubereitung, '')), 'C');
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists beitraege_suche on public.beitraege;
create trigger beitraege_suche
  before insert or update on public.beitraege
  for each row execute function public.beitraege_suche_setzen();

-- Meldungen: jeder darf einen Beitrag einmal melden, lesen kann sie nur der Betreiber (Dashboard)
create table if not exists public.meldungen (
  id          uuid primary key default gen_random_uuid(),
  beitrag     uuid not null references public.beitraege(id) on delete cascade,
  melder      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  grund       text not null check (grund in ('urheberrecht','unangemessen','spam','falsch','sonstiges')),
  notiz       text not null default '' check (char_length(notiz) <= 500),
  created_at  timestamptz not null default now(),
  unique (beitrag, melder)
);
create index if not exists meldungen_beitrag_idx on public.meldungen (beitrag);
create index if not exists meldungen_melder_idx on public.meldungen (melder);

-- Zählt Meldungen, ohne Nutzern Lesezugriff auf die Tabelle zu geben.
-- Liegt im Schema intern, das nicht über die API erreichbar ist.
create schema if not exists intern;
revoke all on schema intern from public, anon;
grant usage on schema intern to authenticated;
create or replace function intern.meldungen_anzahl(b uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.meldungen m where m.beitrag = b
$$;
revoke execute on function intern.meldungen_anzahl(uuid) from public, anon;
grant execute on function intern.meldungen_anzahl(uuid) to authenticated;

alter table public.beitraege enable row level security;
alter table public.meldungen enable row level security;

drop policy if exists "Beiträge lesen" on public.beitraege;
create policy "Beiträge lesen" on public.beitraege
  for select to authenticated
  using (autor = (select auth.uid()) or intern.meldungen_anzahl(id) < 3);

drop policy if exists "Eigene Beiträge anlegen" on public.beitraege;
create policy "Eigene Beiträge anlegen" on public.beitraege
  for insert to authenticated
  with check (autor = (select auth.uid()));

drop policy if exists "Eigene Beiträge ändern" on public.beitraege;
create policy "Eigene Beiträge ändern" on public.beitraege
  for update to authenticated
  using (autor = (select auth.uid()))
  with check (autor = (select auth.uid()));

drop policy if exists "Eigene Beiträge löschen" on public.beitraege;
create policy "Eigene Beiträge löschen" on public.beitraege
  for delete to authenticated
  using (autor = (select auth.uid()));

drop policy if exists "Melden" on public.meldungen;
create policy "Melden" on public.meldungen
  for insert to authenticated
  with check (melder = (select auth.uid())
              and not exists (select 1 from public.beitraege b where b.id = beitrag and b.autor = (select auth.uid())));

revoke all on public.beitraege from anon;
revoke all on public.meldungen from anon;
revoke select, update, delete on public.meldungen from authenticated;

-- Version 5: Quelle für importierte Rezepte, Kontingent für KI-Import (siehe Migration ki_nutzung_public_rls)
alter table public.beitraege add column if not exists quelle text not null default ''
  check (quelle = '' or (char_length(quelle) <= 300 and quelle ~ '^(https?://|Foto: |Buch: )'));

-- Version 6: bis zu 6 Fotos pro Beitrag (Storage-Bucket beitragsbilder, Upload nur in eigenen Ordner)
alter table public.beitraege add column if not exists bilder text[] not null default '{}' check (cardinality(bilder) <= 6);
-- Bucket, Storage-Policies und Pfadprüfung: siehe Migrationen beitragsbilder_storage, beitragsbilder_pfadpruefung
