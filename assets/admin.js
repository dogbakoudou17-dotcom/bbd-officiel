// Back-office BBD Officiel : écrans. Chaque écran est proposé selon les droits ; la base applique les mêmes règles.
(()=>{
const A=window.bbdAdmin,{api,rpc,el,ico,bouton,note,champ,texte,nombre,zone,choix,coche,dialogue,confirmer,euro,jour,moment,slug,pluriel,image,envoyerPhoto,depot,noeuds}=A;
const racine=document.querySelector('#admin'),porte=document.querySelector('[data-porte]');
if(!A.pret)return;
const DROITS=[['demandes','Demandes et professionnels','Voir les devis, valider les comptes pros, gérer remises, avantages et parrainage'],['produits','Produits','Fiches, prix, remises, rayons et formules'],['visuels','Visuels','Remplacer les photos du site'],['textes','Textes','Modifier les textes et les titres des pages'],['articles','Articles','Écrire et modifier les actualités'],['statistiques','Statistiques','Consulter le trafic du site'],['reglages','Réglages','Coordonnées, TVA, bandeau d’annonce'],['publier','Publier','Mettre les modifications en ligne']];
const PROFILS={eleveur:'Éleveur',club:'Club',organisateur:'Organisateur',partenaire:'Partenaire',autre:'Autre structure'};
// Remplace le contenu d'un bloc en ignorant les éléments absents.
const mettre=(n,...k)=>n.replaceChildren(...k.flat(9).filter(x=>x!=null&&x!==false&&x!==0));
const copie=x=>JSON.parse(JSON.stringify(x??null));
const pareil=(a,b)=>JSON.stringify(trier(a))===JSON.stringify(trier(b));
const trier=x=>Array.isArray(x)?x.map(trier):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,trier(x[k])])):x;

// ---------------------------------------------------------------------------
// Contenus : données du dépôt + modifications enregistrées dans la base
// ---------------------------------------------------------------------------
let D=null,publies=new Map();const C=new Map(),cleDe=(t,c)=>t+'|'+c;
const BASES={produit:()=>D.depot.products,rayon:()=>D.depot.rayons,catalogue:()=>D.depot.families,formule:()=>D.depot.formulas};
async function charger(){
 const [d,rows,pubs]=await Promise.all([fetch('/admin/donnees.json',{cache:'no-store'}).then(r=>r.json()),toutLire('/rest/v1/contenus?select=*&order=type,cle'),api('/rest/v1/publications?select=id,contenu,created_at&order=id.desc&limit=1')]);
 D=d;C.clear();rows.forEach(x=>C.set(cleDe(x.type,x.cle),x));publies=new Map((pubs[0]?.contenu||[]).map(x=>[cleDe(x.type,x.cle),x]));A.dernierePublication=pubs[0]||null;
}
async function toutLire(path,max=60000){const out=[];for(let i=0;i<max;i+=1000){const r=await api(path+(path.includes('?')?'&':'?')+'limit=1000&offset='+i);out.push(...r);if(r.length<1000)break;}return out;}
A.toutLire=toutLire;
const enAttente=()=>{const out=[];for(const[k,x]of C){const p=publies.get(k);if(!p||p.etat!==x.etat||(p.ordre??null)!==(x.ordre??null)||!pareil(p.data,x.data))out.push({...x,nouveau:!p});}for(const[k,p]of publies)if(!C.has(k))out.push({...p,retire:true});return out;};
async function enregistrer(type,cle,data,{etat='en_ligne',ordre}={}){
 const avant=C.get(cleDe(type,cle)),corps={type,cle,data,etat,ordre:ordre===undefined?avant?.ordre??null:ordre};
 const r=await api('/rest/v1/contenus?on_conflict=type,cle',{method:'POST',prefer:'resolution=merge-duplicates,return=representation',body:corps});
 C.set(cleDe(type,cle),r?.[0]||corps);majPublier();
}
async function oublier(type,cle){await api('/rest/v1/contenus?type=eq.'+type+'&cle=eq.'+encodeURIComponent(cle),{method:'DELETE',prefer:'return=minimal'});C.delete(cleDe(type,cle));majPublier();}
// Liste complète d'un type (avec les éléments masqués), dans l'ordre du site.
function liste(type){
 const base=BASES[type]?.()||[],vus=new Set(base.map(x=>x.id)),out=[];
 base.forEach((x,i)=>{const c=C.get(cleDe(type,x.id));out.push({...(c&&Object.keys(c.data||{}).length?c.data:x),id:x.id,_etat:c?.etat||'en_ligne',_o:c?.ordre??i*10,_base:true,_modifie:Boolean(c)});});
 for(const c of C.values())if(c.type===type&&!vus.has(c.cle))out.push({...c.data,id:c.cle,_etat:c.etat,_o:c.ordre??1e6,_modifie:true});
 return out.filter(x=>x._etat!=='supprime').sort((a,b)=>a._o-b._o);
}
const nu=x=>Object.fromEntries(Object.entries(x).filter(([k])=>!k.startsWith('_')&&k!=='id'));
// Déplacer un élément : toute la liste reçoit un ordre explicite, une seule fois.
async function deplacer(type,rows,de,vers){if(vers<0||vers>=rows.length)return;const l=[...rows];l.splice(vers,0,l.splice(de,1)[0]);for(let i=0;i<l.length;i++){const x=l[i],o=i*10;if(x._o!==o)await enregistrer(type,x.id,nu(x),{etat:x._etat,ordre:o});}}
const rayonDe=p=>p.rayon||D.depot.rayons.find(r=>r.ids.includes(p.id))?.id||'';
A.produits=()=>liste('produit');

// ---------------------------------------------------------------------------
// Cadre : menu, en-tête, navigation
// ---------------------------------------------------------------------------
const ECRANS=[
 ['accueil','Tableau de bord','accueil',null],
 ['demandes','Demandes de devis','demandes','demandes','Vos clients'],['pros','Professionnels','pros','demandes'],['avantages','Avantages pros','cadeau','demandes'],['parrainage','Parrainage','equipe','demandes'],
 ['produits','Produits','produits','produits','Votre site'],['rayons','Catalogues et rayons','rayons','produits'],['formules','Formules','cadeau','produits'],['visuels','Visuels','visuels','visuels'],['textes','Textes','textes','textes'],['articles','Articles','articles','articles'],['reglages','Réglages','reglages','reglages'],
 ['stats','Statistiques','stats','statistiques','Suivi'],['publications','Publications','publier','publier'],['equipe','Équipe et accès','equipe','admin']
];
const autorise=d=>!d||(d==='admin'?A.acces.admin:A.peut(d));
let contenu,nonEnregistre=false;
A.modifie=v=>{nonEnregistre=v;};
addEventListener('beforeunload',e=>{if(nonEnregistre){e.preventDefault();e.returnValue='';}});
function majPublier(){
 const n=enAttente().length,b=document.querySelector('[data-publier]');if(!b)return;
 b.querySelector('span').textContent=n?`Publier (${n})`:'Site à jour';b.classList.toggle('b--clair',!n);b.disabled=!n;
 document.querySelector('[data-attente]').textContent=n?pluriel(n,'modification enregistrée, pas encore en ligne','modifications enregistrées, pas encore en ligne'):'Toutes les modifications sont en ligne.';
}
function cadre(){
 let groupe;
 const menu=el('nav',{class:'menu','aria-label':'Back-office'},ECRANS.filter(x=>autorise(x[3])).map(([id,t,i,,g])=>{const titre=g&&g!==groupe?el('p',{class:'menu-titre',text:g}):null;if(g)groupe=g;return [titre,el('a',{href:'#'+id,'data-ecran':id},ico(i),el('span',{text:t}),el('b',{class:'pastille',hidden:true,'data-pastille':id}))];}));
 contenu=el('main',{class:'contenu',id:'contenu',tabindex:'-1'});
 const ouvrir=bouton('',()=>{document.body.classList.toggle('menu-ouvert');},{cls:'b--nu b--menu',icone:'menu',titre:'Ouvrir le menu'});
 racine.replaceChildren(el('aside',{class:'cote'},el('a',{class:'marque',href:'#accueil'},el('img',{src:'/assets/favicon-192.png',alt:'',width:'36',height:'36'}),el('span',{},el('strong',{text:'BBD Officiel'}),el('small',{text:'Back-office'}))),menu,el('div',{class:'compte'},el('p',{text:A.acces.nom||A.email}),el('small',{text:A.acces.admin?'Administrateur':'Utilisateur'}),bouton('Me déconnecter',A.deconnexion,{cls:'b--nu'}))),
  el('div',{class:'zone'},el('header',{class:'haut'},ouvrir,el('p',{class:'attente','data-attente':true}),el('a',{class:'b b--clair',href:'/',target:'_blank',rel:'noopener'},ico('oeil'),el('span',{text:'Voir le site'})),A.peut('publier')&&(()=>{const b=bouton('Publier',publier,{icone:'publier'});b.dataset.publier='';return b;})()),contenu));
 if(!document.querySelector('[data-publier]'))majAttenteSeule();else majPublier();
 menu.addEventListener('click',()=>document.body.classList.remove('menu-ouvert'));
 document.querySelector('.zone').addEventListener('click',e=>{if(!e.target.closest('.b--menu'))document.body.classList.remove('menu-ouvert');});
}
function majAttenteSeule(){const n=enAttente().length;document.querySelector('[data-attente]').textContent=n?pluriel(n,'modification','modifications')+' en attente de publication par un responsable.':'';}
let derniere='';
async function aller(){
 const brut=location.hash.slice(1)||'accueil';if(brut===derniere)return;
 if(nonEnregistre&&!(await confirmer('Quitter sans enregistrer ?','Les changements de cette page ne sont pas enregistrés.','Quitter sans enregistrer'))){history.replaceState(null,'','#'+derniere);return;}
 nonEnregistre=false;derniere=brut;await afficher();
}
async function afficher(){
 const [id,...reste]=derniere.split('/').map(decodeURIComponent),e=ECRANS.find(x=>x[0]===id)||ECRANS[0];
 document.querySelectorAll('[data-ecran]').forEach(a=>a.dataset.ecran===e[0]?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 document.title=e[1]+' · Back-office BBD';contenu.className='contenu contenu--'+e[0];
 if(!autorise(e[3])){contenu.replaceChildren(el('h1',{text:'Accès réservé'}),el('p',{text:'Votre compte ne donne pas accès à cette rubrique. Demandez-la à un administrateur.'}));return;}
 contenu.replaceChildren(el('p',{class:'charge',text:'Chargement…'}));
 try{const n=await A.vues[e[0]](...reste);if(derniere.split('/')[0]===id||!derniere)contenu.replaceChildren(...[n].flat(Infinity).filter(Boolean));scrollTo(0,0);}
 catch(err){contenu.replaceChildren(el('h1',{text:e[1]}),el('p',{class:'alerte',text:err.message}));}
}
A.rafraichir=afficher;
const tete=(titre,aide,...actions)=>el('div',{class:'tete'},el('div',{},el('h1',{text:titre}),aide&&el('p',{text:aide})),actions.length>0&&el('div',{class:'tete-actions'},actions));
const vide=(t,...k)=>el('div',{class:'vide'},el('p',{text:t}),k);
const badge=(t,c='')=>el('span',{class:'badge '+c,text:t});
Object.assign(A,{tete,vide,badge});

// ---------------------------------------------------------------------------
// Publier
// ---------------------------------------------------------------------------
const TYPES={produit:'Produit',rayon:'Rayon',catalogue:'Catalogue',formule:'Formule',visuel:'Visuel',texte:'Texte',meta:'Titre de page',article:'Article',reglage:'Réglage'};
function nomDe(x){
 if(x.type==='visuel'){const [p,src]=x.cle.split('|');return (p==='*'?'Partout':nomPage(p))+' : '+src.split('/').pop();}
 if(x.type==='texte')return '« '+(D.inventaire.textes[x.cle]||x.data?.texte||'').replace(/\*/g,'').replace(/\n/g,' ').slice(0,70)+' »';
 if(x.type==='meta')return nomPage(x.cle);
 if(x.type==='reglage')return {entreprise:'Coordonnées et TVA',annonce:'Bandeau d’annonce'}[x.cle]||x.cle;
 return x.data?.name||x.data?.nom||x.data?.titre||BASES[x.type]?.().find(b=>b.id===x.cle)?.name||x.cle;
}
async function declencher(){
 const s=await A.session();
 const r=await fetch('/api/publier',{method:'POST',headers:{Authorization:'Bearer '+s.access_token}});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.message||'Vos modifications sont prêtes, mais la mise à jour du site n’a pas démarré. Vérifiez le réglage « BUILD_HOOK_URL » (guide BACK_OFFICE.md).');return j;
}
async function publier(){
 const l=enAttente();if(!l.length)return;
 const n=texte('',{maxlength:'300',placeholder:'Exemple : nouveaux tarifs de janvier'});
 const ok=await dialogue('Mettre en ligne '+pluriel(l.length,'modification'),[el('ul',{class:'resume'},l.slice(0,40).map(x=>el('li',{},badge(TYPES[x.type]),el('span',{text:nomDe(x)}),el('small',{text:x.retire?'retour à l’original':x.etat==='supprime'?'supprimé':x.etat==='masque'?'masqué':x.nouveau&&(x.type==='article'||(BASES[x.type]&&!BASES[x.type]().some(b=>b.id===x.cle)))?'nouveau':'modifié'})))),l.length>40&&el('p',{text:'et '+(l.length-40)+' autres.'}),champ('Note pour vous en souvenir (facultatif)',n)],f=>[bouton('Pas maintenant',()=>f(false),{cls:'b--clair'}),bouton('Publier',()=>f(true),{icone:'publier'})]);
 if(!ok)return;
 await rpc('publier',{note:n.value.trim()||null});
 let erreur;try{const r=await declencher();if(r.immediat){location.reload();return;}}catch(e){erreur=e;}
 await charger();majPublier();
 if(erreur)throw erreur;note('Publication lancée : le site est à jour dans deux à trois minutes.');
}
A.vues.publications=async()=>{
 const l=await api('/rest/v1/publications?select=id,note,created_at,created_by&order=id.desc&limit=60');
 return [tete('Publications','Chaque mise en ligne est gardée. Vous pouvez revenir à une version précédente.',bouton('Relancer la mise à jour du site',async()=>{const r=await declencher();note(r.immediat?'Site mis à jour.':'Mise à jour lancée : deux à trois minutes.');},{cls:'b--clair'})),
  l.length?el('div',{class:'lignes'},l.map((p,i)=>el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:p.note||'Publication n° '+p.id}),el('small',{text:moment(p.created_at)+(p.created_by?' · '+p.created_by:'')})),i?A.acces.admin&&bouton('Reprendre cette version',async()=>{if(!(await confirmer('Reprendre la version du '+moment(p.created_at)+' ?','Les contenus actuels du back-office sont remplacés par ceux de cette version. Les modifications faites depuis sont perdues, sauf si elles ont été publiées. Le site change seulement après « Publier ».','Reprendre cette version')))return;await rpc('restaurer',{version:p.id});await charger();majPublier();note('Version reprise. Vérifiez, puis publiez.');},{cls:'b--clair'}):badge('En ligne','badge--ok')))):vide('Aucune publication pour le moment. Le site affiche ses contenus d’origine.')];
};

