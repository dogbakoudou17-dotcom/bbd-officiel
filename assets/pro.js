// Espace pro : onglets, calculateurs et avantages. Appelé par espace.js une fois le compte validé.
// Les prix viennent du catalogue publié (#catalogue-data) ; les montants sont indicatifs, le devis fait foi.
window.bbdPro=({root,api,el,money,date,membre,email})=>{
const $=s=>root.querySelector(s),cat=JSON.parse($('#catalogue-data').textContent),remise=Number(membre?.remise_pro)||0;
const rond=n=>Math.round(n*100)/100,ht=t=>Math.round(t*10000/(100+cat.taux))/100,pourcent=n=>String(Math.round(n*10)/10).replace('.',',')+' %';
const produits=Object.entries(cat.produits).map(([id,p])=>({id,...p}));
const promo=o=>o.avant!=null&&o.avant>o.lot;
// Remise personnelle : appliquée aux articles au prix normal. Le cumul avec une promotion se confirme dans le devis.
const prixLot=o=>promo(o)||!remise?o.lot:rond(o.lot*(1-remise/100));
const unite=(p,n)=>p.unites[n>1?1:0];
const nombre=n=>rond(n).toLocaleString('fr-FR');
const accord=(n,t)=>nombre(n)+' '+t+(n>1?'s':'');

// ---- Onglets ----
const onglets=[...root.querySelectorAll('[role=tab]')];
const ouvrir=(id,focus)=>{onglets.forEach(t=>{const on=t.id==='onglet-'+id;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on;if(on&&focus)t.focus();});};
onglets.forEach((t,i)=>{
 t.addEventListener('click',()=>{const id=t.id.slice(7);ouvrir(id);history.replaceState(null,'','#'+id);});
 t.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();ouvrir(onglets[(i+d+onglets.length)%onglets.length].id.slice(7),true);}});
});
const demande=location.hash.slice(1).replace(/^calcul-.*/,'calculateurs');
root.classList.add('espace--connecte');if(onglets.some(t=>t.id==='onglet-'+demande))ouvrir(demande);

// ---- Champs ----
let numero=0;
const champ=(label,c,aide)=>{c.id='calc-'+(++numero);const a=aide&&el('small',{id:c.id+'-aide',text:aide});if(a)c.setAttribute('aria-describedby',a.id);return el('div',{class:'field'},el('label',{for:c.id,text:label}),c,a);};
const num=(v,a={})=>el('input',{type:'number',min:'0',step:'1',inputmode:'decimal',value:v,...a});
const lire=c=>{const v=Number(c.value);return Number.isFinite(v)&&v>0?v:0;};
const entier=c=>Math.max(1,Math.round(lire(c)));
const choixProduit=(filtre=()=>true)=>{
 const l=produits.filter(filtre),groupes={textiles:'Textiles',recompenses:'Friandises',accessoires:'Accessoires'},c=el('select');
 for(const g of new Set(l.map(p=>p.cat))){const og=el('optgroup',{label:groupes[g]||'Autres produits'});l.filter(p=>p.cat===g).forEach(p=>og.append(el('option',{value:p.id,text:p.nom})));c.append(og);}
 return c;
};
const trouver=c=>produits.find(p=>p.id===c.value);
const lierOffres=(cp,co)=>{const maj=()=>{const p=trouver(cp);co.replaceChildren(...p.offres.map(o=>el('option',{value:o.id,text:o.nom})));co.closest('.field').hidden=p.offres.length<2;};cp.addEventListener('change',maj);maj();};
const offre=(p,c)=>p.offres.find(o=>o.id===c.value)||p.offres[0];
const ligne=(t,v,fort)=>el('div',{class:fort?'calc-fort':null},el('dt',{text:t}),el('dd',{text:v}));
const budget=t=>`${money(rond(t))} TTC (${money(ht(t))} HT)`;
const ajouter=(lots,precisions)=>{
 const b=el('button',{type:'button',class:'btn',text:'Ajouter à ma sélection'});
 b.addEventListener('click',()=>{
  lots().forEach(([p,o,n])=>n>0&&window.bbdSelection.add(p.id,o.id,'',n,p.nom));
  const t=precisions?.();if(t)try{sessionStorage.setItem('bbd-precisions',t);}catch{}
  b.textContent='Ajouté à ma sélection';setTimeout(()=>{b.textContent='Ajouter à ma sélection';},2500);
 });
 return b;
};
const panneau=(id,titre,aide,champs,res,note,action)=>el('section',{class:'calc',id:'calcul-'+id,'aria-labelledby':'calcul-'+id+'-titre'},el('div',{class:'calc-saisie'},el('h3',{id:'calcul-'+id+'-titre',text:titre}),el('p',{class:'calc-aide',text:aide}),champs),el('div',{class:'calc-resultat'},res,note,action));
const sortie=()=>[el('dl',{class:'calc-chiffres','aria-live':'polite'}),el('p',{class:'calc-note'})];
const vivant=(n,calcul)=>{n.addEventListener('input',calcul);n.addEventListener('change',calcul);calcul();return n;};

