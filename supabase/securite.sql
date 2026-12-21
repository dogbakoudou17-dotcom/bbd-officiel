-- Renforcement de la sécurité et effacement automatique (audit du 21/12/2026).
-- À exécuter dans Supabase APRÈS supabase/schema.sql et supabase/back-office.sql (SQL Editor > New query > coller > Run).
-- Peut être relancé sans perte. Si l'un des deux autres fichiers est relancé un jour, relancer aussi celui-ci ensuite.
-- Le tableau affiché à la fin doit indiquer « OK » sur chaque ligne.

-- ---------------------------------------------------------------------------
-- 1. Équipe : seule une connexion par lien e-mail donne des droits
-- ---------------------------------------------------------------------------
-- Le site ne propose aucun mot de passe, mais l'API de Supabase en accepte. Un compte préparé par un inconnu avec
-- l'adresse d'un collaborateur et un mot de passe ne doit jamais ouvrir le back-office.
create or replace function public.session_par_lien() returns boolean
language sql stable set search_path = public as $$
  select not coalesce(auth.jwt() -> 'amr' @> '[{"method":"password"}]'::jsonb, false);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.session_par_lien() and (
    exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'))
    or exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif and role = 'admin'));
$$;

create or replace function public.a_droit(d text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.session_par_lien()
    and exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif and d = any(droits)));
$$;

create or replace function public.est_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.session_par_lien()
    and exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and actif));
$$;

drop policy if exists "équipe : lecture" on public.equipe;
create policy "équipe : lecture" on public.equipe
  for select using (public.is_admin() or (public.session_par_lien() and email = lower(auth.jwt() ->> 'email')));
drop policy if exists "parrain lit son code" on public.parrainages;
create policy "parrain lit son code" on public.parrainages
  for select using ((public.session_par_lien() and email = lower(auth.jwt() ->> 'email')) or public.a_droit('demandes'));

-- ---------------------------------------------------------------------------
-- 2. Demandes : impossible d'envoyer une demande au nom d'un autre client
-- ---------------------------------------------------------------------------
drop policy if exists "client crée sa demande" on public.requests;
create policy "client crée sa demande" on public.requests
  for insert with check (
    user_id = auth.uid() and lower(client_email) = lower(auth.jwt() ->> 'email')
    and public.est_valide() and status = 'recue'
    and amount_ttc is null and tracking is null and note is null and cagnotte_deduite is null
  );