// ---------------------------------------------------------------------------
// Tableau de bord
// ---------------------------------------------------------------------------
A.vues.accueil=async()=>{
 const tuiles=[],tuile=(v,t,h,alerte)=>el('a',{class:'tuile'+(alerte?' tuile--alerte':''),href:h},el('strong',{text:v}),el('span',{text:t}));
 if(A.peut('demandes')){const [r,m]=await Promise.all([api('/rest/v1/requests?select=id&status=eq.recue'),api('/rest/v1/membres?select=user_id&statut=eq.en_attente')]);tuiles.push(tuile(r.length,r.length>1?'nouvelles demandes de devis':'nouvelle demande de devis','#demandes',r.length),tuile(m.length,m.length>1?'comptes pros à valider':'compte pro à valider','#pros',m.length));}
 if(A.peut('statistiques')){const v=await toutLire('/rest/v1/visites?select=visite&arrivee=gte.'+new Date(Date.now()-7*864e5).toISOString());tuiles.push(tuile(new Set(v.map(x=>x.visite)).size.toLocaleString('fr-FR'),'visites ces 7 derniers jours','#stats'));}
 const n=enAttente().length;tuiles.push(tuile(n,n>1?'modifications à publier':'modification à publier',A.peut('publier')?'#publications':'#accueil'));
 const gestes=[['produits','#produits/nouveau','Ajouter un produit','plus'],['produits','#produits','Modifier un prix ou une remise','produits'],['visuels','#visuels','Remplacer une photo','visuels'],['textes','#textes','Modifier un texte','textes'],['articles','#articles/nouveau','Écrire un article','articles'],['reglages','#reglages','Afficher une annonce','reglages']].filter(g=>A.peut(g[0]));
 return [tete('Bonjour'+(A.acces.nom?' '+A.acces.nom:''),'Vos changements s’enregistrent ici, puis passent en ligne tous ensemble avec « Publier ».'),el('div',{class:'tuiles'},tuiles),gestes.length&&el('section',{},el('h2',{text:'Que voulez-vous faire ?'}),el('div',{class:'gestes'},gestes.map(g=>el('a',{href:g[1]},ico(g[3]),el('span',{text:g[2]})))))];
};

// ---------------------------------------------------------------------------
// Vos clients : demandes, professionnels, avantages, parrainage
// ---------------------------------------------------------------------------
const STATUT={recue:'Demande reçue',devis_envoye:'Devis envoyé',validee:'Commande validée',preparation:'En préparation',expediee:'Expédiée',livree:'Livrée',annulee:'Annulée'};
const patch=(table,id,v,body)=>api(`/rest/v1/${table}?${id}=eq.${encodeURIComponent(v)}`,{method:'PATCH',prefer:'return=minimal',body});
const filtrer=(rows,options,rendu,cherche)=>{
 const zoneL=el('div',{class:'cartes'}),f=choix(options,'',{'aria-label':'Afficher'}),q=texte('',{type:'search',placeholder:'Rechercher…','aria-label':'Rechercher'});
 const go=()=>{const m=q.value.trim().toLowerCase(),l=rows.filter(r=>(!f.value||(r.status||r.statut)===f.value)&&(!m||cherche(r).toLowerCase().includes(m)));mettre(zoneL,...(l.length?l.map(rendu):[vide('Rien à afficher.')]));};
 f.addEventListener('change',go);q.addEventListener('input',go);go();return [el('div',{class:'outils'},q,f),zoneL];
};
A.vues.demandes=async()=>{
 const [rows,membres]=await Promise.all([toutLire('/rest/v1/requests?select=*&order=created_at.desc'),toutLire('/rest/v1/membres?select=email,structure,remise_pro')]);
 const fiche=r=>{
  const s=choix(Object.entries(STATUT),r.status),m=nombre(r.amount_ttc),t=texte(r.tracking,{maxlength:'300',placeholder:'Numéro ou lien https://'}),c=nombre(r.cagnotte_deduite),n=zone(r.note,{maxlength:'2000',rows:'2'}),b=badge(STATUT[r.status],'s-'+r.status),pro=membres.find(x=>x.email===String(r.client_email).toLowerCase());
  return el('article',{class:'carte'},el('header',{},el('div',{},el('h2',{text:r.objet||r.produit||'Demande de devis'}),el('p',{class:'discret',text:[r.reference,jour(r.created_at),r.client_email,r.structure].filter(Boolean).join(' · ')})),b),
   r.message&&el('p',{class:'message',text:r.message}),
   el('p',{class:'discret',text:[r.version,r.coloris,r.quantite&&'Quantité : '+r.quantite].filter(Boolean).join(' · ')}),
   Number(pro?.remise_pro)>0&&el('p',{class:'rappel',text:`Remise personnelle de ce professionnel : ${String(pro.remise_pro).replace('.',',')} %`}),r.utiliser_cagnotte&&el('p',{class:'rappel',text:'Souhaite utiliser sa cagnotte de parrainage.'}),
   el('div',{class:'grille'},champ('Étape',s),champ('Montant du devis TTC (€)',m),champ('Cagnotte déduite (€)',c),champ('Suivi du colis',t),champ('Message visible par le client',n,null,'plein')),
   el('div',{class:'actions'},bouton('Enregistrer',async()=>{await patch('requests','id',r.id,{status:s.value,amount_ttc:m.value===''?null:Number(m.value),tracking:t.value.trim()||null,note:n.value.trim()||null,cagnotte_deduite:c.value===''?null:Number(c.value)});r.status=s.value;b.textContent=STATUT[r.status];b.className='badge s-'+r.status;note('Enregistré. Le client le voit dans son espace.');})));
 };
 return [tete('Demandes de devis','Demandes envoyées par les professionnels validés. Vos réponses apparaissent aussitôt dans leur espace. Les demandes des visiteurs sans compte arrivent par e-mail.'),...filtrer(rows,[['','Toutes les étapes'],...Object.entries(STATUT)],fiche,r=>[r.reference,r.objet,r.client_email,r.structure,r.message].join(' '))];
};
A.vues.pros=async()=>{
 const rows=await toutLire('/rest/v1/membres?select=*&order=created_at.desc'),S={en_attente:'À valider',valide:'Validé',refuse:'Refusé'};
 rows.sort((a,b)=>(a.statut!=='en_attente')-(b.statut!=='en_attente'));
 const fiche=m=>{
  const rem=nombre(m.remise_pro||0,{max:'90',step:'0.5'}),n=texte(m.note,{maxlength:'1000'}),b=badge(S[m.statut],'m-'+m.statut);
  const poser=async statut=>{if(!rem.reportValidity())return;await patch('membres','user_id',m.user_id,{statut,note:n.value.trim()||null,remise_pro:Number(rem.value||0)});m.statut=statut;note('Enregistré.');await afficher();};
  return el('article',{class:'carte'},el('header',{},el('div',{},el('h2',{text:m.structure}),el('p',{class:'discret',text:[m.nom,PROFILS[m.profil]||m.profil,m.email,m.telephone,m.site].filter(Boolean).join(' · ')}),el('p',{class:'discret',text:'Compte demandé le '+jour(m.created_at)})),b),
   el('div',{class:'grille'},champ('Remise personnelle (%)',rem,'Appliquée dans ses calculateurs. 0 = aucune.'),champ('Message visible par le professionnel',n,'Par exemple le motif d’un refus.')),
   el('div',{class:'actions'},m.statut==='valide'?bouton('Enregistrer',()=>poser('valide')):bouton('Valider le compte',()=>poser('valide')),m.statut!=='refuse'&&bouton(m.statut==='valide'?'Retirer l’accès':'Refuser',async()=>{if(await confirmer(m.statut==='valide'?'Retirer l’accès ?':'Refuser ce compte ?',m.structure+' ne pourra pas ouvrir son espace pro.',m.statut==='valide'?'Retirer l’accès':'Refuser'))await poser('refuse');},{cls:'b--clair'})));
 };
 return [tete('Professionnels','Éleveurs, clubs et organisateurs qui ont créé un compte sur l’espace pro. Ils n’ont jamais accès à ce back-office.'),...filtrer(rows,[['','Tous les comptes'],...Object.entries(S)],fiche,m=>[m.nom,m.structure,m.email].join(' '))];
};
A.vues.avantages=async()=>{
 const rows=await api('/rest/v1/avantages?select=*&order=created_at.desc');
 const editer=async a=>{
  const t=texte(a?.titre,{maxlength:'120',required:true}),d=zone(a?.description,{maxlength:'1000'}),c=texte(a?.code,{maxlength:'40'}),p=choix([['','Tous les professionnels'],...Object.entries(PROFILS)],a?.profil||''),de=texte(a?.debut,{type:'date'}),fi=texte(a?.fin,{type:'date'}),on=coche('Visible dans l’espace pro',a?a.actif:true);
  const ok=await dialogue(a?'Modifier l’avantage':'Nouvel avantage',el('div',{class:'grille'},champ('Titre',t,null,'plein'),champ('Explication',d,'Dites ce que le professionnel obtient et comment en profiter.','plein'),champ('Code à indiquer (facultatif)',c),champ('Pour qui ?',p),champ('À partir du',de),champ('Jusqu’au',fi),on),f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Enregistrer',()=>{if(t.reportValidity())f(true);})]);
  if(!ok)return;const body={titre:t.value.trim(),description:d.value.trim(),code:c.value.trim()||null,profil:p.value||null,debut:de.value||null,fin:fi.value||null,actif:on.input.checked};
  await(a?patch('avantages','id',a.id,body):api('/rest/v1/avantages',{method:'POST',prefer:'return=minimal',body}));note('Avantage enregistré : visible tout de suite dans l’espace pro.');await afficher();
 };
 return [tete('Avantages pros','Offres et codes réservés aux professionnels validés. Ils apparaissent dans leur espace sans publication.',bouton('Ajouter un avantage',()=>editer(null),{icone:'plus'})),
  rows.length?el('div',{class:'lignes'},rows.map(a=>{const fini=a.fin&&a.fin<new Date().toISOString().slice(0,10);return el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:a.titre}),el('small',{text:[a.profil?PROFILS[a.profil]:'Tous les professionnels',a.code&&'Code '+a.code,a.debut&&'du '+jour(a.debut),a.fin&&'au '+jour(a.fin)].filter(Boolean).join(' · ')})),badge(!a.actif?'Masqué':fini?'Terminé':'Visible',a.actif&&!fini?'badge--ok':''),bouton('Modifier',()=>editer(a),{cls:'b--clair'}),bouton('',async()=>{if(await confirmer('Supprimer cet avantage ?',a.titre,'Supprimer')){await api('/rest/v1/avantages?id=eq.'+a.id,{method:'DELETE',prefer:'return=minimal'});await afficher();}},{cls:'b--nu',icone:'croix',titre:'Supprimer '+a.titre}));})):vide('Aucun avantage. Ajoutez une offre réservée, un code ou un service offert.')];
};
A.vues.parrainage=async()=>{
 const rows=await toutLire('/rest/v1/parrainages?select=*&order=created_at.desc');
 const editer=async p=>{
  const e=texte(p?.email,{type:'email',required:true,maxlength:'200',disabled:Boolean(p)}),c=texte(p?.code,{required:true,maxlength:'30',pattern:'[A-Za-z0-9\\-]{3,30}',title:'3 à 30 lettres, chiffres ou tirets',disabled:Boolean(p)}),g=nombre(p?.cagnotte??0),s=choix([['actif','Actif'],['suspendu','Suspendu']],p?.statut||'actif'),n=texte(p?.note,{maxlength:'1000'});
  const ok=await dialogue(p?'Code '+p.code:'Nouveau code de parrainage',el('div',{class:'grille'},champ('E-mail du professionnel',e),champ('Code',c),champ('Cagnotte (€)',g),champ('État',s),champ('Message visible par le professionnel',n,null,'plein')),f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Enregistrer',()=>{if(e.reportValidity()&&c.reportValidity()&&g.reportValidity())f(true);})]);
  if(!ok)return;const v={cagnotte:Number(g.value||0),statut:s.value,note:n.value.trim()||null};
  await(p?patch('parrainages','id',p.id,v):api('/rest/v1/parrainages',{method:'POST',prefer:'return=minimal',body:{...v,email:e.value.trim().toLowerCase(),code:c.value.trim().toUpperCase()}}));note('Enregistré.');await afficher();
 };
 return [tete('Parrainage','Codes des professionnels et cagnottes à déduire de leurs devis.',bouton('Créer un code',()=>editer(null),{icone:'plus'})),rows.length?el('div',{class:'lignes'},rows.map(p=>el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:p.code}),el('small',{text:p.email})),el('span',{class:'montant',text:euro(p.cagnotte)}),badge(p.statut==='actif'?'Actif':'Suspendu',p.statut==='actif'?'badge--ok':''),bouton('Modifier',()=>editer(p),{cls:'b--clair'})))):vide('Aucun code pour le moment.')];
};