// ---- 1. Marge ----
function marge(){
 const p=choixProduit(),o=el('select'),lots=num(1,{min:'1'}),port=num('',{step:'0.01',placeholder:'0'}),vente=num('',{step:'0.01',placeholder:'Votre prix'}),cible=num(30,{max:'95'}),tva=el('input',{type:'checkbox',checked:true}),[res,note]=sortie();
 const champs=el('div',{class:'calc-champs'},champ('Produit',p),champ('Version ou lot',o),champ('Nombre de lots ou de kilos',lots),champ('Livraison de la commande (€ HT)',port,'À reprendre sur votre devis.'),champ('Votre prix de vente (€ TTC)',vente,'Pour une pièce ou un kilo.'),champ('Marge souhaitée (%)',cible),el('label',{class:'check'},tva,el('span',{text:'Je facture et je récupère la TVA'})));
 lierOffres(p,o);
 return vivant(panneau('marge','Calculer ma marge','Votre coût réel par pièce, le prix à afficher et ce qu’il vous reste.',champs,res,note,ajouter(()=>[[trouver(p),offre(trouver(p),o),entier(lots)]])),()=>{
  const x=trouver(p),y=offre(x,o),q=entier(lots),pieces=q*y.pack,c=tva.checked,taux=1+cat.taux/100,regime=c?' HT':' TTC',u=x.unites[0];
  const achat=c?ht(prixLot(y))*q+lire(port):prixLot(y)*q+lire(port)*taux,cout=achat/pieces,t=Math.min(95,lire(cible));
  const lignes=[ligne('Coût de revient par '+u,money(rond(cout))+regime,true),ligne(`Prix à afficher pour ${pourcent(t)} de marge`,money(rond(cout/(1-t/100)*(c?taux:1)))+' TTC')];
  const v=lire(vente),net=c?v/taux:v,gain=net-cout,seuil=v?Math.ceil(achat/net-1e-9):0;
  if(v)lignes.push(ligne('Marge par '+u,`${money(rond(gain))}${regime} (${pourcent(gain/net*100)})`,true),ligne('Marge sur toute la commande',money(rond(gain*pieces))+regime),ligne('Commande remboursée à partir de',seuil<=pieces?`${nombre(seuil)} ${unite(x,seuil)} sur ${nombre(pieces)}`:'Prix de vente trop bas'));
  res.replaceChildren(...lignes);
  note.textContent=(v&&gain<0?'À ce prix, vous vendez à perte. ':'')+`Achat : ${nombre(pieces)} ${unite(x,pieces)} pour ${money(rond(achat))}${regime}, livraison comprise.`+(v?'':' Indiquez votre prix de vente pour voir votre marge.');note.classList.toggle('calc-alerte',Boolean(v)&&gain<0);
 });
}

