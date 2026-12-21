// Contenus modifiés depuis le back-office (/admin/) : lecture de la dernière publication et fusion avec les
// données du dépôt (data/*.json, textes et photos de build.mjs), qui restent la base de référence.
// Sans publication, le site est généré exactement comme avant.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const aujourdhui=()=>new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris'}).format(new Date());
const MEDIA=/^media:([a-z0-9-]+\.(?:webp|jpg|png))$/;
export const enPeriode=(x,jour=aujourdhui())=>(!x.debut||x.debut<=jour)&&(!x.fin||x.fin>=jour);

// Publication : fichier local (atelier de démonstration) ou fonction publique contenu_publie() de Supabase.
// Une erreur arrête la génération : mieux vaut garder le site en place que publier une version incomplète.
export async function lirePublication(supabase){
 if(process.env.BBD_CONTENU)return fs.existsSync(process.env.BBD_CONTENU)?JSON.parse(fs.readFileSync(process.env.BBD_CONTENU,'utf8')):null;
 if(!supabase)return null;
 const r=await fetch(supabase.url+'/rest/v1/rpc/contenu_publie',{method:'POST',headers:{apikey:supabase.key,'Content-Type':'application/json'},body:'{}'});
 if(r.status===404){console.warn('Back-office : fonction contenu_publie absente, exécuter supabase/schema.sql. Contenus du dépôt utilisés.');return null;}
 if(!r.ok)throw new Error('Contenus du back-office illisibles (code '+r.status+') : publication arrêtée, le site en ligne ne change pas.');
 return r.json();
}

// Aucun contenu saisi dans le back-office ne peut créer une balise ni sortir d'un attribut, où qu'il soit affiché.
const neutre=v=>v.replace(/</g,'‹').replace(/>/g,'›').replace(/"/g,'”');

export function fusionner({products,formulas,config,rayons,families},publication){
 const lignes=(publication?.contenu||[]).filter(x=>x&&typeof x.cle==='string'),medias=new Set();
 const resoudre=v=>{
  if(typeof v==='string'){const m=v.match(MEDIA);if(!m)return neutre(v);medias.add(m[1]);return '/assets/medias/'+m[1];}
  if(Array.isArray(v))return v.map(resoudre);
  return v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,resoudre(x)])):v;
 };
 const type=t=>lignes.filter(x=>x.type===t).map(x=>({...x,data:x.etat==='en_ligne'?resoudre(x.data||{}):{}}));
 // Remplace, masque ou ajoute les éléments d'une liste du dépôt, puis applique l'ordre choisi.
 const liste=(base,t)=>{
  const par=new Map(type(t).map(x=>[x.cle,x])),vus=new Set(base.map(x=>x.id));
  return [...base.filter(x=>!par.has(x.id)||par.get(x.id).etat==='en_ligne').map((x,i)=>par.has(x.id)?{...par.get(x.id).data,id:x.id,_o:par.get(x.id).ordre??i*10}:{...x,_o:i*10}),
   ...[...par.values()].filter(x=>!vus.has(x.cle)&&x.etat==='en_ligne').map(x=>({...x.data,id:x.cle,_o:x.ordre??1e6}))]
   .sort((a,b)=>a._o-b._o).map(({_o,...x})=>x);
 };
 const valide=x=>/^[a-z0-9-]{1,80}$/.test(x.id);
 const fiches=liste(products,'produit').filter(valide).map(p=>{
  const remise=p.remise&&Number(p.remise.valeur)>0&&enPeriode(p.remise)?p.remise:null;
  return {...p,confirmed:p.confirmed??true,taxStatus:p.taxStatus||'TTC',remiseActive:remise};
 });
 const catalogues=liste(families.map(([id,nom,accroche,description])=>({id,nom,accroche,description})),'catalogue').filter(valide);
 const connus=new Set(catalogues.map(c=>c.id));
 for(let i=fiches.length;i--;)if(!connus.has(fiches[i].family)){console.warn('Produit ignoré, catalogue inconnu : '+fiches[i].id);fiches.splice(i,1);}
 const base=rayons.map(([id,nom,catalogue,ids,mots])=>({id,nom,catalogue,ids,mots}));
 const rangs=liste(base,'rayon').filter(r=>valide(r)&&connus.has(r.catalogue)).map(r=>({...r,ids:base.find(b=>b.id===r.id)?.ids||[]}));
 const rayonDe=p=>p.rayon||base.find(r=>r.ids.includes(p.id))?.id;
 // Un produit dont le rayon a été supprimé reste visible dans un rayon « Autres » de son catalogue.
 for(const p of fiches)if(!rangs.some(r=>r.id===rayonDe(p)&&r.catalogue===p.family)){const id='autres-'+p.family;p.rayon=id;if(!rangs.some(r=>r.id===id))rangs.push({id,nom:'Autres',catalogue:p.family,ids:[],mots:''});}
 for(const r of rangs){const dans=fiches.filter(p=>rayonDe(p)===r.id).map(p=>p.id);r.ids=[...r.ids.filter(id=>dans.includes(id)),...dans.filter(id=>!r.ids.includes(id))];}
 const reglages=Object.fromEntries(type('reglage').filter(x=>x.etat==='en_ligne').map(x=>[x.cle,x.data]));
 // Les validations de lancement (…Approved, …Tested) ne se changent jamais depuis le back-office.
 const modifiables=['email','phone','company','address','registration','director','legalStatus','vat','privacyContact','retention','legalBasis','recipients','internationalTransfers','rightsText','hostLegal'];
 const entreprise=Object.fromEntries(Object.entries(reglages.entreprise||{}).filter(([k,v])=>modifiables.includes(k)&&typeof v==='string'));
 const tva=Number(reglages.entreprise?.vatRate);
 return {
  products:fiches,formulas:liste(formulas,'formule').filter(valide),
  config:{...config,...entreprise,...(Number.isFinite(tva)&&tva>=0&&tva<100?{vatRate:tva}:{})},
  families:catalogues.map(c=>[c.id,c.nom,c.accroche||'',c.description||'']),
  rayons:rangs.map(r=>[r.id,r.nom,r.catalogue,r.ids,r.mots||'']),
  articles:liste([],'article').filter(a=>valide(a)&&a.titre&&(!a.date||a.date<=aujourdhui())).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))),
  textes:new Map(type('texte').filter(x=>x.etat==='en_ligne'&&typeof x.data.texte==='string').map(x=>[x.cle,x.data.texte])),
  visuels:new Map(type('visuel').filter(x=>x.etat==='en_ligne'&&/^\/assets\/[\w./-]+$/.test(x.data.src||'')&&!x.data.src.includes('..')).map(x=>[x.cle,x.data])),
  metas:new Map(type('meta').filter(x=>x.etat==='en_ligne').map(x=>[x.cle,x.data])),
  reglages,medias,publication:publication?.id??null
 };
}