// ---------------------------------------------------------------------------
// Produits
// ---------------------------------------------------------------------------
const tva=()=>Number(C.get('reglage|entreprise')?.data?.vatRate??D.depot.config.vatRate);
const ht=v=>Math.round(v*10000/(100+tva()))/100;
const offres=p=>p.offers||[{id:'sans',label:'Sans logo',unit:p.unitPlain,pack:p.packSize},{id:'avec',label:'Avec votre logo',unit:p.unitLogo,pack:p.packSize}];
const lotDe=o=>o.lot??Math.round(o.unit*o.pack*100)/100;
const remiseActive=p=>{const r=p.remise,j=new Date().toLocaleDateString('fr-CA');return r&&Number(r.valeur)>0&&(!r.debut||r.debut<=j)&&(!r.fin||r.fin>=j);};
const prixRemise=(v,r)=>Math.max(0,Math.round((r.type==='montant'?v-Number(r.valeur):v*(1-Number(r.valeur)/100))*100)/100);
const remiseTexte=r=>'−'+(r.type==='montant'?euro(r.valeur):String(r.valeur).replace('.',',')+' %');
const prixCourt=p=>{const l=offres(p).filter(o=>o.unit>=0);if(!l.length)return 'Prix à saisir';const o=l.reduce((a,b)=>b.unit<a.unit?b:a);return p.lotPrice?euro(lotDe(o))+' TTC le lot de '+o.pack:(l.length>1?'dès ':'')+euro(o.unit)+' TTC / '+(p.unitLabel||['pièce'])[0];};
const vignette=(src,alt='')=>src?el('img',{src:image(src),alt,loading:'lazy'}):el('span',{class:'sans-photo'},ico('photo'));
const remplacerPhoto=(p,de,a)=>{const go=v=>v===de?a:Array.isArray(v)?v.map(go):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,go(x)])):v;return go(p);};
A.vues.produits=async(id)=>{
 if(id)return editeurProduit(id);
 const tous=liste('produit'),familles=liste('catalogue').filter(f=>f.id!=='packs'),grille=el('div',{class:'lignes'}),q=texte('',{type:'search',placeholder:'Rechercher un produit…','aria-label':'Rechercher un produit'}),f=choix([['','Tous les catalogues'],...familles.map(x=>[x.id,x.nom])],'',{'aria-label':'Catalogue'});
 const go=()=>{const m=q.value.trim().toLowerCase(),l=tous.filter(p=>(!f.value||p.family===f.value)&&(!m||(p.name+' '+p.id).toLowerCase().includes(m)));
  mettre(grille,...(l.length?l.map(p=>{const i=tous.indexOf(p);return el('div',{class:'ligne'},el('a',{class:'ligne-photo',href:'#produits/'+p.id,tabindex:'-1','aria-hidden':'true'},vignette(p.image)),el('div',{class:'ligne-texte'},el('a',{href:'#produits/'+p.id},el('strong',{text:p.name||'Sans nom'})),el('small',{text:[familles.find(x=>x.id===p.family)?.nom,prixCourt(p)].filter(Boolean).join(' · ')})),
   p.remise&&Number(p.remise.valeur)>0&&badge(remiseTexte(p.remise)+(remiseActive(p)?'':' (hors période)'),remiseActive(p)?'badge--remise':''),p._etat==='masque'&&badge('Masqué'),
   !m&&!f.value&&el('span',{class:'ordre'},bouton('',async()=>{await deplacer('produit',tous,i,i-1);await afficher();},{cls:'b--nu',icone:'haut',titre:'Monter '+p.name}),bouton('',async()=>{await deplacer('produit',tous,i,i+1);await afficher();},{cls:'b--nu',icone:'bas',titre:'Descendre '+p.name})),
   el('a',{class:'b b--clair',href:'#produits/'+p.id},el('span',{text:'Modifier'})));}):[vide('Aucun produit ne correspond.')]));};
 q.addEventListener('input',go);f.addEventListener('change',go);go();
 return [tete('Produits',pluriel(tous.length,'fiche')+'. Les prix se saisissent TTC, le HT est calculé.',bouton('Remise sur plusieurs produits',()=>remiseGroupee(tous,familles),{cls:'b--clair'}),el('a',{class:'b',href:'#produits/nouveau'},ico('plus'),el('span',{text:'Ajouter un produit'}))),el('div',{class:'outils'},q,f),grille];
};
function formRemise(r={},change=()=>{}){
 const ty=choix([['pourcentage','Pourcentage (%)'],['montant','Montant en euros TTC']],r.type||'pourcentage'),v=nombre(r.valeur||''),l=texte(r.libelle,{maxlength:'24',placeholder:'Laisser vide pour afficher « −10 % »'}),d=texte(r.debut,{type:'date'}),f=texte(r.fin,{type:'date'});
 const lireR=()=>Number(v.value)>0?{type:ty.value,valeur:Number(v.value),...(l.value.trim()?{libelle:l.value.trim()}:{}),...(d.value?{debut:d.value}:{}),...(f.value?{fin:f.value}:{})}:null;
 [ty,v,l,d,f].forEach(x=>x.addEventListener('input',()=>change(lireR())));
 return {noeud:el('div',{class:'grille'},champ('Type de remise',ty),champ('Valeur',v,'Vide ou 0 : aucune remise.'),champ('Pastille sur la photo',l),champ('À partir du',d),champ('Jusqu’au (inclus)',f)),lire:lireR,valide:()=>{if(ty.value==='pourcentage'&&Number(v.value)>100){v.setCustomValidity('100 % au maximum');v.reportValidity();v.setCustomValidity('');return false;}if(d.value&&f.value&&f.value<d.value){f.setCustomValidity('La fin doit suivre le début');f.reportValidity();f.setCustomValidity('');return false;}return v.reportValidity();}};
}
async function remiseGroupee(tous,familles){
 const r=formRemise(),ids=new Set(),cases=tous.map(p=>{const c=coche(p.name,false,on=>on?ids.add(p.id):ids.delete(p.id));c.dataset.f=p.family;return c;});
 const tout=id=>bouton(id?familles.find(f=>f.id===id).nom:'Tout cocher',()=>cases.forEach((c,i)=>{if((!id||c.dataset.f===id)&&!c.input.checked){c.input.checked=true;ids.add(tous[i].id);}}),{cls:'b--clair'});
 const ok=await dialogue('Remise sur plusieurs produits',[r.noeud,el('div',{class:'actions'},tout(''),familles.map(f=>tout(f.id))),el('div',{class:'liste-coches'},cases),el('p',{class:'aide',text:'Laissez la valeur vide pour retirer la remise des produits cochés.'})],f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Appliquer',()=>{if(!ids.size)throw new Error('Cochez au moins un produit.');if(r.valide())f(true);})]);
 if(!ok)return;const v=r.lire();for(const p of tous.filter(x=>ids.has(x.id))){const d=nu(p);v?d.remise=v:delete d.remise;await enregistrer('produit',p.id,d,{etat:p._etat});}
 note((v?'Remise appliquée à ':'Remise retirée de ')+pluriel(ids.size,'produit')+'. Publiez pour la mettre en ligne.');await afficher();
}
function editeurProduit(id){
 const neuf=id==='nouveau',src=neuf?null:liste('produit').find(p=>p.id===id);if(!neuf&&!src)return [tete('Produit introuvable'),el('a',{href:'#produits',text:'Retour aux produits'})];
 let p=neuf?{name:'',family:'textiles',description:'',image:'',alt:'',offers:[{id:'lot-1',label:'Lot de 1',unit:null,pack:1}],details:'',minimum:''}:copie(nu(src)),etat=src?._etat||'en_ligne';
 const familles=liste('catalogue').filter(f=>f.id!=='packs'),rayons=liste('rayon'),touche=()=>{A.modifie(true);apercu();};
 const lier=(c,k,vide=false)=>{c.addEventListener('input',()=>{const v=c.value;if(!v.trim()&&vide)delete p[k];else p[k]=v;touche();});return c;};
 const bloc=(t,aide,...k)=>el('section',{class:'bloc'},el('h2',{text:t}),aide&&el('p',{class:'aide',text:aide}),k);
 // Essentiel
 const nom=lier(texte(p.name,{required:true,maxlength:'90'}),'name'),desc=lier(zone(p.description,{required:true,maxlength:'600'}),'description');
 const ray=choix([],''),fam=choix(familles.map(f=>[f.id,f.nom]),p.family);
 const majRay=()=>{const l=rayons.filter(r=>r.catalogue===p.family),actuel=rayonDe({...p,id});ray.replaceChildren(...l.map(r=>{const o=el('option',{value:r.id,text:r.nom});o.selected=r.id===actuel;return o;}));if(l.length)p.rayon=ray.value;};
 const rayAvant=p.rayon;majRay();if(!neuf&&!rayAvant)delete p.rayon;
 fam.addEventListener('input',()=>{p.family=fam.value;majRay();p.rayon=ray.value;touche();});ray.addEventListener('input',()=>{p.rayon=ray.value;touche();});
 const et=choix([['en_ligne','Visible sur le site'],['masque','Masqué (brouillon)']],etat);et.addEventListener('input',()=>{etat=et.value;touche();});
 // Photos
 const photos=el('div',{class:'photos'}),coloris=el('div',{class:'coloris'});
 const poser=async(f,sur)=>{const r=await envoyerPhoto(f,{mini:true});sur(r);dessinerPhotos();touche();};
 const carre=(s,titre,sur,retirer,avantBtn)=>{const z=depot(el('div',{class:'photo',tabindex:'0',role:'button','aria-label':titre+' : déposer une photo ou appuyer pour choisir'},vignette(s),el('span',{class:'photo-titre',text:titre}),el('span',{class:'photo-aide',text:'Glissez une photo ici'})),f=>poser(f,sur));z.addEventListener('click',e=>{if(!e.target.closest('button,input'))z.choisir();});z.addEventListener('keydown',e=>{if(e.target===z&&(e.key==='Enter'||e.key===' ')){e.preventDefault();z.choisir();}});if(retirer||avantBtn)z.append(el('span',{class:'photo-actions'},avantBtn,retirer&&bouton('',()=>{retirer();dessinerPhotos();touche();},{cls:'b--rond',icone:'croix',titre:'Retirer : '+titre})));return z;};
 function dessinerPhotos(){
  const g=p.gallery||[];
  mettre(photos,carre(p.image,'Photo principale',r=>{const anc=p.image;if(anc&&p.swatches)p.swatches=p.swatches.map(s=>s.image===anc?{...s,image:r.src,thumb:r.mini}:s);p.image=r.src;p.imageSize=[r.l,r.h];}),
   ...g.map((x,i)=>carre(x.image,'Photo '+(i+2),r=>{x.image=r.src;},()=>{g.splice(i,1);if(!g.length)delete p.gallery;},bouton('',()=>{const a={image:p.image,alt:p.alt};p.image=x.image;p.alt=x.alt||p.alt;g[i]=a;dessinerPhotos();touche();},{cls:'b--rond',icone:'haut',titre:'Mettre en photo principale'}))),
   p.swatches?null:(()=>{const z=depot(el('div',{class:'photo photo--plus',tabindex:'0',role:'button','aria-label':'Ajouter des photos'},ico('plus'),el('span',{text:'Ajouter des photos'})),f=>poser(f,r=>{if(!p.image){p.image=r.src;p.imageSize=[r.l,r.h];}else(p.gallery??=[]).push({image:r.src,alt:p.name});}),{multiple:true});z.addEventListener('click',()=>z.choisir());z.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();z.choisir();}});return z;})());
  const alt=lier(texte(p.alt,{maxlength:'200'}),'alt');
  mettre(coloris,champ('Description de la photo principale',alt,'Lue par les moteurs de recherche et les personnes malvoyantes : dites ce qu’on voit.'),
   el('h3',{text:'Coloris et motifs'}),el('p',{class:'aide',text:'Facultatif. Chaque coloris a sa photo ; le client le choisit sur la fiche.'}),
   ...(p.swatches||[]).map((s,i)=>{const n=texte(s.label,{maxlength:'60','aria-label':'Nom du coloris'}),m=texte(s.motif,{maxlength:'40','aria-label':'Groupe'});n.addEventListener('input',()=>{s.label=n.value;s.short=n.value;s.alt=p.name+' '+n.value;touche();});m.addEventListener('input',()=>{s.motif=m.value;touche();});return el('div',{class:'coloris-ligne'},carre(s.thumb,'Photo du coloris',r=>{if(p.image===s.image){p.image=r.src;p.imageSize=[r.l,r.h];}s.image=r.src;s.thumb=r.mini;}),champ('Nom',n),champ('Groupe (motif)',m),bouton('',()=>{p.swatches.splice(i,1);if(!p.swatches.length)delete p.swatches;dessinerPhotos();touche();},{cls:'b--nu',icone:'croix',titre:'Retirer le coloris '+s.label}));}),
   el('div',{class:'actions'},(()=>{const z=depot(el('div',{class:'depot-barre'},bouton('Ajouter un coloris (photo)',()=>z.choisir(),{cls:'b--clair',icone:'plus'}),el('span',{class:'aide',text:'ou glissez une ou plusieurs photos ici'})),f=>poser(f,r=>{const l=f.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');(p.swatches??=[]).push({motif:'Coloris',label:l,short:l,image:r.src,thumb:r.mini,alt:p.name+' '+l});p.swatchLabel??='Coloris';if(!p.image){p.image=r.src;p.imageSize=[r.l,r.h];}}),{multiple:true});return z;})()));
 }
 // Prix
 const prix=el('div'),apPrix=el('div',{class:'prix-apercu',role:'status'});
 function dessinerPrix(){
  const mode=choix([['offres','Par lot, au kilo ou à l’unité'],['logo','Textile : sans logo / avec logo']],p.offers?'offres':'logo');
  mode.addEventListener('change',()=>{if(mode.value==='logo'){p.unitPlain=p.offers[0]?.unit??null;p.unitLogo=null;p.packSize=p.offers[0]?.pack||4;delete p.offers;delete p.lotPrice;}else{p.offers=[{id:'lot-'+p.packSize,label:'Lot de '+p.packSize,unit:p.unitPlain,pack:p.packSize}];delete p.unitPlain;delete p.unitLogo;delete p.packSize;}dessinerPrix();touche();});
  const num=(o,k,label,attrs={})=>{const c=nombre(o[k],{required:true,...attrs});c.addEventListener('input',()=>{o[k]=c.value===''?null:Number(c.value);if(k!=='lot')delete o.lot;touche();});return champ(label,c);};
  const corps=p.offers?[
   coche('Afficher le prix du lot plutôt que le prix par pièce',p.lotPrice,v=>{if(v)p.lotPrice=true;else delete p.lotPrice;p.offers.forEach(o=>{if(v)o.lot=lotDe(o);else delete o.lot;});dessinerPrix();touche();}),
   el('div',{class:'offres'},p.offers.map((o,i)=>{const l=texte(o.label,{required:true,maxlength:'60'}),n=texte(o.note,{maxlength:'160',placeholder:'Exemple : le 10ᵉ est offert'});l.addEventListener('input',()=>{o.label=l.value;touche();});n.addEventListener('input',()=>{n.value.trim()?o.note=n.value:delete o.note;touche();});
    let pr;if(p.lotPrice){const c=nombre(lotDe(o),{required:true});c.addEventListener('input',()=>{o.lot=c.value===''?null:Number(c.value);o.unit=o.lot==null?null:Math.round(o.lot/o.pack*100)/100;touche();});pr=champ('Prix du lot TTC (€)',c);}else pr=num(o,'unit','Prix par '+(p.unitLabel||['pièce'])[0]+' TTC (€)');
    const pk=nombre(o.pack,{required:true,min:'1',step:'1'});pk.addEventListener('input',()=>{o.pack=Number(pk.value)||1;if(p.lotPrice)o.unit=Math.round(o.lot/o.pack*100)/100;else delete o.lot;touche();});
    return el('div',{class:'offre'},champ('Nom du choix',l),champ('Quantité dans le lot',pk),pr,champ('Précision (facultatif)',n),p.offers.length>1&&bouton('',()=>{p.offers.splice(i,1);dessinerPrix();touche();},{cls:'b--nu',icone:'croix',titre:'Retirer ce choix'}));})),
   bouton('Ajouter un choix de quantité',()=>{let n=p.offers.length+1;while(p.offers.some(o=>o.id==='lot-x'+n))n++;p.offers.push({id:'lot-x'+n,label:'Lot de 10',unit:null,pack:10});dessinerPrix();touche();},{cls:'b--clair',icone:'plus'})
  ]:[el('div',{class:'grille'},num(p,'unitPlain','Sans logo, la pièce TTC (€)'),num(p,'unitLogo','Avec logo, la pièce TTC (€)'),num(p,'packSize','Pièces par lot',{min:'1',step:'1'}))];
  const un=choix([['pièce|pièces','à la pièce'],['unité|unités','à l’unité'],['kg|kg','au kilo']],(p.unitLabel||['pièce','pièces']).join('|'));un.addEventListener('change',()=>{p.unitLabel=un.value.split('|');if(p.unitLabel[0]==='kg')p.lotsLabel='Quantité en kilos';else delete p.lotsLabel;dessinerPrix();touche();});
  mettre(prix,el('div',{class:'grille'},champ('Mode de vente',mode),champ('Vendu',un)),...corps);
 }
 const remise=formRemise(p.remise,r=>{r?p.remise=r:delete p.remise;touche();});
 function apercu(){
  mettre(apPrix,...offres(p).map(o=>{const v=p.lotPrice?lotDe(o):o.unit;if(!(v>=0)||v===null)return el('p',{text:o.label+' : prix à saisir'});const r=p.remise,a=r&&remiseActive(p)?prixRemise(v,r):null;return el('p',{},el('span',{text:o.label+' : '}),a!=null&&el('del',{text:euro(v)}),' ',el('strong',{text:euro(a??v)+' TTC'}),` soit ${euro(ht(a??v))} HT `+(p.lotPrice?'le lot':'/ '+(p.unitLabel||['pièce'])[0]));}),p.remise&&!remiseActive(p)&&el('p',{class:'aide',text:'La remise n’est pas active aujourd’hui : elle s’appliquera aux dates choisies.'}));
 }
 // Informations
 const lignesDe=(k,label,aide)=>{const c=zone((p[k]||[]).join('\n'));c.addEventListener('input',()=>{const l=c.value.split('\n').map(x=>x.trim()).filter(Boolean);l.length?p[k]=l:delete p[k];touche();});return champ(label,c,aide,'plein');};
 const sections=el('div',{class:'sections'});
 function dessinerSections(){mettre(sections,...(p.sections||[]).map((s,i)=>{const t=texte(s.title,{maxlength:'80'}),l=zone(s.items.join('\n'));t.addEventListener('input',()=>{s.title=t.value;touche();});l.addEventListener('input',()=>{s.items=l.value.split('\n').map(x=>x.trim()).filter(Boolean);touche();});return el('div',{class:'offre offre--section'},champ('Titre',t),champ('Points (un par ligne)',l),bouton('',()=>{p.sections.splice(i,1);if(!p.sections.length)delete p.sections;dessinerSections();touche();},{cls:'b--nu',icone:'croix',titre:'Retirer cette partie'}));}),bouton('Ajouter une partie dépliable',()=>{(p.sections??=[]).push({title:'',items:[]});dessinerSections();touche();},{cls:'b--clair',icone:'plus'}));}
 dessinerPhotos();dessinerPrix();dessinerSections();apercu();
 const sauver=async()=>{
  if(![nom,desc].every(c=>c.reportValidity())||[...prix.querySelectorAll('input')].some(c=>!c.reportValidity())||!remise.valide())return;
  p=Object.fromEntries(Object.entries(p).filter(([,v])=>v!==undefined));if(p.sections)p.sections=p.sections.filter(s=>s.title.trim()&&s.items.length);
  p.description=p.description.trim();p.details||='Disponibilités, livraison et délais précisés dans le devis.';p.alt||=p.name;p.confirmed??=true;p.taxStatus??='TTC';if(p.offers&&!p.choiceLabel)p.choiceLabel='Formule';
  let cle=id;if(neuf){const pris=new Set([...D.depot.products.map(x=>x.id),...[...C.values()].filter(x=>x.type==='produit').map(x=>x.cle)]);cle=slug(p.name)||'produit';let n=2;const b=cle;while(pris.has(cle))cle=b+'-'+n++;}
  await enregistrer('produit',cle,p,{etat});A.modifie(false);note('Fiche enregistrée. Publiez pour la mettre en ligne.');if(neuf)location.hash='#produits/'+cle;
 };
 const pied=el('div',{class:'pied'},bouton('Enregistrer la fiche',sauver),!neuf&&etat==='en_ligne'&&D.inventaire.metas['/produits/'+id+'/']&&el('a',{class:'b b--clair',href:'/produits/'+id+'/',target:'_blank',rel:'noopener'},ico('oeil'),el('span',{text:'Voir la fiche en ligne'})),
  !neuf&&bouton('Dupliquer',async()=>{const d=copie(p);d.name+=' (copie)';let n=id+'-copie',i=2;while(C.has('produit|'+n))n=id+'-copie-'+i++;d.rayon=rayonDe({...p,id});await enregistrer('produit',n,d,{etat:'masque'});A.modifie(false);note('Copie créée, masquée pour le moment.');location.hash='#produits/'+n;},{cls:'b--clair'}),
  !neuf&&src._base&&src._modifie&&bouton('Revenir à la fiche d’origine',async()=>{if(await confirmer('Revenir à la fiche d’origine ?','Vos modifications de cette fiche sont effacées.','Revenir à l’origine')){await oublier('produit',id);A.modifie(false);await afficher();}},{cls:'b--clair'}),
  !neuf&&bouton('Supprimer',async()=>{if(!(await confirmer('Supprimer « '+p.name+' » ?','La fiche disparaît du site à la prochaine publication. Pour la retirer provisoirement, choisissez plutôt « Masqué ».','Supprimer')))return;if(src._base||publies.has('produit|'+id))await enregistrer('produit',id,nu(src),{etat:'supprime'});else await oublier('produit',id);A.modifie(false);note('Produit supprimé.');location.hash='#produits';},{cls:'b--danger-clair'}));
 return [el('a',{class:'retour',href:'#produits'},ico('retour'),'Tous les produits'),tete(neuf?'Nouveau produit':p.name),
  bloc('L’essentiel',null,el('div',{class:'grille'},champ('Nom du produit',nom,null,'plein'),champ('Catalogue',fam),champ('Rayon',ray),champ('Description courte',desc,'Deux phrases : ce que c’est, pour qui, ce qui est proposé.','plein'),champ('État',et))),
  bloc('Photos','Glissez vos photos depuis votre ordinateur. Elles sont réduites automatiquement.',photos,coloris),
  bloc('Prix','Tous les montants se saisissent TTC. TVA appliquée : '+String(tva()).replace('.',',')+' %.',prix),
  bloc('Remise','L’ancien prix apparaît barré et une pastille s’affiche sur la photo, pendant la période choisie.',remise.noeud,el('h3',{text:'Ce que verra le client'}),apPrix),
  bloc('Informations',null,el('div',{class:'grille'},champ('Dimensions (facultatif)',lier(texte(p.dimensions,{maxlength:'80'}),'dimensions',true)),champ('Commande minimum',lier(texte(p.minimum,{maxlength:'120'}),'minimum')),lignesDe('highlights','Points forts (un par ligne)'),champ('Utilisation',lier(zone(p.usage),'usage',true),null,'plein'),lignesDe('care','Entretien (un conseil par ligne)'),champ('Personnalisation avec logo',lier(zone(p.personalization),'personalization',true),null,'plein'),champ('Tailles, livraison et informations utiles',lier(zone(p.details),'details'),null,'plein')),el('h3',{text:'Parties dépliables'}),sections),pied];
}

// ---------------------------------------------------------------------------
// Catalogues, rayons, formules
// ---------------------------------------------------------------------------
const libre=(type,nom)=>{let c=slug(nom)||type;const b=c;let n=2;const pris=new Set([...(BASES[type]?.()||[]).map(x=>x.id),...[...C.values()].filter(x=>x.type===type).map(x=>x.cle)]);while(pris.has(c))c=b+'-'+n++;return c;};
A.vues.rayons=async()=>{
 const cats=liste('catalogue'),ray=liste('rayon'),prods=liste('produit');
 const editCat=async c=>{const n=texte(c?.nom,{required:true,maxlength:'60'}),a=texte(c?.accroche,{maxlength:'120'}),d=zone(c?.description,{required:true,maxlength:'400'});if(!(await dialogue(c?'Modifier le catalogue':'Nouveau catalogue',el('div',{class:'grille'},champ('Nom',n,null,'plein'),champ('Accroche',a,null,'plein'),champ('Description',d,null,'plein')),f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Enregistrer',()=>{if(n.reportValidity()&&d.reportValidity())f(true);})])))return;await enregistrer('catalogue',c?.id||libre('catalogue',n.value),{nom:n.value.trim(),accroche:a.value.trim(),description:d.value.trim()});note('Catalogue enregistré.');await afficher();};
 const editRay=async(r,cat)=>{const n=texte(r?.nom,{required:true,maxlength:'40'}),m=texte(r?.mots,{maxlength:'200'}),k=choix(cats.filter(x=>x.id!=='packs').map(x=>[x.id,x.nom]),r?.catalogue||cat,{disabled:Boolean(r)});if(!(await dialogue(r?'Modifier le rayon':'Nouveau rayon',el('div',{class:'grille'},champ('Nom',n),champ('Catalogue',k),champ('Mots de recherche',m,'Autres mots que vos clients pourraient taper, séparés par des espaces.','plein')),f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Enregistrer',()=>{if(n.reportValidity())f(true);})])))return;await enregistrer('rayon',r?.id||libre('rayon',n.value),{nom:n.value.trim(),catalogue:k.value,mots:m.value.trim()});note('Rayon enregistré.'+(r?'':' Il apparaît dès qu’un produit y est rangé.'));await afficher();};
 return [tete('Catalogues et rayons','Le menu du site suit ces catalogues. Un rayon sans produit n’est pas affiché.',bouton('Ajouter un catalogue',()=>editCat(null),{icone:'plus'})),
  cats.map(c=>{const l=ray.filter(r=>r.catalogue===c.id),base=D.depot.families.some(f=>f.id===c.id),np=prods.filter(p=>p.family===c.id).length;
   return el('section',{class:'bloc'},el('header',{class:'bloc-tete'},el('div',{},el('h2',{text:c.nom}),el('p',{class:'aide',text:c.description})),el('div',{class:'actions'},bouton('Modifier',()=>editCat(c),{cls:'b--clair'}),c.id!=='packs'&&bouton('Ajouter un rayon',()=>editRay(null,c.id),{cls:'b--clair',icone:'plus'}),!base&&bouton('Supprimer',async()=>{if(np)throw new Error('Déplacez ou supprimez d’abord les '+np+' produits de ce catalogue.');if(await confirmer('Supprimer ce catalogue ?',c.nom,'Supprimer')){await oublier('catalogue',c.id);await afficher();}},{cls:'b--danger-clair'}))),
    c.id==='packs'?el('p',{},'Les formules se gèrent dans ',el('a',{href:'#formules',text:'leur rubrique'}),'.'):el('div',{class:'lignes'},l.map((r,i)=>{const n=prods.filter(p=>rayonDe(p)===r.id).length;return el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:r.nom}),el('small',{text:pluriel(n,'produit')})),el('span',{class:'ordre'},bouton('',async()=>{await deplacer('rayon',ray,ray.indexOf(r),ray.indexOf(l[i-1]));await afficher();},{cls:'b--nu'+(i?'':' invisible'),icone:'haut',titre:'Monter '+r.nom}),bouton('',async()=>{await deplacer('rayon',ray,ray.indexOf(r),ray.indexOf(l[i+1]));await afficher();},{cls:'b--nu'+(i<l.length-1?'':' invisible'),icone:'bas',titre:'Descendre '+r.nom})),bouton('Modifier',()=>editRay(r),{cls:'b--clair'}),bouton('',async()=>{if(n)throw new Error('Rangez d’abord les produits de ce rayon dans un autre.');if(await confirmer('Supprimer le rayon ?',r.nom,'Supprimer')){r._base?await enregistrer('rayon',r.id,nu(r),{etat:'supprime'}):await oublier('rayon',r.id);await afficher();}},{cls:'b--nu',icone:'croix',titre:'Supprimer '+r.nom}));})));})];
};
A.vues.formules=async()=>{
 const l=liste('formule'),pr=[['eleveurs','Éleveurs'],['clubs','Clubs'],['evenements','Événements']];
 const editer=async f=>{const n=texte(f?.name,{required:true,maxlength:'60'}),p=choix(pr,f?.profile||'eleveurs'),a=texte(f?.audience,{maxlength:'60'}),d=zone(f?.description,{required:true,maxlength:'300'}),i=zone((f?.items||[]).join('\n')),c=coche('Formule validée : composition et conditions réelles',f?.confirmed),e=choix([['en_ligne','Visible'],['masque','Masquée']],f?._etat||'en_ligne');
  if(!(await dialogue(f?'Modifier la formule':'Nouvelle formule',el('div',{class:'grille'},champ('Nom',n),champ('Pour',p),champ('Public affiché',a),champ('État',e),champ('Description',d,null,'plein'),champ('Contenu (une ligne par élément)',i,null,'plein'),c,el('p',{class:'aide plein',text:'Une formule non validée est présentée comme un exemple et n’apparaît pas sur le site définitif.'})),k=>[bouton('Annuler',()=>k(null),{cls:'b--clair'}),bouton('Enregistrer',()=>{if(n.reportValidity()&&d.reportValidity())k(true);})])))return;
  await enregistrer('formule',f?.id||libre('formule',n.value),{name:n.value.trim(),profile:p.value,audience:a.value.trim()||pr.find(x=>x[0]===p.value)[1],description:d.value.trim(),items:i.value.split('\n').map(x=>x.trim()).filter(Boolean),confirmed:c.input.checked},{etat:e.value});note('Formule enregistrée.');await afficher();};
 return [tete('Formules','Ensembles proposés par profil, affichés sur « Formules par usage » et sur les pages de chaque profil.',bouton('Ajouter une formule',()=>editer(null),{icone:'plus'})),el('div',{class:'lignes'},l.map(f=>el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:f.name}),el('small',{text:f.audience+' · '+f.description})),badge(f.confirmed?'Validée':'Exemple',f.confirmed?'badge--ok':''),f._etat==='masque'&&badge('Masquée'),bouton('Modifier',()=>editer(f),{cls:'b--clair'}),bouton('',async()=>{if(await confirmer('Supprimer cette formule ?',f.name,'Supprimer')){f._base?await enregistrer('formule',f.id,nu(f),{etat:'supprime'}):await oublier('formule',f.id);await afficher();}},{cls:'b--nu',icone:'croix',titre:'Supprimer '+f.name}))))];
};

// ---------------------------------------------------------------------------
// Visuels et textes : la vraie page à côté de la liste
// ---------------------------------------------------------------------------
const NOMS={'/':'Accueil','/404.html':'Page introuvable','/solutions/':'Tout le catalogue','/devis/':'Ma sélection et devis','/merci/':'Confirmation d’envoi','/apercu/':'À compléter ensemble','/pour-qui/':'Pour qui ?','/personnalisation/':'Votre logo','/qui-sommes-nous/':'Qui sommes-nous ?','/espace-pro/':'Espace pro','/espace-pro/parrainage/':'Parrainage','/mentions-legales/':'Mentions légales','/confidentialite/':'Confidentialité','/actualites/':'Actualités'};
const nomPage=u=>{if(NOMS[u])return NOMS[u];const s=u.split('/').filter(Boolean);if(s[0]==='solutions')return 'Catalogue : '+(liste('catalogue').find(f=>f.id===s[1])?.nom||s[1]);if(s[0]==='univers')return 'Profil : '+({eleveurs:'Éleveurs',clubs:'Clubs',evenements:'Événements'}[s[1]]||s[1]);if(s[0]==='produits')return 'Fiche : '+(liste('produit').find(p=>p.id===s[1])?.name||s[1]);if(s[0]==='actualites')return 'Article : '+(D.inventaire.metas[u]?.[0]||s[1]);return u;};
A.nomPage=u=>D?nomPage(u):u;
const actuelVisuel=v=>C.get('visuel|'+v.cle)||C.get('visuel|*|'+v.src);
function pageReelle(url,pret){
 const cadreP=el('iframe',{class:'page-reelle',src:url,title:'Aperçu de la page '+nomPage(url)});
 cadreP.addEventListener('load',()=>{const d=cadreP.contentDocument;if(!d)return;d.addEventListener('click',e=>{const a=e.target.closest('a,button[type=submit]');if(a)e.preventDefault();},true);d.addEventListener('submit',e=>e.preventDefault(),true);for(const t of ['dragover','drop'])d.addEventListener(t,e=>e.preventDefault());pret(d);});
 return cadreP;
}
const montrer=(d,n)=>{if(!n)return;d.querySelectorAll('[data-vise]').forEach(x=>{x.style.outline=x.dataset.vise;delete x.dataset.vise;});n.dataset.vise=n.style.outline;n.style.outline='4px solid #a3401f';n.style.outlineOffset='3px';n.scrollIntoView({block:'center',behavior:'smooth'});};
const onglets=(titre,options,actif,vers)=>{const s=choix(options,actif,{'aria-label':titre});s.addEventListener('change',()=>{location.hash=vers+encodeURIComponent(s.value);});return champ(titre,s,null,'choix-page');};
A.vues.visuels=async(url='/')=>{
 const pages=D.inventaire.pages.filter(p=>p.visuels.length&&!p.url.startsWith('/produits/')),communs=new Map();pages.forEach(p=>p.visuels.filter(v=>v.cle.startsWith('*|')).forEach(v=>communs.set(v.cle,v)));
 const options=[...pages.filter(p=>p.visuels.some(v=>!v.cle.startsWith('*|'))).map(p=>[p.url,nomPage(p.url)]),['communs','Logo (toutes les pages)'],['produits','Photos des fiches produits']];
 const choisir=onglets('Page du site',options,url,'#visuels/');
 if(url==='produits')return visuelsProduits(choisir);
 const source=url==='communs'?{url:'/',visuels:[...communs.values()]}:pages.find(p=>p.url===url);if(!source)return [tete('Visuels'),choisir,vide('Page introuvable.')];
 const vis=url==='communs'?source.visuels:source.visuels.filter(v=>!v.cle.startsWith('*|'));let doc=null;const fiches=new Map();
 const ailleurs=v=>D.inventaire.pages.reduce((n,p)=>n+p.visuels.filter(x=>x.src===v.src).length,0);
 const noeudDe=v=>doc&&[...doc.querySelectorAll('img[data-v]')].find(i=>i.dataset.v===v.cle);
 const appliquer=v=>{const a=actuelVisuel(v),n=noeudDe(v);if(n)n.src=a?image(a.data.src):v.src;};
 const poser=async(v,fichier)=>{
  const r=await envoyerPhoto(fichier),n=ailleurs(v),avant=actuelVisuel(v),alt=texte(avant?.data?.alt??v.alt,{maxlength:'200'}),partout=choix([['ici','Seulement à cet endroit'],['partout',`Partout où cette photo apparaît (${n} endroits)`]],'ici'),reelle=coche('C’est une vraie photo : retirer la mention « Mise en scène illustrative »',false);
  const petit=r.l<v.l*.7,ok=await dialogue('Remplacer ce visuel',[el('div',{class:'avant-apres'},el('figure',{},el('img',{src:image(avant?.data?.src||v.src),alt:''}),el('figcaption',{text:'Avant'})),el('figure',{},el('img',{src:image(r.src),alt:''}),el('figcaption',{text:'Après'}))),petit&&el('p',{class:'alerte',text:`Cette photo est petite (${r.l} × ${r.h} px). Pour un rendu net ici, visez ${v.l} × ${v.h} px.`}),champ('Description de la photo',alt,'Dites ce qu’on voit, en une phrase.'),!v.cle.startsWith('*|')&&n>1&&champ('Où la changer ?',partout),v.illustratif&&reelle],f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton('Utiliser cette photo',()=>f(true))]);
  if(!ok)return;const cle=partout.value==='partout'?'*|'+v.src:v.cle;await enregistrer('visuel',cle,{src:r.src,l:r.l,h:r.h,alt:alt.value.trim(),...(reelle.input.checked?{reelle:true}:{})});
  if(cle!==v.cle&&C.has('visuel|'+v.cle))await oublier('visuel',v.cle);vis.forEach(x=>{appliquer(x);dessiner(x);});note('Visuel remplacé. Publiez pour le mettre en ligne.');
 };
 function dessiner(v){
  const a=actuelVisuel(v),z=fiches.get(v.cle);
  mettre(z,el('div',{class:'visuel-photo'},el('img',{src:image(a?.data.src||v.src),alt:'',loading:'lazy'}),el('span',{text:'Déposez la nouvelle photo ici'})),el('div',{class:'visuel-texte'},el('strong',{text:v.place}),el('small',{text:(a?.data.alt||v.alt||'Image décorative')}),el('small',{text:`Format conseillé : ${v.l} × ${v.h} px`}),a&&badge('Remplacé','badge--ok'),el('div',{class:'actions'},bouton('Choisir une photo',()=>z.choisir(),{cls:'b--clair'}),bouton('Montrer sur la page',()=>montrer(doc,noeudDe(v)),{cls:'b--nu'}),a&&bouton('Remettre l’original',async()=>{await oublier('visuel',C.has('visuel|'+v.cle)?v.cle:'*|'+v.src);vis.forEach(x=>{appliquer(x);dessiner(x);});},{cls:'b--nu'}))));
  z.append(z.fichier);
 }
 const compte={};vis.forEach(v=>{compte[v.lieu]=(compte[v.lieu]||0)+1;v.rang=compte[v.lieu];});vis.forEach(v=>{v.place=v.lieu+(compte[v.lieu]>1?`, photo ${v.rang} sur ${compte[v.lieu]}`:'');});
 const listeV=el('div',{class:'visuels'},vis.map(v=>{const z=depot(el('div',{class:'visuel'}),f=>poser(v,f));z.fichier=z.querySelector('.fichier');fiches.set(v.cle,z);dessiner(v);return z;}));
 const page=pageReelle(source.url,d=>{doc=d;const ids=new Map(vis.map(v=>[v.cle,v]));d.querySelectorAll('img[data-v]').forEach(i=>{const v=ids.get(i.dataset.v);if(!v)return;appliquer(v);const cible=i;cible.style.cursor='copy';for(const t of ['dragenter','dragover'])cible.addEventListener(t,e=>{e.preventDefault();cible.style.outline='5px solid #a3401f';cible.style.outlineOffset='-5px';});cible.addEventListener('dragleave',()=>{cible.style.outline='';});cible.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();cible.style.outline='';const f=e.dataTransfer.files[0];if(f)poser(v,f).catch(x=>note(x.message,true));});cible.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fiches.get(v.cle).scrollIntoView({block:'center',behavior:'smooth'});fiches.get(v.cle).classList.add('vise');setTimeout(()=>fiches.get(v.cle).classList.remove('vise'),1800);});});});
 return [tete('Visuels','Glissez une photo de votre ordinateur sur celle à remplacer, dans la liste ou directement sur la page.'),choisir,el('div',{class:'deux'},listeV,page)];
};
function visuelsProduits(choisir){
 if(!A.peut('produits'))return [tete('Visuels'),choisir,vide('Les photos des fiches produits demandent aussi le droit « Produits ».')];
 const carte=p=>{const bloc=el('section',{class:'bloc'});const d=()=>{p=liste('produit').find(x=>x.id===p.id);const ph=[[p.image,'Photo principale'],...(p.gallery||[]).map((g,i)=>[g.image,'Photo '+(i+2)]),...(p.swatches||[]).map(s=>[s.image,s.label])].filter((x,i,l)=>l.findIndex(y=>y[0]===x[0])===i);
  mettre(bloc,el('header',{class:'bloc-tete'},el('h2',{text:p.name}),el('a',{class:'b b--clair',href:'#produits/'+p.id},el('span',{text:'Ouvrir la fiche'}))),el('div',{class:'photos'},ph.map(([s,t])=>{const z=depot(el('div',{class:'photo'},vignette(s),el('span',{class:'photo-titre',text:t}),el('span',{class:'photo-aide',text:'Glissez une photo ici'})),async f=>{const r=await envoyerPhoto(f,{mini:true}),n=nu(p);const sw=(n.swatches||[]).find(x=>x.image===s);let m=remplacerPhoto(n,s,r.src);if(sw)m=remplacerPhoto(m,sw.thumb,r.mini);if(p.image===s||!s){m.image=r.src;m.imageSize=[r.l,r.h];}await enregistrer('produit',p.id,m,{etat:p._etat});d();note('Photo remplacée.');});z.addEventListener('click',e=>{if(!e.target.closest('input'))z.choisir();});return z;})));};d();return bloc;};
 return [tete('Visuels','Photos des fiches produits : glissez la nouvelle photo sur l’ancienne.'),choisir,liste('produit').map(carte)];
}
A.vues.textes=async(url='/')=>{
 const pages=D.inventaire.pages.filter(p=>!p.url.startsWith('/produits/')&&!p.url.startsWith('/actualites/'));
 const choisir=onglets('Page du site',[...pages.map(p=>[p.url,nomPage(p.url)]),['communs','En-tête et pied de page']],url,'#textes/');
 const commun=t=>t.lieu==='En-tête'||t.lieu==='Pied de page',pg=pages.find(p=>p.url===(url==='communs'?'/':url));if(!pg)return [tete('Textes'),choisir,vide('Page introuvable.')];
 const usages=new Map();D.inventaire.pages.forEach(p=>p.textes.forEach(t=>usages.set(t.cle,(usages.get(t.cle)||0)+1)));
 let doc=null;const noeudDe=c=>doc&&[...doc.querySelectorAll('[data-t]')].find(n=>n.dataset.t.split(',').includes(c));
 const montrerTexte=(c,v)=>{const n=noeudDe(c);if(n&&n.dataset.t===c&&![...n.children].some(x=>!['EM','STRONG','BR'].includes(x.tagName)))n.replaceChildren(noeuds(v,doc));return n;};
 const ligne=t=>{
  const orig=D.inventaire.textes[t.cle],act=()=>C.get('texte|'+t.cle)?.data.texte??orig,c=zone(act(),{rows:'1','aria-label':t.nature+' : '+orig.slice(0,60)}),info=el('small'),retour=bouton('Remettre l’original',async()=>{await oublier('texte',t.cle);c.value=orig;montrerTexte(t.cle,orig);maj();},{cls:'b--nu'});
  const maj=()=>{const m=C.has('texte|'+t.cle);retour.hidden=!m;info.textContent=[t.nature,m&&'modifié',usages.get(t.cle)>1&&'présent sur '+usages.get(t.cle)+' pages'].filter(Boolean).join(' · ');};
  c.addEventListener('focus',()=>montrer(doc||document,montrerTexte(t.cle,c.value)));c.addEventListener('input',()=>{A.modifie(true);montrerTexte(t.cle,c.value);});
  c.addEventListener('change',async()=>{try{const v=c.value.trim();if(!v){c.value=act();note('Un texte ne peut pas être vide : l’ancien est conservé.',true);}else if(v===orig)C.has('texte|'+t.cle)&&await oublier('texte',t.cle);else if(v!==act())await enregistrer('texte',t.cle,{texte:v});if(v)note('Texte enregistré.');A.modifie(false);maj();}catch(e){note(e.message,true);}});
  maj();return el('div',{class:'texte-ligne','data-cherche':orig.toLowerCase()},el('div',{class:'texte-info'},info,retour),c);
 };
 const l=pg.textes.filter(t=>url==='communs'?commun(t):!commun(t)),lieux=[...new Set(l.map(t=>t.lieu))],q=texte('',{type:'search',placeholder:'Rechercher un texte sur cette page…','aria-label':'Rechercher un texte'});
 const groupes=lieux.map(x=>el('section',{class:'bloc'},el('h2',{text:x}),l.filter(t=>t.lieu===x).map(ligne)));
 q.addEventListener('input',()=>{const m=q.value.trim().toLowerCase();groupes.forEach(g=>{let n=0;g.querySelectorAll('.texte-ligne').forEach(e=>{e.hidden=Boolean(m)&&!e.dataset.cherche.includes(m)&&!e.querySelector('textarea').value.toLowerCase().includes(m);if(!e.hidden)n++;});g.hidden=!n;});});
 let seo=null;if(url!=='communs'){const [t0,d0]=D.inventaire.metas[url],m=()=>C.get('meta|'+url)?.data||{},t=texte(m().titre||t0,{maxlength:'90'}),d=zone(m().description||d0,{maxlength:'300'});
  const garder=async()=>{const v={...(t.value.trim()&&t.value.trim()!==t0?{titre:t.value.trim()}:{}),...(d.value.trim()&&d.value.trim()!==d0?{description:d.value.trim()}:{})};try{Object.keys(v).length?await enregistrer('meta',url,v):C.has('meta|'+url)&&await oublier('meta',url);note('Enregistré.');}catch(e){note(e.message,true);}};t.addEventListener('change',garder);d.addEventListener('change',garder);
  seo=el('section',{class:'bloc'},el('h2',{text:'Dans les résultats Google'}),champ('Titre',t,'Environ 60 caractères affichés.'),champ('Description',d,'Environ 155 caractères affichés.'));}
 const page=pageReelle(pg.url,x=>{doc=x;l.forEach(t=>{const v=C.get('texte|'+t.cle);if(v)montrerTexte(t.cle,v.data.texte);});});
 return [tete('Textes','Cliquez dans un texte : il est encadré sur la page. Il s’enregistre quand vous passez au suivant.'),choisir,el('p',{class:'aide',text:'*mot* met en couleur ou en italique, **mot** met en gras, la touche Entrée va à la ligne.'}),el('div',{class:'deux'},el('div',{},q,groupes,seo),page)];
};

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------
const BLOCS={texte:'Texte',titre:'Titre',photo:'Photo',liste:'Liste à points',citation:'Citation',bouton:'Bouton',produits:'Produits'};
A.vues.articles=async id=>{
 if(id)return editeurArticle(id);
 const l=liste('article').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))),auj=new Date().toLocaleDateString('fr-CA');
 return [tete('Articles','La page « Actualités » et son lien dans le menu apparaissent dès le premier article visible.',el('a',{class:'b',href:'#articles/nouveau'},ico('plus'),el('span',{text:'Écrire un article'}))),l.length?el('div',{class:'lignes'},l.map(a=>el('div',{class:'ligne'},el('a',{class:'ligne-photo',href:'#articles/'+a.id,tabindex:'-1','aria-hidden':'true'},vignette(a.image)),el('div',{class:'ligne-texte'},el('a',{href:'#articles/'+a.id},el('strong',{text:a.titre})),el('small',{text:a.date?jour(a.date):''})),badge(a._etat==='masque'?'Brouillon':a.date>auj?'Programmé':'Visible',a._etat!=='masque'&&!(a.date>auj)?'badge--ok':''),el('a',{class:'b b--clair',href:'#articles/'+a.id},el('span',{text:'Modifier'}))))):vide('Aucun article pour le moment.')];
};
function editeurArticle(id){
 const neuf=id==='nouveau',src=neuf?null:liste('article').find(a=>a.id===id);if(!neuf&&!src)return [tete('Article introuvable')];
 const a=neuf?{titre:'',resume:'',date:new Date().toLocaleDateString('fr-CA'),blocs:[{type:'texte',texte:''}]}:copie(nu(src));let etat=src?._etat||'masque';const t=()=>A.modifie(true);
 const lier=(c,o,k)=>{c.addEventListener('input',()=>{o[k]=c.value;t();});return c;};
 const titre=lier(texte(a.titre,{required:true,maxlength:'120'}),a,'titre'),et=choix([['masque','Brouillon'],['en_ligne','Visible sur le site']],etat);et.addEventListener('change',()=>{etat=et.value;t();});
 const photoZone=(o,titreP,redessiner)=>{const z=depot(el('div',{class:'photo photo--large',tabindex:'0',role:'button','aria-label':titreP},vignette(o.image||o.src),el('span',{class:'photo-aide',text:'Glissez une photo ici'})),async f=>{const r=await envoyerPhoto(f);if(o===a)a.image=r.src;else o.src=r.src;o.l=r.l;o.h=r.h;t();redessiner();});z.addEventListener('click',e=>{if(!e.target.closest('input'))z.choisir();});z.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();z.choisir();}});return z;};
 const une=el('div'),blocs=el('div',{class:'blocs'});
 const dUne=()=>mettre(une,photoZone(a,'Photo principale',dUne),champ('Description de la photo',lier(texte(a.alt,{maxlength:'200'}),a,'alt')));
 const corps=b=>b.type==='photo'?[photoZone(b,'Photo',dBlocs),champ('Description de la photo',lier(texte(b.alt,{maxlength:'200'}),b,'alt')),champ('Légende (facultatif)',lier(texte(b.legende,{maxlength:'200'}),b,'legende'))]:b.type==='bouton'?el('div',{class:'grille'},champ('Texte du bouton',lier(texte(b.texte,{maxlength:'60'}),b,'texte')),champ('Adresse',lier(texte(b.lien,{maxlength:'300',placeholder:'/solutions/ ou https://…'}),b,'lien'))):b.type==='produits'?el('div',{class:'liste-coches'},liste('produit').filter(p=>p._etat==='en_ligne').map(p=>coche(p.name,(b.ids||[]).includes(p.id),on=>{b.ids=on?[...(b.ids||[]),p.id]:b.ids.filter(x=>x!==p.id);t();}))):b.type==='citation'?[champ('Citation',lier(zone(b.texte),b,'texte')),champ('Auteur (facultatif)',lier(texte(b.auteur,{maxlength:'100'}),b,'auteur'))]:b.type==='titre'?lier(texte(b.texte,{maxlength:'160','aria-label':'Titre'}),b,'texte'):lier(zone(b.texte,{rows:'5','aria-label':BLOCS[b.type]}),b,'texte');
 function dBlocs(){mettre(blocs,...a.blocs.map((b,i)=>el('div',{class:'bloc-article'},el('header',{},el('strong',{text:BLOCS[b.type]}),el('span',{class:'ordre'},bouton('',()=>{a.blocs.splice(i-1,0,a.blocs.splice(i,1)[0]);t();dBlocs();},{cls:'b--nu'+(i?'':' invisible'),icone:'haut',titre:'Monter'}),bouton('',()=>{a.blocs.splice(i+1,0,a.blocs.splice(i,1)[0]);t();dBlocs();},{cls:'b--nu'+(i<a.blocs.length-1?'':' invisible'),icone:'bas',titre:'Descendre'}),bouton('',()=>{a.blocs.splice(i,1);t();dBlocs();},{cls:'b--nu',icone:'croix',titre:'Retirer ce bloc'}))),corps(b))),el('div',{class:'ajouts'},el('span',{text:'Ajouter :'}),Object.entries(BLOCS).map(([k,n])=>bouton(n,()=>{a.blocs.push({type:k,...(k==='produits'?{ids:[]}:{})});t();dBlocs();},{cls:'b--clair'}))));}
 dUne();dBlocs();
 const sauver=async()=>{if(!titre.reportValidity())return;const cle=neuf?libre('article',a.titre):id;await enregistrer('article',cle,a,{etat});A.modifie(false);note(etat==='masque'?'Brouillon enregistré.':'Article enregistré. Publiez pour le mettre en ligne.');if(neuf)location.hash='#articles/'+cle;};
 return [el('a',{class:'retour',href:'#articles'},ico('retour'),'Tous les articles'),tete(neuf?'Nouvel article':a.titre),el('section',{class:'bloc'},el('div',{class:'grille'},champ('Titre',titre,null,'plein'),champ('Résumé',lier(zone(a.resume,{maxlength:'300'}),a,'resume'),'Affiché dans la liste et dans Google.','plein'),champ('Date',lier(texte(a.date,{type:'date'}),a,'date'),'Une date future programme l’article.'),champ('État',et)),el('h3',{text:'Photo principale'}),une),el('section',{class:'bloc'},el('h2',{text:'Contenu'}),el('p',{class:'aide',text:'Une ligne vide sépare deux paragraphes. *mot* italique, **mot** gras, [texte](adresse) pour un lien.'}),blocs),el('div',{class:'pied'},bouton('Enregistrer l’article',sauver),!neuf&&bouton('Supprimer',async()=>{if(await confirmer('Supprimer cet article ?',a.titre,'Supprimer')){await oublier('article',id);A.modifie(false);location.hash='#articles';}},{cls:'b--danger-clair'}))];
}

