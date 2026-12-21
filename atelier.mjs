// Atelier : démonstration complète du back-office et de l'espace pro sur cet ordinateur, sans internet ni compte.
// Imite les fonctions de Supabase utilisées par le site ; les vraies règles de sécurité sont dans supabase/*.sql.
// Données d'essai dans .atelier/ (jamais publiées). Lancement : npm run atelier (npm run atelier -- --neuf pour repartir des données d'essai)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const PORT=Number(process.env.PORT)||4180,BASE='http://127.0.0.1:'+PORT,DIR=path.resolve('.atelier'),MEDIAS=path.join(DIR,'medias'),BD=path.join(DIR,'base.json'),PUB=path.join(DIR,'publication.json'),root=path.resolve('dist');
fs.mkdirSync(MEDIAS,{recursive:true});
const uid=()=>crypto.randomUUID(),maintenant=()=>new Date().toISOString();

// ---- Données d'essai ----
function exemple(){
 const pro=uid(),pro2=uid(),il=j=>new Date(Date.now()-j*864e5).toISOString();
 const b={equipe:[{email:'admin@bbd.test',nom:'Administrateur',role:'admin',droits:[],actif:true},{email:'photos@bbd.test',nom:'Collaborateur photos',role:'utilisateur',droits:['visuels','textes','articles'],actif:true}],
  membres:[{user_id:pro,email:'pro@exemple.test',nom:'Exemple Validé',structure:'Élevage d’essai',profil:'eleveur',telephone:'',site:'',statut:'valide',note:null,remise_pro:5,created_at:il(20)},{user_id:pro2,email:'club@exemple.test',nom:'Exemple En attente',structure:'Club d’essai',profil:'club',telephone:'',site:'',statut:'en_attente',note:null,remise_pro:0,created_at:il(1)}],
  requests:[{id:uid(),user_id:pro,client_email:'pro@exemple.test',reference:'BBD-ESSAI-1',status:'devis_envoye',objet:'Sélection : Parka Élysée',message:'Demande fictive de démonstration.',structure:'Élevage d’essai',profil:'eleveurs',famille:'textiles',amount_ttc:276,utiliser_cagnotte:false,created_at:il(6)}],
  avantages:[{id:uid(),titre:'Avantage fictif de démonstration',description:'Exemple à remplacer par vos vraies offres réservées aux professionnels.',code:'ESSAI',profil:null,debut:null,fin:null,actif:true,created_at:il(10)}],
  parrainages:[{id:uid(),email:'pro@exemple.test',code:'ELEVAGE-ESSAI',statut:'actif',cagnotte:24.5,note:null,created_at:il(12)}],contenus:[],publications:[],visites:[],users:[{id:pro,email:'pro@exemple.test'},{id:pro2,email:'club@exemple.test'}]};
 // Visites fictives, pour voir à quoi ressemblent les statistiques.
 let g=7;const r=()=>(g=(g*16807)%2147483647)/2147483647,pick=l=>l[Math.floor(r()*l.length)];
 const sec={'/':['Votre monde canin, à vos couleurs.','Nos rayons','Les tenues de votre équipe','Friandises naturelles','Le confort des chiens','Les détails créent l’esprit d’équipe.','Vous êtes…','De la sélection au suivi.','Les réponses utiles.']},prod=JSON.parse(fs.readFileSync('data/products.json','utf8')).slice(0,8).map(p=>p.id);
 for(let j=45;j>=0;j--)for(let k=0;k<3+Math.floor(r()*9);k++){
  const vis=uid(),src=pick(['','','','google.com','instagram.com','facebook.com']),app=pick(['mobile','mobile','mobile','ordinateur','ordinateur','tablette']),camp=r()<.08?'salon-essai':'';let t=Date.now()-j*864e5-r()*6e7;
  const p=pick(prod),ch=['/'];if(r()<.7)ch.push(pick(['/solutions/','/solutions/textiles/','/solutions/recompenses/']));if(r()<.5)ch.push('/produits/'+p+'/');const aj=ch.length>2&&r()<.45;if(aj&&r()<.7)ch.push('/devis/');if(ch.at(-1)==='/devis/'&&r()<.45)ch.push('/merci/');
  ch.forEach((page,i)=>{const prof=Math.round(20+r()*80),s=sec[page]||[],d=Math.round(5+r()*90);b.visites.push({id:uid(),visite:vis,page,titre:'',source:src,campagne:camp,appareil:app,arrivee:new Date(t).toISOString(),duree:d,profondeur:prof,blocs:s.slice(0,Math.ceil(s.length*prof/100)),clics:ch[i+1]?[[page==='/'?pick(['Voir le catalogue','Textiles','Friandises']):'Ouvrir',ch[i+1]]]:[],actions:[...(page.startsWith('/produits/')&&aj?[['selection',p]]:[]),...(page==='/merci/'?[['demande','']]:[]),...(page==='/solutions/'&&r()<.4?[pick([['recherche','parka',1],['recherche','sabot',1],['recherche','laisse',0]])]:[])]});t+=d*1000;});
 }
 return b;
}
let bd=fs.existsSync(BD)&&!process.argv.includes('--neuf')?JSON.parse(fs.readFileSync(BD,'utf8')):exemple();
const garder=()=>fs.writeFileSync(BD,JSON.stringify(bd));garder();