-- ---------------------------------------------------------------------------
-- 3. Mesure de fréquentation : contenu contrôlé et volume plafonné
-- ---------------------------------------------------------------------------
-- Vrai seulement si les listes ont la forme attendue par l'écran Statistiques.
create or replace function public.visite_conforme(blocs jsonb, clics jsonb, actions jsonb) returns boolean
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(blocs) is distinct from 'array' or jsonb_typeof(clics) is distinct from 'array'
      or jsonb_typeof(actions) is distinct from 'array' then false
    else jsonb_array_length(blocs) <= 30 and jsonb_array_length(clics) <= 40 and jsonb_array_length(actions) <= 80
      and not exists (select 1 from jsonb_array_elements(blocs) x where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') > 80)
      and not exists (select 1 from jsonb_array_elements(clics) x
        where jsonb_typeof(x) <> 'array' or jsonb_typeof(x -> 0) is distinct from 'string' or jsonb_typeof(x -> 1) is distinct from 'string'
          or char_length(x ->> 0) > 80 or char_length(x ->> 1) > 200)
      and not exists (select 1 from jsonb_array_elements(actions) x
        where jsonb_typeof(x) <> 'array' or coalesce(x ->> 0, '') not in ('selection','demande','recherche')
          or jsonb_typeof(x -> 1) is distinct from 'string' or char_length(x ->> 1) > 100
          or coalesce(jsonb_typeof(x -> 2), 'number') <> 'number')
    end;
$$;

create or replace function public.mesurer(v jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare du_jour integer; de_la_visite integer;
begin
  if v is null or pg_column_size(v) > 10000 then return; end if;
  if not public.visite_conforme(v -> 'blocs', v -> 'clics', v -> 'actions') then return; end if;
  if coalesce(v ->> 'page', '') !~ '^/[a-z0-9/_.-]{0,150}$' then return; end if;
  if not exists (select 1 from public.visites where id = (v ->> 'id')::uuid) then
    -- Plafonds : 2 000 pages vues par jour, 150 par visite et 40 000 lignes en tout. Au-delà, la mesure s'arrête, jamais le site.
    select count(*), count(*) filter (where visite = (v ->> 'visite')::uuid) into du_jour, de_la_visite
      from public.visites where arrivee > now() - interval '1 day';
    if du_jour >= 2000 or de_la_visite >= 150 then return; end if;
    if (select reltuples from pg_class where oid = 'public.visites'::regclass) > 40000 then return; end if;
  end if;
  insert into public.visites (id, visite, page, titre, source, campagne, appareil, duree, profondeur, blocs, clics, actions)
  values ((v ->> 'id')::uuid, (v ->> 'visite')::uuid, v ->> 'page', left(v ->> 'titre', 160), left(v ->> 'source', 120),
    left(v ->> 'campagne', 60), case when v ->> 'appareil' in ('mobile','tablette','ordinateur') then v ->> 'appareil' end,
    least(greatest(coalesce((v ->> 'duree')::integer, 0), 0), 7200), least(greatest(coalesce((v ->> 'profondeur')::integer, 0), 0), 100),
    v -> 'blocs', v -> 'clics', v -> 'actions')
  on conflict (id) do update set duree = greatest(visites.duree, excluded.duree), profondeur = greatest(visites.profondeur, excluded.profondeur),
    blocs = excluded.blocs, clics = excluded.clics, actions = excluded.actions
    where visites.visite = excluded.visite and visites.arrivee > now() - interval '6 hours';
exception when invalid_text_representation or numeric_value_out_of_range or not_null_violation then return;
end $$;

-- Retire d'éventuelles visites mal formées déjà enregistrées.
delete from public.visites where not public.visite_conforme(blocs, clics, actions);

-- ---------------------------------------------------------------------------
-- 4. Contenus programmés : rien n'est lisible par le public avant sa date
-- ---------------------------------------------------------------------------
create or replace function public.contenu_publie() returns jsonb
language sql stable security definer set search_path = public as $$
  with p as (select * from public.publications order by id desc limit 1),
  jour as (select to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD') as j)
  select jsonb_build_object('id', p.id, 'le', p.created_at, 'contenu',
    (select coalesce(jsonb_agg(case
        when x ->> 'etat' <> 'en_ligne' then x - 'data'
        when x ->> 'type' = 'article' and coalesce(x -> 'data' ->> 'date', '') > jour.j then (x - 'data') || '{"etat":"masque"}'::jsonb
        when x ->> 'type' = 'reglage' and x ->> 'cle' = 'annonce' and coalesce(x -> 'data' ->> 'debut', '') > jour.j then (x - 'data') || '{"etat":"masque"}'::jsonb
        when x ->> 'type' = 'produit' and coalesce(x -> 'data' -> 'remise' ->> 'debut', '') > jour.j then x #- '{data,remise}'
        else x end), '[]'::jsonb) from jsonb_array_elements(p.contenu) x))
  from p, jour;
$$;

-- ---------------------------------------------------------------------------
-- 5. Effacement automatique, chaque nuit
-- ---------------------------------------------------------------------------
-- Statistiques : 13 mois. Demande sans suite : 3 ans après le dernier changement. Compte sans commande : 3 ans après la
-- dernière connexion. Commande : 10 ans (durée de conservation des pièces comptables).
create or replace function public.purger() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.visites where arrivee < now() - interval '13 months';
  delete from public.requests where status in ('recue','devis_envoye','annulee') and updated_at < now() - interval '3 years';
  delete from public.requests where updated_at < now() - interval '10 years';
  -- La fiche du professionnel (membres) est supprimée avec son compte.
  delete from auth.users u where coalesce(u.last_sign_in_at, u.created_at) < now() - interval '3 years'
    and not exists (select 1 from public.requests r where r.user_id = u.id)
    and not exists (select 1 from public.equipe e where e.email = lower(u.email))
    and not exists (select 1 from public.admins a where lower(a.email) = lower(u.email));
  delete from public.parrainages p where p.updated_at < now() - interval '3 years'
    and not exists (select 1 from auth.users u where lower(u.email) = p.email);
end $$;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('bbd-effacement', '15 3 * * *', 'select public.purger()');
exception when others then raise notice 'Effacement automatique non programmé : %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Droits d'accès : uniquement ce dont le site se sert
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
-- Une table ou une fonction ajoutée plus tard restera fermée tant qu'un droit n'est pas donné explicitement.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

grant select, insert, update, delete on public.equipe, public.contenus, public.parrainages, public.avantages to authenticated;
grant select on public.membres, public.requests, public.request_events, public.publications, public.visites to authenticated;
-- Le client ne choisit que le contenu de sa demande ; adresse, référence, date et statut sont fixés par la base.
grant insert (nom, structure, profil, telephone, site) on public.membres to authenticated;
grant insert (profil, famille, objet, produit, version, coloris, quantite, structure, message, utiliser_cagnotte) on public.requests to authenticated;
-- L'équipe ne modifie que les réponses de BBD (les règles ci-dessus vérifient le droit « demandes »).
grant update (statut, note, remise_pro) on public.membres to authenticated;
grant update (status, amount_ttc, tracking, note, cagnotte_deduite) on public.requests to authenticated;

grant execute on function public.session_par_lien(), public.is_admin(), public.a_droit(text), public.est_equipe(), public.est_valide(),
  public.mon_acces(), public.peut_modifier(text), public.publier(text), public.restaurer(bigint) to authenticated;
grant execute on function public.contenu_publie(), public.mesurer(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Contrôle : chaque ligne doit indiquer « OK »
-- ---------------------------------------------------------------------------
select controle, case when bon then 'OK' else 'À VÉRIFIER' end as resultat from (values
  (1, 'Protection active sur toutes les tables', not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity)),
  (2, 'Tables fermées aux visiteurs', not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE'))),
  (3, 'Adresse du client fixée par la base', not has_column_privilege('authenticated', 'public.requests', 'client_email', 'INSERT')),
  (4, 'Statistiques contrôlées', not public.visite_conforme('[]', '[1]', '[null]')),
  (5, 'Effacement des anciens comptes possible', has_table_privilege(current_user, 'auth.users', 'DELETE')),
  (6, 'Effacement automatique programmé', to_regclass('cron.job') is not null),
  (7, 'Au moins un administrateur', exists (select 1 from public.equipe where role = 'admin' and actif) or exists (select 1 from public.admins))
) c(n, controle, bon) order by n;