// ---- 2. Tailles de l'équipe ----
const TAILLES=['XS','S','M','L','XL','XXL','XXXL'];
function equipe(){
 const p=choixProduit(x=>x.cat==='textiles'),o=el('select'),grille=el('div',{class:'calc-tailles',role:'group','aria-label':'Nombre de personnes par taille'}),c={},[res,note]=sortie();
 TAILLES.forEach(t=>{c[t]=num('',{placeholder:'0'});grille.append(champ(t,c[t]));});
 const champs=el('div',{class:'calc-champs'},champ('Tenue',p),champ('Version',o),grille);lierOffres(p,o);
 const actives=()=>{const [a,b]=trouver(p).tailles||['XS','XXXL'];return TAILLES.slice(TAILLES.indexOf(a),TAILLES.indexOf(b)+1);};
 const compte=()=>actives().map(t=>[t,Math.round(lire(c[t]))]).filter(([,n])=>n>0),total=()=>compte().reduce((a,[,n])=>a+n,0);
 const b=ajouter(()=>{const x=trouver(p),y=offre(x,o);return [[x,y,Math.ceil(total()/y.pack)]];},()=>`${trouver(p).nom}, tailles souhaitées : `+compte().map(([t,n])=>n+' en '+t).join(', ')+'.');
 return vivant(panneau('equipe','Équiper mon équipe','Indiquez combien de personnes portent chaque taille.',champs,res,note,b),()=>{
  const ok=actives();TAILLES.forEach(t=>{c[t].closest('.field').hidden=!ok.includes(t);});
  const x=trouver(p),y=offre(x,o),k=total(),lots=Math.ceil(k/y.pack),prix=prixLot(y)*lots,reste=lots*y.pack-k;b.disabled=!k;
  res.replaceChildren(...(k?[ligne('À commander',`${accord(lots,'lot')} de ${y.pack}`,true),ligne('Budget',budget(prix)),ligne('Par personne',money(rond(prix/k))+' TTC')]:[ligne('À commander','Indiquez vos tailles',true)]));
  note.textContent=k?(reste?`${accord(reste,'pièce')} en plus : de quoi prévoir une arrivée ou compléter l’équipe.`:'Compte juste : aucune pièce en trop.')+' La répartition des tailles part avec votre demande et se confirme dans le devis.':'';
 });
}