// ---------------------------------------------------------------------------
// Réglages et équipe
// ---------------------------------------------------------------------------
A.vues.reglages=async()=>{
 const base=D.depot.config,e={...base,...(C.get('reglage|entreprise')?.data||{})},an=copie(C.get('reglage|annonce')?.data)||{};
 const CH=[['email','E-mail de contact','email'],['phone','Téléphone','tel'],['company','Raison sociale'],['legalStatus','Forme juridique et capital'],['address','Adresse'],['registration','Immatriculation'],['vat','N° de TVA'],['director','Directeur de la publication'],['privacyContact','E-mail pour les données personnelles','email'],['hostLegal','Hébergeur']],LONG=[['retention','Durée de conservation des données'],['legalBasis','Base juridique'],['recipients','Destinataires des données'],['internationalTransfers','Transferts hors de l’Union européenne'],['rightsText','Droits des personnes']];
 const c={};CH.forEach(([k,,t])=>c[k]=texte(e[k],{type:t||'text',maxlength:'300'}));LONG.forEach(([k])=>c[k]=zone(e[k],{maxlength:'2000'}));c.vatRate=nombre(e.vatRate,{max:'50',step:'0.1',required:true});
 const sauverE=async()=>{if(Object.values(c).some(x=>!x.reportValidity()))return;const d={};for(const[k,x]of Object.entries(c)){const v=k==='vatRate'?Number(x.value):x.value.trim();if(v!==base[k])d[k]=v;}if('vatRate' in d&&d.vatRate!==tva()&&!(await confirmer('Changer le taux de TVA ?','Tous les prix HT du site sont recalculés avec '+d.vatRate+' %.','Changer le taux')))return;Object.keys(d).length?await enregistrer('reglage','entreprise',d):C.has('reglage|entreprise')&&await oublier('reglage','entreprise');A.modifie(false);note('Réglages enregistrés. Publiez pour les mettre en ligne.');};
 const on=coche('Afficher le bandeau en haut de toutes les pages',an.actif),tx=texte(an.texte,{maxlength:'160'}),bt=texte(an.bouton,{maxlength:'40',placeholder:'Exemple : Voir les offres'}),li=texte(an.lien,{maxlength:'300',placeholder:'/solutions/'}),de=texte(an.debut,{type:'date'}),fi=texte(an.fin,{type:'date'});
 const z=[el('section',{class:'bloc'},el('h2',{text:'Bandeau d’annonce'}),el('p',{class:'aide',text:'Un message court : salon, fermeture, nouveauté.'}),el('div',{class:'grille'},on,champ('Message',tx,null,'plein'),champ('Texte du lien (facultatif)',bt),champ('Adresse du lien',li),champ('À partir du',de),champ('Jusqu’au (inclus)',fi)),el('div',{class:'actions'},bouton('Enregistrer l’annonce',async()=>{if(on.input.checked&&!tx.value.trim())throw new Error('Écrivez le message à afficher.');await enregistrer('reglage','annonce',{actif:on.input.checked,texte:tx.value.trim(),bouton:bt.value.trim(),lien:li.value.trim(),debut:de.value||null,fin:fi.value||null});A.modifie(false);note('Annonce enregistrée. Publiez pour la mettre en ligne.');}))),
  el('section',{class:'bloc'},el('h2',{text:'Coordonnées et TVA'}),el('div',{class:'grille'},champ('Taux de TVA (%)',c.vatRate,'Sert à calculer les prix HT.'),CH.map(([k,l])=>champ(l,c[k]))),el('details',{},el('summary',{text:'Textes de la politique de confidentialité'}),el('div',{class:'grille'},LONG.map(([k,l])=>champ(l,c[k],null,'plein')))),el('div',{class:'actions'},bouton('Enregistrer les réglages',sauverE)))];
 z.forEach(x=>x.addEventListener('input',()=>A.modifie(true)));return [tete('Réglages','Ces informations alimentent le pied de page, les mentions légales et la confidentialité.'),z];
};
const MODELES=[['Utilisateur : photos et textes',['visuels','textes','articles']],['Utilisateur : catalogue',['produits','visuels']],['Utilisateur : relation clients',['demandes']],['Utilisateur : lecture des statistiques',['statistiques']],['Utilisateur : tout sauf l’équipe',DROITS.map(d=>d[0])]];
A.vues.equipe=async()=>{
 const rows=await api('/rest/v1/equipe?select=*&order=role,nom');
 const editer=async m=>{
  const moi=m?.email===A.email,n=texte(m?.nom,{required:true,maxlength:'120'}),e=texte(m?.email,{type:'email',required:true,maxlength:'200',disabled:Boolean(m)}),r=choix([['utilisateur','Utilisateur : accès choisis ci-dessous'],['admin','Administrateur : accès à tout']],m?.role||'utilisateur',{disabled:moi}),cases=DROITS.map(([k,t,a])=>{const c=coche(t,m?.droits?.includes(k));c.dataset.d=k;c.append(el('small',{text:a}));return c;}),actif=coche('Compte actif',m?m.actif:true);if(moi)actif.input.disabled=true;
  const mod=choix([['','Choisir un modèle…'],...MODELES.map((x,i)=>[i,x[0]])],'');mod.addEventListener('change',()=>{if(mod.value!=='')cases.forEach(c=>{c.input.checked=MODELES[mod.value][1].includes(c.dataset.d);});});
  const zoneD=el('div',{class:'plein'},champ('Modèle d’accès',mod),el('div',{class:'droits'},cases)),maj=()=>{zoneD.hidden=r.value==='admin';};r.addEventListener('change',maj);maj();
  const lien=m?null:coche('Envoyer tout de suite le lien de connexion par e-mail',true);
  const ok=await dialogue(m?'Accès de '+(m.nom||m.email):'Ajouter un collaborateur',el('div',{class:'grille'},champ('Prénom et nom',n),champ('Adresse e-mail',e,m?null:'Il se connecte avec cette adresse, sans mot de passe.'),champ('Type d’accès',r,null,'plein'),zoneD,m?actif:lien),f=>[bouton('Annuler',()=>f(null),{cls:'b--clair'}),bouton(m?'Enregistrer':'Ajouter',()=>{if(!n.reportValidity()||!e.reportValidity())return;if(r.value==='utilisateur'&&!cases.some(c=>c.input.checked))throw new Error('Cochez au moins un accès.');f(true);})]);
  if(!ok)return;const body={nom:n.value.trim(),role:r.value,droits:r.value==='admin'?[]:cases.filter(c=>c.input.checked).map(c=>c.dataset.d),actif:m?actif.input.checked:true},mail=e.value.trim().toLowerCase();
  await(m?patch('equipe','email',m.email,body):api('/rest/v1/equipe',{method:'POST',prefer:'return=minimal',body:{...body,email:mail}}));
  if(lien?.input.checked){try{await A.envoyerLien(mail);note('Accès créé. Le lien de connexion est parti à '+mail+'.');}catch(x){note('Accès créé, mais l’e-mail n’est pas parti : '+x.message,true);}}else note('Accès enregistré.');await afficher();
 };
 return [tete('Équipe et accès','Collaborateurs de BBD autorisés à entrer dans ce back-office. Les professionnels clients ont leur propre espace et n’apparaissent pas ici.',bouton('Ajouter un collaborateur',()=>editer(null),{icone:'plus'})),el('div',{class:'lignes'},rows.map(m=>el('div',{class:'ligne'},el('div',{class:'ligne-texte'},el('strong',{text:(m.nom||m.email)+(m.email===A.email?' (vous)':'')}),el('small',{text:m.email}),el('small',{text:m.role==='admin'?'Tous les accès':DROITS.filter(d=>m.droits.includes(d[0])).map(d=>d[1]).join(', ')})),badge(m.role==='admin'?'Administrateur':'Utilisateur',m.role==='admin'?'badge--ok':''),!m.actif&&badge('Désactivé'),bouton('Renvoyer le lien',async()=>{await A.envoyerLien(m.email);note('Lien de connexion envoyé à '+m.email+'.');},{cls:'b--nu'}),bouton('Modifier',()=>editer(m),{cls:'b--clair'}),m.email!==A.email&&bouton('',async()=>{if(await confirmer('Retirer cet accès ?',(m.nom||m.email)+' ne pourra plus entrer dans le back-office.','Retirer')){await api('/rest/v1/equipe?email=eq.'+encodeURIComponent(m.email),{method:'DELETE',prefer:'return=minimal'});await afficher();}},{cls:'b--nu',icone:'croix',titre:'Retirer '+(m.nom||m.email)})))),!rows.some(r=>r.email===A.email)&&el('p',{class:'aide',text:'Votre accès vient de la mise en service du site ('+A.email+').'})];
};

