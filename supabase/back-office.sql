-- Back-office BBD Officiel (/admin/) et avantages de l'espace pro.
-- À exécuter dans Supabase APRÈS supabase/schema.sql (SQL Editor > New query > coller > Run).
-- Peut être relancé sans perte. Si schema.sql est relancé un jour, relancer aussi ce fichier ensuite.

-- ---------------------------------------------------------------------------
-- Équipe : qui entre dans le back-office, et avec quels droits
-- ---------------------------------------------------------------------------
-- role « admin » : accès à tout, y compris l'équipe. role « utilisateur » : uniquement les droits cochés.
-- Un professionnel de l'espace pro n'est jamais dans cette table : les deux espaces sont indépendants.
create table if not exists public.equipe (
  email       text primary key check (email = lower(email) and char_length(email) between 5 and 200),
  nom         text not null default '' check (char_length(nom) <= 120),
  role        text not null default 'utilisateur' check (role in ('admin','utilisateur')),
  droits      text[] not null default '{}'
              check (droits <@ array['demandes','produits','visuels','textes','articles','statistiques','reglages','publier']),
  actif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.equipe enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'))
      or exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif and role = 'admin');
$$;

create or replace function public.a_droit(d text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif and d = any(droits));
$$;

create or replace function public.est_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif);
$$;