// ---- 3. Budget par bénéficiaire ----
const PUBLIC={eleveur:['chiot','chiots'],club:['adhérent','adhérents'],organisateur:['participant','participants']}[membre?.profil]||['personne','personnes'];
function kit(){
 const nb=num(8,{min:'1'}),lignes=el('div',{class:'calc-kit'}),[res,note]=sortie(),rows=[],plus=el('button',{type:'button',class:'btn outline',text:'Ajouter un produit'});
 const besoins=()=>rows.map(r=>{const p=trouver(r.p),o=offre(p,r.o),q=lire(r.q),besoin=q*entier(nb);return {p,o,q,besoin,lots:Math.ceil(rond(besoin)/o.pack)};}).filter(x=>x.besoin>0);
 const calcul=()=>{
  const n=entier(nb),l=besoins(),total=l.reduce((a,x)=>a+prixLot(x.o)*x.lots,0),utile=l.reduce((a,x)=>a+prixLot(x.o)/x.o.pack*x.q,0);
  rows.forEach(r=>{r.oter.hidden=rows.length<2;});
  res.replaceChildren(ligne('Coût par '+PUBLIC[0],money(rond(utile))+' TTC',true),ligne('Commande à prévoir',budget(total)),...l.map(x=>{const reste=x.lots*x.o.pack-x.besoin;return ligne(x.p.nom,(x.o.pack>1?`${accord(x.lots,'lot')} de ${x.o.pack}`:`${nombre(x.lots)} ${unite(x.p,x.lots)}`)+(reste>.001?`, reste ${nombre(reste)} ${unite(x.p,reste)}`:''));}));
  note.textContent=`Pour ${n} ${PUBLIC[n>1?1:0]}, hors livraison. Ce qui reste sert pour la fois suivante.`;
 };
 const nouvelle=id=>{
  const r={p:choixProduit(),o:el('select'),q:num(1,{step:'0.05'}),oter:el('button',{type:'button',class:'sel-del',text:'Retirer'})};if(id)r.p.value=id;
  const n=el('div',{class:'calc-kit-ligne'},champ('Produit',r.p),champ('Version ou lot',r.o),champ('Par '+PUBLIC[0],r.q),r.oter);lierOffres(r.p,r.o);
  r.oter.addEventListener('click',()=>{rows.splice(rows.indexOf(r),1);n.remove();calcul();plus.focus();});rows.push(r);lignes.append(n);
 };
 nouvelle((produits.find(p=>p.cat==='recompenses')||produits[0]).id);plus.addEventListener('click',()=>{nouvelle();calcul();rows.at(-1).p.focus();});
 return vivant(panneau('kit','Budget par '+PUBLIC[0],'Composez ce que reçoit chaque '+PUBLIC[0]+' : le calculateur en déduit les lots à commander.',el('div',{class:'calc-champs'},champ('Nombre de '+PUBLIC[1],nb),lignes,plus),res,note,ajouter(()=>besoins().map(x=>[x.p,x.o,x.lots]))),calcul);
}

// ---- 4. Meilleur achat pour une quantité ----
// Plus petit prix couvrant au moins la quantité voulue, en combinant les lots proposés.
function combiner(offres,q){
 const best=[{c:0}];
 for(let i=1;i<=q;i++)for(const o of offres){const de=Math.max(0,i-o.pack),c=best[de].c+prixLot(o);if(!best[i]||c<best[i].c-.001)best[i]={c,o,de};}
 const m=new Map();for(let i=q;i>0;i=best[i].de)m.set(best[i].o,(m.get(best[i].o)||0)+1);return [...m];
}
function lots(){
 const p=choixProduit(),q=num(10,{min:'1',max:'5000'}),o=el('select'),[res,note]=sortie();let choix=[];
 const champs=el('div',{class:'calc-champs'},champ('Produit',p),champ('Version',o),champ('Quantité voulue',q));lierOffres(p,o);
 return vivant(panneau('lots','Combien de lots commander ?','Donnez la quantité dont vous avez besoin : vous obtenez la combinaison la moins chère.',champs,res,note,ajouter(()=>choix.map(([y,k])=>[trouver(p),y,k]))),()=>{
  const x=trouver(p),k=Math.min(5000,Math.max(1,Math.ceil(lire(q)))),base=x.combine?x.offres:[offre(x,o)];o.closest('.field').hidden=Boolean(x.combine)||x.offres.length<2;
  choix=combiner(base,k);const total=choix.reduce((a,[y,j])=>a+prixLot(y)*j,0),recu=choix.reduce((a,[y,j])=>a+y.pack*j,0),piece=total/recu;
  res.replaceChildren(ligne('À commander',choix.map(([y,j])=>y.pack>1?`${accord(j,'lot')} de ${y.pack}`:`${nombre(j)} ${unite(x,j)}`).join(' + '),true),ligne('Budget',budget(total)),ligne('Prix par '+x.unites[0],money(rond(piece))+' TTC'));
  // Palier : un lot plus grand qui ferait baisser le prix à la pièce.
  const gros=base.filter(y=>prixLot(y)/y.pack<piece-.005).sort((a,b)=>a.pack-b.pack)[0];
  note.textContent=(recu>k?`Vous recevez ${nombre(recu)} ${unite(x,recu)}, soit ${nombre(recu-k)} de plus que prévu. `:'')+(gros?`Avec un lot de ${gros.pack}, le prix passe à ${money(rond(prixLot(gros)/gros.pack))} TTC par ${x.unites[0]}.`:'');
 });
}
$('[data-calculateurs]').append(
 el('nav',{class:'calc-liens','aria-label':'Calculateurs'},[['marge','Ma marge'],['equipe','Tailles de l’équipe'],['kit','Budget par '+PUBLIC[0]],['lots','Nombre de lots']].map(([i,t])=>el('a',{class:'mk-chip',href:'#calcul-'+i,text:t}))),
 el('p',{class:'calc-intro',text:(remise?`Votre remise personnelle de ${pourcent(remise)} est déjà déduite des articles au prix normal. `:'')+`Calculs indicatifs sur les prix du catalogue, TVA à ${pourcent(cat.taux)}. Le devis fait foi.`}),
 marge(),...(produits.some(p=>p.cat==='textiles')?[equipe()]:[]),kit(),lots());