// ---- Génération du site avec les contenus publiés ----
function generer(){
 const p=bd.publications.at(-1),env={...process.env,BBD_ATELIER:'1',SUPABASE_URL:BASE,SUPABASE_ANON_KEY:'cle-publique-de-demonstration',BBD_MEDIAS:MEDIAS,BBD_CONTENU:PUB};
 fs.writeFileSync(PUB,JSON.stringify(p?{id:p.id,le:p.created_at,contenu:p.contenu}:null));
 execFileSync(process.execPath,['build.mjs'],{stdio:'inherit',env});
}
generer();

// ---- Droits : mêmes principes que supabase/back-office.sql ----
const TYPE={produit:'produits',rayon:'produits',catalogue:'produits',formule:'produits',visuel:'visuels',texte:'textes',meta:'textes',article:'articles',reglage:'reglages'};
const qui=req=>{const t=(req.headers.authorization||'').replace('Bearer ','');const e=t.startsWith('essai:')?t.slice(6):null;return e&&bd.users.find(u=>u.email===e)||null;};
const droits=u=>{const m=u&&bd.equipe.find(x=>x.email===u.email&&x.actif);return {equipe:Boolean(m),admin:m?.role==='admin',a:d=>Boolean(m&&(m.role==='admin'||m.droits.includes(d))),m};};
const valide=u=>Boolean(u)&&(droits(u).admin||bd.membres.some(m=>m.user_id===u.id&&m.statut==='valide'));
function peut(table,row,action,u){
 const d=droits(u),moi=Boolean(u)&&u.id===row.user_id,jour=maintenant().slice(0,10);
 switch(table){
  case 'equipe':return d.admin||(action==='lire'&&row.email===u?.email);
  case 'contenus':return action==='lire'?d.equipe:d.a(TYPE[row.type]);
  case 'publications':return action==='lire'&&d.equipe;
  case 'visites':return action==='lire'&&d.a('statistiques');
  case 'membres':return action==='ajouter'?moi&&row.statut==='en_attente'&&!Number(row.remise_pro):d.a('demandes')||(action==='lire'&&moi);
  case 'requests':return action==='ajouter'?moi&&valide(u)&&row.status==='recue':d.a('demandes')||(action==='lire'&&moi);
  case 'parrainages':return d.a('demandes')||(action==='lire'&&row.email===u?.email);
  case 'avantages':{if(d.a('demandes'))return true;const m=bd.membres.find(x=>x.user_id===u?.id&&x.statut==='valide');return action==='lire'&&Boolean(m)&&row.actif&&(!row.debut||row.debut<=jour)&&(!row.fin||row.fin>=jour)&&(!row.profil||row.profil===m.profil);}
 }
 return false;
}
const DEFAUT={membres:u=>({user_id:u?.id,email:u?.email,statut:'en_attente',note:null,remise_pro:0}),requests:u=>({id:uid(),user_id:u?.id,client_email:u?.email,status:'recue',reference:'BBD-'+Date.now().toString(36).toUpperCase()}),avantages:()=>({id:uid(),actif:true}),parrainages:()=>({id:uid(),statut:'actif',cagnotte:0}),equipe:()=>({actif:true,droits:[],role:'utilisateur'})};
const CLE={equipe:['email'],membres:['user_id'],contenus:['type','cle'],parrainages:['email']};
const erreur=(code,m)=>Object.assign(new Error(m),{code}),refus=m=>erreur(403,m||'new row violates row-level security policy');

