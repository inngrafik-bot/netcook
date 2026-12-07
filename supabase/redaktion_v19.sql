-- v19 (angewendet als Migration beitraege_redaktion_entwurf)
-- Entwürfe (nur Autor:in und Admins sehen sie), Redaktionsbeiträge "Netcook Küche", Allergene A–R
alter table public.beitraege add column entwurf boolean not null default false;
alter table public.beitraege add column redaktion boolean not null default false;
alter table public.beitraege add column allergene text[] not null default '{}'
  check (allergene <@ array['A','B','C','D','E','F','G','H','L','M','N','O','P','R']);
-- Trigger intern.beitrag_redaktion_schuetzen: nur Admins dürfen redaktion setzen
drop policy "Beiträge lesen" on public.beitraege;
create policy "Beiträge lesen" on public.beitraege for select to authenticated using (
  autor = (select auth.uid()) or intern.ist_admin((select auth.uid()))
  or (not entwurf and intern.meldungen_anzahl(id) < 3));
