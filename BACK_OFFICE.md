# Back-office BBD Officiel

Deux espaces séparés, avec deux connexions indépendantes :

| Espace | Adresse | Pour qui |
| --- | --- | --- |
| **Back-office** | `/admin/` (absent des menus, non indexé) | Les collaborateurs de BBD, ajoutés un par un par un administrateur |
| **Espace professionnel** | `/espace-pro/` | Les professionnels qui créent un compte et que BBD valide |

Un compte professionnel n'ouvre jamais le back-office. Un collaborateur n'est pas un client.

## Essayer sans rien brancher : l'atelier

```sh
npm run atelier
```

Ouvrir ensuite http://127.0.0.1:4180/atelier/ et choisir un compte fictif. Tout fonctionne sur cet ordinateur, avec des données inventées, sans toucher au site en ligne. Les données sont rangées dans `.atelier/` (hors dépôt). Pour repartir de zéro : `npm run atelier -- --neuf`. Après l'atelier, relancer `npm run build` pour retrouver l'aperçu normal.

L'atelier imite la base de données : il ne remplace pas les essais à faire sur la vraie base.

## Ce que l'on peut faire

| Rubrique | Contenu |
| --- | --- |
| Demandes de devis | Étape, montant, suivi du colis, message au client |
| Professionnels | Valider ou refuser un compte, fixer une remise personnelle |
| Avantages pros | Offres visibles dans l'espace professionnel |
| Parrainage | Codes et cagnottes |
| Produits | Ajouter, dupliquer, modifier, masquer, supprimer ; photos, tailles, coloris, lots, prix TTC (HT calculé), remise datée ; remise sur plusieurs produits à la fois |
| Catalogues et rayons, Formules | Noms, ordre, contenu |
| Visuels | Choisir une page, puis glisser une photo sur celle à remplacer, dans la liste ou directement sur la page |
| Textes | Modifier les textes page par page, avec l'aperçu à côté |
| Articles | Rubrique « Actualités » : texte, photos, produits, date. Elle apparaît sur le site dès le premier article en ligne |
| Réglages | Bandeau d'annonce et coordonnées |
| Statistiques | Pages ouvertes, boutons cliqués, endroit où les visiteurs s'arrêtent, temps passé, provenance, recherches |
| Publications | Historique et retour à une version précédente |
| Équipe et accès | Administrateur (tout) ou utilisateur (seulement les accès cochés) |

**Enregistrer n'est pas publier.** Les changements s'accumulent, puis le bouton « Publier » les met en ligne ensemble, en une à deux minutes environ. Les remises, annonces et articles datés démarrent et s'arrêtent seuls, dans la nuit.

Restent modifiables uniquement dans le code : la structure des pages, le logo et les textes légaux.

## Statistiques et vie privée

Mesure maison, sans cookie, sans adresse IP enregistrée, sans service extérieur. Un numéro tiré au hasard disparaît à la fermeture de l'onglet. Les visites des collaborateurs connectés ne sont pas comptées. Le visiteur peut refuser depuis la page Confidentialité ; le refus agit aussitôt. Conservation : 13 mois.

Effacement automatique chaque nuit (`purger()` dans `supabase/securite.sql`) : statistiques après 13 mois, demandes sans suite après 3 ans, comptes sans commande après 3 ans sans connexion, commandes après 10 ans. La base ne couvre ni les e-mails reçus ni les formulaires gardés par Netlify : les effacer à la main selon les mêmes durées.

La mesure s’arrête d’elle-même à 2 000 pages vues par jour, pour protéger la base. Relever ce plafond dans `mesurer()` si le trafic réel s’en approche.

## Mise en service (une seule fois)

1. **Base de données.** Suivre les étapes 1 à 4 de `ESPACE_PRO.md` (projet Supabase, région Europe). Exécuter `supabase/schema.sql`, **puis** `supabase/back-office.sql`, **puis** `supabase/securite.sql` (après l’étape 2). Le tableau affiché à la fin doit indiquer « OK » partout. Si l’un des deux premiers fichiers est relancé, relancer aussi `securite.sql`.
2. **Premier administrateur.** Dans *SQL Editor*, exécuter la dernière ligne de `supabase/back-office.sql`, sans les deux tirets, avec la bonne adresse e-mail. Ne pas enregistrer cette adresse dans le dépôt, qui est public.
3. **Connexion.** Dans *Authentication* > *URL Configuration* > *Redirect URLs*, ajouter `https://bbd-officiel.netlify.app/admin/` en plus de `/espace-pro/`.
4. **Bouton Publier.** Dans Netlify : *Build & deploy* > *Build hooks* > *Add build hook* (branche `main`). Copier l'adresse obtenue ; elle est secrète.
5. **Variables Netlify** (*Environment variables*) :
   - `SUPABASE_URL` et `SUPABASE_ANON_KEY` (clé publique, **jamais** `service_role`) ;
   - `BUILD_HOOK_URL` : l'adresse de l'étape 4.
6. **Relancer** *Deploys* > *Trigger deploy*, puis ouvrir `/admin/`.

## À vérifier sur la vraie base

- réception du lien de connexion, pour un administrateur, un utilisateur et un professionnel ;
- dépôt d'une photo et bouton « Publier » ;
- un utilisateur limité ne voit que ses rubriques ;
- une visite apparaît dans les statistiques ;
- un envoi d'e-mails propre (SMTP) avant l'ouverture : celui de Supabase est limité aux essais.

## Fichiers

`assets/admin*.js|css` (écrans), `assets/mesure.js` (visites), `assets/pro.js` (calculateurs et avantages), `contenu.mjs` (applique les contenus publiés au moment de fabriquer le site), `supabase/back-office.sql` (tables et droits, contrôlés par la base), `netlify/functions/` (publication et passage de nuit), `atelier.mjs` (essais).