function rest(req,table,params,body,u){
 const t=bd[table];if(!t||table==='users')throw erreur(404,'Table inconnue');
 let rows=t.filter(r=>peut(table,r,req.method==='GET'?'lire':req.method==='DELETE'?'retirer':'modifier',u));
 for(const[k,v]of params){if(['select','order','limit','offset','on_conflict'].includes(k))continue;const m=v.match(/^(eq|gte|lt)\.(.*)$/);if(m)rows=rows.filter(r=>m[1]==='eq'?String(r[k])===m[2]:m[1]==='gte'?String(r[k])>=m[2]:String(r[k])<m[2]);}
 if(req.method==='GET'){
  for(const o of(params.get('order')||'').split(',').filter(Boolean).reverse()){const[k,s]=o.split('.');rows=[...rows].sort((a,b)=>(a[k]>b[k]?1:a[k]<b[k]?-1:0)*(s==='desc'?-1:1));}
  const f=params.get('select'),i=Number(params.get('offset')||0);rows=rows.slice(i,i+Number(params.get('limit')||1000));
  return f&&f!=='*'?rows.map(r=>Object.fromEntries(f.split(',').map(k=>[k,r[k]??null]))):rows;
 }
 if(req.method==='POST'){
  const neuf={...DEFAUT[table]?.(u),created_at:maintenant(),updated_at:maintenant(),...body};if(table==='contenus')neuf.updated_by=u?.email;
  if(!peut(table,neuf,'ajouter',u))throw refus();
  const c=CLE[table],i=c?t.findIndex(r=>c.every(k=>r[k]===neuf[k])):-1;
  if(i>=0){if(!/merge-duplicates/.test(req.headers.prefer||''))throw erreur(409,'duplicate key value violates unique constraint');t[i]={...t[i],...neuf};}else t.push(neuf);
  garder();return [neuf];
 }
 if(table==='equipe')for(const r of rows){
  const reste=req.method==='PATCH'&&(body.role??r.role)==='admin'&&(body.actif??r.actif);
  if(r.role==='admin'&&r.actif&&!reste){if(r.email===u.email)throw erreur(400,'Vous ne pouvez pas retirer votre propre accès administrateur.');if(!t.some(x=>x!==r&&x.role==='admin'&&x.actif))throw erreur(400,'Il faut garder au moins un administrateur.');}
 }
 if(req.method==='PATCH')rows.forEach(r=>Object.assign(r,body,{updated_at:maintenant()}));else if(req.method==='DELETE')bd[table]=t.filter(r=>!rows.includes(r));
 garder();return rows;
}
function rpc(nom,body,u){
 const d=droits(u);
 switch(nom){
  case 'mon_acces':return d.equipe?{admin:d.admin,nom:d.m.nom,droits:d.m.droits}:null;
  case 'is_admin':return d.admin;
  case 'est_valide':return valide(u);
  case 'publier':{if(!d.a('publier'))throw refus('Vous n’avez pas le droit de publier.');const id=(bd.publications.at(-1)?.id||0)+1;bd.publications.push({id,note:body.note||null,created_at:maintenant(),created_by:u.email,contenu:bd.contenus.map(({type,cle,data,etat,ordre})=>({type,cle,data,etat,ordre:ordre??null}))});garder();return id;}
  case 'restaurer':{if(!d.admin)throw refus('Seul un administrateur peut revenir en arrière.');const p=bd.publications.find(x=>x.id===body.version);if(!p)throw refus('Publication introuvable.');bd.contenus=p.contenu.map(x=>({...x,updated_at:maintenant(),updated_by:u.email}));garder();return null;}
  case 'mesurer':{const v=body.v||{};if(!v.id||!/^\/[a-z0-9/_.-]*$/.test(v.page||''))return null;
   // Mêmes contrôles de forme que visite_conforme() dans supabase/securite.sql.
   const s=x=>typeof x==='string',l=Array.isArray;if(!l(v.blocs)||!l(v.clics)||!l(v.actions)||!v.blocs.every(s)||!v.clics.every(c=>l(c)&&s(c[0])&&s(c[1]))||!v.actions.every(a=>l(a)&&['selection','demande','recherche'].includes(a[0])&&s(a[1])))return null;
   const a=bd.visites.find(x=>x.id===v.id);if(a)Object.assign(a,v);else bd.visites.push({...v,arrivee:maintenant()});garder();return null;}
 }
 throw erreur(404,'Fonction inconnue');
}