// Les photos déposées dans le back-office sont recopiées dans le site : aucun appel extérieur pour le visiteur.
export async function copierMedias(medias,supabase,dist){
 if(!medias.size)return;const dir=path.join(dist,'assets','medias');fs.mkdirSync(dir,{recursive:true});
 for(const nom of medias){
  if(process.env.BBD_MEDIAS){fs.copyFileSync(path.join(process.env.BBD_MEDIAS,nom),path.join(dir,nom));continue;}
  const r=await fetch(`${supabase.url}/storage/v1/object/public/medias/${nom}`);
  if(!r.ok)throw new Error('Photo introuvable dans le back-office : '+nom);
  fs.writeFileSync(path.join(dir,nom),Buffer.from(await r.arrayBuffer()));
 }
}

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lire=s=>s.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
// Écriture simple du back-office : *italique*, **gras**, retour à la ligne, [lien](adresse).
export const lienSur=u=>/^(https:\/\/|\/(?!\/)|mailto:|tel:|#)[^\s"<>]*$/.test(u)?u:'/';
export const riche=(t,liens=false)=>{
 let s=esc(String(t).trim()).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/\r?\n/g,'<br>');
 if(liens)s=s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(_,a,u)=>`<a class="inline-link" href="${esc(lienSur(lire(u)))}">${a}</a>`);
 return s;
};
const simple=h=>lire(h.replace(/<br>/g,'\n').replace(/<\/?strong>/g,'**').replace(/<\/?em>/g,'*'));
export const cleTexte=h=>crypto.createHash('sha1').update(h.trim().replace(/\s+/g,' ')).digest('hex').slice(0,12);

const VIDE=/^<(?:img|input|br|meta|link|hr|source|wbr)\b/i,FORMAT=/^<(?:\/?(?:em|strong)|br)>$/;
const GERE=/\b(?:pcard|product-layout|article-corps|article-tete|preview-banner|annonce|mk-count|formula-body|mk-toast)\b/;
const NOMS={h1:'Grand titre',h2:'Titre',h3:'Sous-titre',summary:'Question',button:'Bouton',li:'Liste',label:'Champ',legend:'Titre du formulaire',figcaption:'Légende',dt:'Intitulé',dd:'Explication',strong:'Point fort',small:'Précision'};

