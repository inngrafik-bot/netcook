-- NETCOOK · Supabase-Schema (Version 1: Login + Koch-Profile)
-- Ausführen im Supabase-Dashboard: SQL Editor → New query → einfügen → Run.
-- Kann gefahrlos mehrfach ausgeführt werden.

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 80),
  betrieb     text not null default '' check (char_length(betrieb) <= 120),
  position    text not null default '' check (char_length(position) <= 80),
  ort         text not null default '' check (char_length(ort) <= 80),
  kueche      text not null default '' check (char_length(kueche) <= 120),
  tags        text[] not null default '{}' check (cardinality(tags) <= 12),
  bio         text not null default '' check (char_length(bio) <= 600),
  sichtbar    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on column public.profiles.sichtbar is
  'Nur wenn true, ist das Profil für andere angemeldete Nutzer im Netzwerk sichtbar.';

-- updated_at automatisch setzen
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Beim Registrieren automatisch ein leeres, unsichtbares Profil anlegen
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Zugriffsregeln (Row Level Security)
alter table public.profiles enable row level security;

drop policy if exists "Profile lesen" on public.profiles;
create policy "Profile lesen" on public.profiles
  for select to authenticated
  using (sichtbar or id = (select auth.uid()));

drop policy if exists "Eigenes Profil anlegen" on public.profiles;
create policy "Eigenes Profil anlegen" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "Eigenes Profil ändern" on public.profiles;
create policy "Eigenes Profil ändern" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Eigenes Profil löschen" on public.profiles;
create policy "Eigenes Profil löschen" on public.profiles
  for delete to authenticated
  using (id = (select auth.uid()));

-- Nicht angemeldete Besucher sehen keine Profile.
revoke all on public.profiles from anon;

-- Version 2: Rollen Koch/Lieferant, Land, Kontakt, Lieferantenangaben
alter table public.profiles
  add column if not exists rolle text not null default 'koch' check (rolle in ('koch','lieferant')),
  add column if not exists land text not null default 'AT' check (land in ('AT','DE','CH')),
  add column if not exists whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists website text not null default '' check (website = '' or (website ~ '^https://' and char_length(website) <= 200)),
  add column if not exists liefergebiet text not null default '' check (char_length(liefergebiet) <= 160),
  add column if not exists sortiment text not null default '' check (char_length(sortiment) <= 300),
  add column if not exists zertifikate text[] not null default '{}' check (cardinality(zertifikate) <= 10);

create index if not exists profiles_sichtbar_rolle_idx on public.profiles (rolle, updated_at desc) where sichtbar;