// ---- Serveur : même règle de sécurité du navigateur (CSP) que la mise en ligne ----
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.xml':'application/xml','.txt':'text/plain','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
const CSP=fs.readFileSync('netlify.toml','utf8').match(/Content-Security-Policy = "([^"]+)"/)[1];
const connexion=(email,vers)=>{let u=bd.users.find(x=>x.email===email);if(!u){u={id:uid(),email};bd.users.push(u);garder();}return vers+'#access_token='+encodeURIComponent('essai:'+email)+'&refresh_token='+encodeURIComponent(email)+'&expires_in=86400';};
const ENTREES=[['admin@bbd.test','/admin/','Espace admin : administrateur','Tous les écrans du back-office'],['photos@bbd.test','/admin/','Espace admin : collaborateur photos','Accès limité aux visuels, textes et articles'],['pro@exemple.test','/espace-pro/','Espace pro : compte validé','Demandes, calculateurs, avantages'],['club@exemple.test','/espace-pro/','Espace pro : compte en attente','Ce que voit un professionnel avant validation']];
http.createServer(async(req,res)=>{
 const url=new URL(req.url,BASE),p=url.pathname,json=(c,v)=>{res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(v===undefined?'':JSON.stringify(v));};
 // Seules les pages de cet ordinateur peuvent utiliser l'atelier.
 if(req.headers.host!=='127.0.0.1:'+PORT||(req.headers.origin&&req.headers.origin!==BASE))return json(403,{message:'Accès refusé'});
 try{
  const morceaux=[];for await(const c of req)morceaux.push(c);const brut=Buffer.concat(morceaux),u=qui(req);
  const body=brut.length&&/json/.test(req.headers['content-type']||'')?JSON.parse(brut):{};
  if(p==='/atelier/'){res.writeHead(200,{'Content-Type':types['.html']});return res.end(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Atelier BBD</title><link rel="stylesheet" href="/assets/admin.css"><main class="porte"><h1>Atelier BBD</h1><p>Démonstration sur cet ordinateur, avec des données fictives. Choisissez qui vous êtes :</p>${ENTREES.map(([e,v,t,d])=>`<a class="tuile" href="${connexion(e,v)}"><b>${t}</b><small>${d}</small></a>`).join('')}<a href="/">Voir le site public</a></main>`);}
  if(p==='/auth/v1/user')return u?json(200,u):json(401,{message:'Session absente'});
  if(p==='/auth/v1/otp'){console.log('Lien de connexion pour '+body.email+' :\n'+connexion(String(body.email).toLowerCase(),url.searchParams.get('redirect_to')||BASE+'/espace-pro/'));return json(200,{});}
  if(p==='/auth/v1/token')return bd.users.some(x=>x.email===body.refresh_token)?json(200,{access_token:'essai:'+body.refresh_token,refresh_token:body.refresh_token,expires_in:86400}):json(400,{message:'Session expirée'});
  if(p==='/auth/v1/logout')return json(200,{});
  if(p==='/api/publier'){if(!droits(u).a('publier'))return json(403,{message:'Vous n’avez pas le droit de publier.'});generer();return json(200,{immediat:true});}
  if(p.startsWith('/rest/v1/rpc/'))return json(200,rpc(p.slice(13),body,u));
  if(p.startsWith('/rest/v1/')){const r=rest(req,p.slice(9),url.searchParams,body,u);return req.method==='GET'||/representation/.test(req.headers.prefer||'')?json(200,r):json(204);}
  const m=p.match(/^\/storage\/v1\/object\/(?:public\/)?medias\/([a-z0-9-]+\.(?:webp|jpg|png))$/);
  if(m){
   const f=path.join(MEDIAS,m[1]);
   if(req.method==='POST'){const d=droits(u);if(!['visuels','produits','articles'].some(d.a))throw refus();fs.writeFileSync(f,brut);return json(200,{Key:m[1]});}
   if(!fs.existsSync(f))return json(404,{});res.writeHead(200,{'Content-Type':types[path.extname(f)]});return fs.createReadStream(f).pipe(res);
  }
  if(p==='/espace-pro/admin/'){res.writeHead(301,{Location:'/admin/'});return res.end();}
  let file=path.resolve(root,'.'+decodeURIComponent(p));if(file!==root&&!file.startsWith(root+path.sep))return json(403,{});
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  let code=200;if(!fs.existsSync(file)){file=path.join(root,'404.html');code=404;}
  res.writeHead(code,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','Content-Security-Policy':CSP});fs.createReadStream(file).pipe(res);
 }catch(e){json(e.code>=400&&e.code<600?e.code:500,{message:e.message});}
}).listen(PORT,'127.0.0.1',()=>console.log('\nAtelier prêt : '+BASE+'/atelier/'));