-- Ce que la personne connectée peut faire (null : elle ne fait pas partie de l'équipe).
create or replace function public.mon_acces() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.est_equipe() then jsonb_build_object(
    'admin', public.is_admin(),
    'nom', coalesce((select nom from public.equipe where email = lower(auth.jwt() ->> 'email')), ''),
    'droits', coalesce((select to_jsonb(droits) from public.equipe where email = lower(auth.jwt() ->> 'email')), '[]'::jsonb)
  ) end;
$$;

drop policy if exists "équipe : lecture" on public.equipe;
create policy "équipe : lecture" on public.equipe
  for select using (public.is_admin() or email = lower(auth.jwt() ->> 'email'));
drop policy if exists "équipe : gestion par un admin" on public.equipe;
create policy "équipe : gestion par un admin" on public.equipe
  for all using (public.is_admin()) with check (public.is_admin());

-- Un administrateur ne peut ni se retirer lui-même, ni laisser le site sans administrateur.
create or replace function public.protege_equipe() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and old.actif then
    if tg_op = 'DELETE' or new.role <> 'admin' or not new.actif or new.email <> old.email then
      if old.email = lower(auth.jwt() ->> 'email') then
        raise exception 'Vous ne pouvez pas retirer votre propre accès administrateur.';
      end if;
      if not exists (select 1 from public.equipe where role = 'admin' and actif and email <> old.email)
         and not exists (select 1 from public.admins) then
        raise exception 'Il faut garder au moins un administrateur.';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists equipe_protege on public.equipe;
create trigger equipe_protege before update or delete on public.equipe
  for each row execute function public.protege_equipe();

-- ---------------------------------------------------------------------------
-- Demandes, comptes professionnels et parrainage : ouverts aux collaborateurs qui ont le droit « demandes »
-- ---------------------------------------------------------------------------
drop policy if exists "membre lit sa fiche" on public.membres;
create policy "membre lit sa fiche" on public.membres
  for select using (user_id = auth.uid() or public.a_droit('demandes'));
drop policy if exists "admin valide les accès" on public.membres;
create policy "admin valide les accès" on public.membres
  for update using (public.a_droit('demandes')) with check (public.a_droit('demandes'));
drop policy if exists "client lit ses demandes" on public.requests;
create policy "client lit ses demandes" on public.requests
  for select using (user_id = auth.uid() or public.a_droit('demandes'));
drop policy if exists "admin met à jour" on public.requests;
create policy "admin met à jour" on public.requests
  for update using (public.a_droit('demandes')) with check (public.a_droit('demandes'));
drop policy if exists "lecture historique" on public.request_events;
create policy "lecture historique" on public.request_events
  for select using (exists (
    select 1 from public.requests r
    where r.id = request_id and (r.user_id = auth.uid() or public.a_droit('demandes'))
  ));
drop policy if exists "parrain lit son code" on public.parrainages;
create policy "parrain lit son code" on public.parrainages
  for select using (email = lower(auth.jwt() ->> 'email') or public.a_droit('demandes'));
drop policy if exists "admin gère les codes" on public.parrainages;
create policy "admin gère les codes" on public.parrainages
  for all using (public.a_droit('demandes')) with check (public.a_droit('demandes'));

-- ---------------------------------------------------------------------------
-- Avantages de l'espace pro, décidés par BBD
-- ---------------------------------------------------------------------------
-- Remise personnelle d'un professionnel (en %), prise en compte par ses calculateurs.
alter table public.membres add column if not exists remise_pro numeric(5,2) not null default 0
  check (remise_pro >= 0 and remise_pro <= 90);
-- Elle ne peut pas être choisie par le professionnel lui-même lors de sa demande d'accès.
drop policy if exists "membre demande l'accès" on public.membres;
create policy "membre demande l'accès" on public.membres
  for insert with check (user_id = auth.uid() and statut = 'en_attente' and note is null and remise_pro = 0
    and email = lower(auth.jwt() ->> 'email'));

create table if not exists public.avantages (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null check (char_length(titre) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  code        text check (char_length(code) <= 40),
  profil      text check (profil in ('eleveur','club','organisateur','partenaire','autre')), -- vide : tous les professionnels
  debut       date,
  fin         date,
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.avantages enable row level security;
drop policy if exists "avantages : professionnels validés" on public.avantages;
create policy "avantages : professionnels validés" on public.avantages
  for select using (public.a_droit('demandes') or (
    actif and (debut is null or debut <= current_date) and (fin is null or fin >= current_date)
    and exists (select 1 from public.membres m where m.user_id = auth.uid() and m.statut = 'valide'
      and (avantages.profil is null or avantages.profil = m.profil))));
drop policy if exists "avantages : gestion par l'équipe" on public.avantages;
create policy "avantages : gestion par l'équipe" on public.avantages
  for all using (public.a_droit('demandes')) with check (public.a_droit('demandes'));

-- ---------------------------------------------------------------------------
-- Contenus du site
-- ---------------------------------------------------------------------------
-- Une ligne par élément modifié : fiche produit, rayon, visuel, texte, article, réglage…
-- Rien ne change sur le site public avant une publication.
create table if not exists public.contenus (
  type        text not null check (type in ('produit','rayon','catalogue','formule','visuel','texte','meta','article','reglage')),
  cle         text not null check (char_length(cle) between 1 and 300),
  data        jsonb not null default '{}' check (pg_column_size(data) < 200000),
  etat        text not null default 'en_ligne' check (etat in ('en_ligne','masque','supprime')),
  ordre       integer,
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (type, cle)
);
alter table public.contenus enable row level security;

create or replace function public.peut_modifier(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.a_droit(case
    when t in ('produit','rayon','catalogue','formule') then 'produits'
    when t = 'visuel' then 'visuels'
    when t in ('texte','meta') then 'textes'
    when t = 'article' then 'articles'
    else 'reglages' end);
$$;

drop policy if exists "équipe lit les contenus" on public.contenus;
create policy "équipe lit les contenus" on public.contenus for select using (public.est_equipe());
drop policy if exists "ajout selon les droits" on public.contenus;
create policy "ajout selon les droits" on public.contenus for insert with check (public.peut_modifier(type));
drop policy if exists "modification selon les droits" on public.contenus;
create policy "modification selon les droits" on public.contenus
  for update using (public.peut_modifier(type)) with check (public.peut_modifier(type));
drop policy if exists "retrait selon les droits" on public.contenus;
create policy "retrait selon les droits" on public.contenus for delete using (public.peut_modifier(type));

create or replace function public.signe_contenu() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := lower(auth.jwt() ->> 'email');
  return new;
end $$;
drop trigger if exists contenus_signe on public.contenus;
create trigger contenus_signe before insert or update on public.contenus
  for each row execute function public.signe_contenu();

-- Publications : copie complète des contenus à un instant donné (retour en arrière possible).
create table if not exists public.publications (
  id          bigserial primary key,
  contenu     jsonb not null,
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  created_by  text
);
alter table public.publications enable row level security;
drop policy if exists "équipe lit les publications" on public.publications;
create policy "équipe lit les publications" on public.publications for select using (public.est_equipe());

create or replace function public.publier(note text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare nouveau bigint;
begin
  if not public.a_droit('publier') then raise exception 'Vous n’avez pas le droit de publier.'; end if;
  insert into public.publications (contenu, note, created_by)
  select coalesce(jsonb_agg(jsonb_build_object('type', c.type, 'cle', c.cle, 'data', c.data, 'etat', c.etat, 'ordre', c.ordre) order by c.type, c.cle), '[]'::jsonb),
         left(publier.note, 300), lower(auth.jwt() ->> 'email')
  from public.contenus c
  returning id into nouveau;
  -- Les 60 dernières publications sont conservées.
  delete from public.publications where id <= nouveau - 60;
  return nouveau;
end $$;

-- Reprend les contenus d'une ancienne publication (il reste à publier pour les remettre en ligne).
create or replace function public.restaurer(version bigint) returns void
language plpgsql security definer set search_path = public as $$
declare ancien jsonb;
begin
  if not public.is_admin() then raise exception 'Seul un administrateur peut revenir en arrière.'; end if;
  select contenu into ancien from public.publications where id = version;
  if ancien is null then raise exception 'Publication introuvable.'; end if;
  delete from public.contenus where true;
  insert into public.contenus (type, cle, data, etat, ordre)
  select x ->> 'type', x ->> 'cle', x -> 'data', x ->> 'etat', (x ->> 'ordre')::integer from jsonb_array_elements(ancien) x;
end $$;

-- Lue par la génération du site avec la clé publique. Le contenu des éléments masqués n'est jamais transmis.
create or replace function public.contenu_publie() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'le', p.created_at, 'contenu',
    (select coalesce(jsonb_agg(case when x ->> 'etat' = 'en_ligne' then x else x - 'data' end), '[]'::jsonb) from jsonb_array_elements(p.contenu) x))
  from public.publications p order by p.id desc limit 1;
$$;

-- Photos déposées dans le back-office.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medias', 'medias', true, 8388608, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = true, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "médias : lecture équipe" on storage.objects;
create policy "médias : lecture équipe" on storage.objects for select using (bucket_id = 'medias' and public.est_equipe());
drop policy if exists "médias : dépôt" on storage.objects;
create policy "médias : dépôt" on storage.objects for insert with check (
  bucket_id = 'medias' and (public.a_droit('visuels') or public.a_droit('produits') or public.a_droit('articles')));

-- ---------------------------------------------------------------------------
-- Mesure du trafic : sans cookie publicitaire, sans adresse IP, sans nom ni e-mail
-- ---------------------------------------------------------------------------
create table if not exists public.visites (
  id          uuid primary key,
  visite      uuid not null,                    -- identifiant au hasard, effacé à la fermeture de l'onglet
  page        text not null,
  titre       text,
  source      text,                             -- site de provenance (nom de domaine seulement)
  campagne    text,                             -- repère du QR code ou du lien
  appareil    text,
  arrivee     timestamptz not null default now(),
  duree       integer not null default 0,       -- secondes réellement passées sur la page
  profondeur  integer not null default 0,       -- pourcentage de la page parcouru
  blocs       jsonb not null default '[]',      -- parties de la page vues, dans l'ordre
  clics       jsonb not null default '[]',
  actions     jsonb not null default '[]'       -- ajout à la sélection, demande envoyée, recherche
);
create index if not exists visites_date_idx on public.visites (arrivee);
alter table public.visites enable row level security;
drop policy if exists "statistiques selon les droits" on public.visites;
create policy "statistiques selon les droits" on public.visites for select using (public.a_droit('statistiques'));

create or replace function public.mesurer(v jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if v is null or pg_column_size(v) > 12000 then return; end if;
  if jsonb_typeof(v -> 'blocs') is distinct from 'array' or jsonb_typeof(v -> 'clics') is distinct from 'array'
     or jsonb_typeof(v -> 'actions') is distinct from 'array' then return; end if;
  if coalesce(v ->> 'page', '') !~ '^/[a-z0-9/_.-]{0,150}$' then return; end if;
  insert into public.visites (id, visite, page, titre, source, campagne, appareil, duree, profondeur, blocs, clics, actions)
  values ((v ->> 'id')::uuid, (v ->> 'visite')::uuid, v ->> 'page', left(v ->> 'titre', 160), left(v ->> 'source', 120),
    left(v ->> 'campagne', 60), case when v ->> 'appareil' in ('mobile','tablette','ordinateur') then v ->> 'appareil' end,
    least(greatest(coalesce((v ->> 'duree')::integer, 0), 0), 7200), least(greatest(coalesce((v ->> 'profondeur')::integer, 0), 0), 100),
    v -> 'blocs', v -> 'clics', v -> 'actions')
  on conflict (id) do update set duree = greatest(visites.duree, excluded.duree), profondeur = greatest(visites.profondeur, excluded.profondeur),
    blocs = excluded.blocs, clics = excluded.clics, actions = excluded.actions
    where visites.visite = excluded.visite and visites.arrivee > now() - interval '6 hours';
  -- Conservation : 13 mois au plus.
  if random() < 0.01 then delete from public.visites where arrivee < now() - interval '13 months'; end if;
exception when invalid_text_representation or numeric_value_out_of_range or not_null_violation then return;
end $$;

-- ---------------------------------------------------------------------------
-- Droits d'accès explicites (les règles ci-dessus décident ensuite, ligne par ligne)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.equipe, public.contenus, public.parrainages, public.avantages to authenticated;
grant select, insert, update on public.membres, public.requests to authenticated;
grant select on public.request_events, public.publications, public.visites to authenticated;
revoke execute on function public.publier(text), public.restaurer(bigint) from public, anon;
grant execute on function public.publier(text), public.restaurer(bigint), public.mon_acces(), public.a_droit(text), public.is_admin(), public.est_valide() to authenticated;
grant execute on function public.contenu_publie(), public.mesurer(jsonb) to anon, authenticated;

-- DERNIÈRE ÉTAPE : remplacer l'adresse ci-dessous par celle du premier administrateur, retirer les deux tirets, puis exécuter.
-- Les autres collaborateurs s'ajoutent ensuite depuis le back-office, rubrique « Équipe ».
-- insert into public.equipe (email, nom, role) values ('adresse-admin@exemple.fr', 'Prénom', 'admin') on conflict (email) do update set role = 'admin', actif = true;