// ---------------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------------
function connexion(message){
 const e=texte('',{type:'email',required:true,autocomplete:'email',maxlength:'200'});const f=el('form',{class:'porte-form'},champ('Votre adresse e-mail',e),bouton('Recevoir mon lien de connexion',null,{type:'submit'}));
 f.addEventListener('submit',async x=>{x.preventDefault();if(!f.reportValidity())return;const b=f.querySelector('button');b.disabled=true;try{await A.envoyerLien(e.value.trim().toLowerCase());f.replaceWith(el('p',{text:'Un lien de connexion vient d’être envoyé à '+e.value.trim()+'. Ouvrez-le sur cet appareil.'}));}catch(err){note(err.message,true);}finally{b.disabled=false;}});
 porte.replaceChildren(message||'Réservé aux collaborateurs de BBD Officiel. Vous recevez un lien de connexion par e-mail, sans mot de passe.');porte.after(f,el('p',{class:'porte-autre'},'Vous êtes un professionnel client ? ',el('a',{href:'/espace-pro/',text:'Ouvrir l’espace pro'})));
}
(async()=>{
 try{
  if(!(await A.session()))return connexion(A.lienExpire?'Ce lien de connexion n’est plus valable. Demandez-en un nouveau.':'');
  const [u,acces]=await Promise.all([api('/auth/v1/user'),rpc('mon_acces')]);A.email=String(u.email).toLowerCase();
  if(!acces){porte.textContent='L’adresse '+A.email+' ne fait pas partie de l’équipe BBD. Demandez votre accès à un administrateur.';porte.after(el('div',{class:'actions'},el('a',{class:'b b--clair',href:'/espace-pro/'},el('span',{text:'Aller à l’espace pro'})),bouton('Utiliser une autre adresse',A.deconnexion)));return;}
  A.acces=acces;await charger();cadre();addEventListener('hashchange',aller);await aller();
 }catch(e){porte.textContent=e.message;porte.after(bouton('Réessayer',()=>location.reload()));}
})();
})();