// Parcourt une page générée : applique les textes et visuels modifiés, et dresse l'inventaire utilisé par le back-office.
// Chaque texte est repéré par l'empreinte de sa version d'origine ; chaque visuel par sa page, son fichier et son rang.
export function personnaliser(url,html,{textes,visuels},inventaire,reperes){
 const debut=html.indexOf('<body>')+6,jetons=html.slice(debut).match(/<(script|svg|select|textarea)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)||[];
 const pile=[],sortie=[],rangs={},page={url,textes:[],visuels:[]};
 let section='Haut de page',suite=[],attente=null;
 const lieu=()=>pile.some(x=>x.nom==='header')?'En-tête':pile.some(x=>x.nom==='footer')?'Pied de page':section;
 const gere=()=>pile.some(x=>x.gere);
 const vider=()=>{
  if(!suite.length)return;const brut=suite.join('');suite=[];
  const parent=pile.at(-1),texte=brut.replace(/<br>/g,' ').replace(/<[^>]+>/g,'').replace(/ +/g,' ').trim();
  const equilibre=['em','strong'].every(t=>brut.split('<'+t+'>').length===brut.split('</'+t+'>').length);
  if(!parent||!texte){sortie.push(brut);return;}
  if(!/\p{L}/u.test(texte)||gere()||!equilibre||/^(?:Les )?\d+ référence|^©|^\//.test(texte)){parent.cles.push('');sortie.push(brut);return;}
  const cle=cleTexte(brut);parent.cles.push(cle);
  if(/^h[12]$/.test(parent.nom)&&!pile.some(x=>x.nom==='header'||x.nom==='footer'))section=texte;
  const classe=parent.classe||'';
  const nature=/\bbtn\b/.test(classe)?'Bouton':NOMS[parent.nom]||(parent.nom==='a'?'Lien':'Texte');
  if(!page.textes.some(x=>x.cle===cle))page.textes.push({cle,lieu:lieu(),nature});
  inventaire.textes[cle]??=simple(brut.trim());
  const neuf=textes.get(cle),bords=brut.match(/^(\s*)[\s\S]*?(\s*)$/);
  sortie.push(neuf===undefined?brut:bords[1]+riche(neuf)+bords[2]);
 };
 for(const j of jetons){
  if(!j.startsWith('<')||FORMAT.test(j)){
   suite.push(j);continue;
  }
  vider();
  if(/^<(script|svg|select|textarea|!--)/.test(j)){sortie.push(j);continue;}
  if(j.startsWith('</')){
   const nom=j.slice(2,-1).trim();
   while(pile.length){const x=pile.pop();if(reperes&&x.cles.some(Boolean))sortie[x.i]=sortie[x.i].replace(/>$/,` data-t="${x.cles.join(',')}">`);if(x.nom===nom)break;}
   if(attente&&nom==='figure')attente=null;
   sortie.push(j);continue;
  }
  const nom=j.match(/^<([a-z0-9]+)/i)?.[1]||'',classe=j.match(/\bclass="([^"]*)"/)?.[1]||'';
  if(nom==='img'&&!gere()){
   const src=j.match(/\bsrc="([^"]+)"/)[1],fixe=pile.some(x=>['header','footer'].includes(x.nom));
   rangs[src]=(rangs[src]||0)+1;
   const partout='*|'+src,cle=fixe?partout:`${url}|${src}|${rangs[src]}`,neuf=visuels.get(cle)||visuels.get(partout);
   const large=Number(j.match(/\bwidth="(\d+)"/)?.[1]),haut=Number(j.match(/\bheight="(\d+)"/)?.[1]),alt=lire(j.match(/\balt="([^"]*)"/)?.[1]||'');
   if(!page.visuels.some(v=>v.cle===cle)){page.visuels.push({cle,src,lieu:lieu(),alt,l:large,h:haut,...(pile.some(x=>/mk-rayons/.test(x.classe))?{rayon:true}:{})});}
   let img=j;
   if(neuf){
    img=j.replace(/\bsrc="[^"]+"/,()=>`src="${esc(neuf.src)}"`).replace(/\bwidth="\d+"/,`width="${Number(neuf.l)||large}"`).replace(/\bheight="\d+"/,`height="${Number(neuf.h)||haut}"`);
    if(typeof neuf.alt==='string')img=img.replace(/\balt="[^"]*"/,()=>`alt="${esc(neuf.alt)}"`);
    attente=neuf.reelle?page.visuels.find(v=>v.cle===cle):null;
   }else attente=null;
   sortie.push(reperes?img.replace(/>$/,()=>` data-v="${esc(cle)}">`):img);continue;
  }
  if(/visual-label|pq-illus/.test(classe)){
   const v=page.visuels.at(-1);if(v)v.illustratif=true;
   // Une vraie photo a remplacé la mise en scène : la mention n'a plus lieu d'être.
   if(attente){sortie.push(j.replace('<span','<span hidden'));pile.push({nom,classe,cles:[],i:sortie.length-1,gere:true});attente=null;continue;}
  }
  const champ=j.match(/\bplaceholder="([^"]+)"/);let balise=j;
  if(champ&&!gere()){const cle=cleTexte('champ:'+champ[1]);inventaire.textes[cle]??=lire(champ[1]);if(!page.textes.some(x=>x.cle===cle))page.textes.push({cle,lieu:lieu(),nature:'Exemple dans un champ'});if(textes.has(cle))balise=j.replace(champ[0],()=>`placeholder="${esc(textes.get(cle))}"`);}
  sortie.push(balise);
  if(!VIDE.test(j))pile.push({nom,classe,cles:[],i:sortie.length-1,gere:GERE.test(classe)||(url.startsWith('/produits/')&&/\bbreadcrumb\b/.test(classe))});
 }
 vider();inventaire.pages.push(page);
 return html.slice(0,debut)+sortie.join('');
}
