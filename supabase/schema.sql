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