// ---- Mes avantages ----
(async()=>{
 const av=$('[data-avantages]');let rows=[];
 try{rows=await api('/rest/v1/avantages?select=titre,description,code,fin&order=created_at.desc');}catch{av.append(el('p',{class:'espace-flash',text:'Vos offres réservées ne s’affichent pas pour le moment. Rechargez la page.'}));}
 if(remise)av.append(el('div',{class:'pro-remise'},el('strong',{text:pourcent(remise)}),el('div',{},el('h3',{text:'Votre remise personnelle'}),el('p',{text:'Appliquée dans vos calculateurs et confirmée sur votre devis.'}))));
 av.append(el('h3',{class:'pro-titre',text:'Offres réservées'}),rows.length?el('ul',{class:'pro-offres'},rows.map(a=>el('li',{},el('h4',{text:a.titre}),a.description&&el('p',{text:a.description}),a.code&&el('p',{},'Code à indiquer dans votre demande\u00a0: ',el('strong',{class:'pro-code',text:a.code})),a.fin&&el('p',{class:'espace-date',text:'Jusqu’au '+date(a.fin)})))):el('p',{class:'calc-aide',text:'Aucune offre réservée en ce moment. Elles apparaîtront ici.'}));
 const promos=produits.filter(p=>p.offres.some(promo));
 if(promos.length)av.append(el('h3',{class:'pro-titre',text:'Articles en promotion'}),el('ul',{class:'pro-offres'},promos.map(p=>{const o=p.offres.find(promo);return el('li',{},el('h4',{},el('a',{href:'/produits/'+p.id+'/',text:p.nom})),el('p',{},o.nom+' : ',el('del',{text:money(o.avant)}),' ',el('strong',{text:money(o.lot)+' TTC'}),o.pack>1?' le lot de '+o.pack:''));})));
 if(document.querySelector('a[href="/espace-pro/parrainage/"]'))av.append(el('h3',{class:'pro-titre',text:'Parrainage'})); // masqué tant que le programme est fermé
})();

// ---- Mon compte ----
const PROFIL={eleveur:'Éleveur',club:'Club',organisateur:'Organisateur d’événements',partenaire:'Partenaire du monde canin',autre:'Autre structure'};
$('[data-compte]').append(el('div',{class:'espace-box'},el('h2',{text:membre?.structure||'Mon compte'}),el('dl',{class:'espace-details'},[['Nom',membre?.nom],['Activité',PROFIL[membre?.profil]],['E-mail de connexion',email],['Téléphone',membre?.telephone],['Site ou identifiant',membre?.site],['Compte créé le',membre?.created_at&&date(membre.created_at)],['Remise personnelle',remise?pourcent(remise):'']].filter(([,v])=>v).map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:v})))),el('p',{class:'calc-note',text:'Une information à corriger, ou un compte à fermer ? Écrivez-le par e-mail à BBD Officiel.'})));
};
