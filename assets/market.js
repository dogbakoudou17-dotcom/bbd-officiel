// Marketplace : sélection de plusieurs produits, recherche et filtres, formulaire unique.
// Chargé avant app.js. La sélection reste dans le navigateur du visiteur jusqu'à l'envoi de la demande.
(()=>{
const KEY='bbd-selection',MAX=10000;
// Informations mémorisées à la demande du visiteur : effacées au bout de 30 jours, quelle que soit la page ouverte.
for(const k of ['bbd-pro','bbd-demande'])try{const d=JSON.parse(localStorage.getItem(k)||'null');if(d&&!(Date.now()-d.le<30*864e5))localStorage.removeItem(k);}catch{try{localStorage.removeItem(k);}catch{}}
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const plain=t=>String(t).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/œ/g,'oe').toLowerCase().trim();
const valid=i=>i&&/^[a-z0-9-]+$/.test(i.p)&&/^[a-z0-9-]+$/.test(i.o)&&Number.isInteger(i.n)&&i.n>0&&i.n<=MAX;
const read=()=>{try{const l=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(l)?l.filter(valid).slice(0,60):[];}catch{return [];}};
// Le repère de salon (QR code) suit la recherche, la sélection et la demande.
const campagne=(new URLSearchParams(location.search).get('campagne')||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60);
const devisUrl='/devis/?source=selection'+(campagne?'&campagne='+campagne:'');
let items=read(),renderSelection=null;
const save=()=>{try{items.length?localStorage.setItem(KEY,JSON.stringify(items)):localStorage.removeItem(KEY);}catch{}badge();};
const plural=(n,t)=>n+' '+t+(n>1?'s':'');
function badge(){
 const b=$('.mk-count');if(b){b.textContent=items.length;b.hidden=!items.length;b.parentElement.setAttribute('aria-label','Ma sélection : '+plural(items.length,'produit'));}
 const bar=$('.mobile-cta');if(!bar||$('.product-config'))return;
 const text=$('[data-cta-text]',bar),a=$('.btn',bar);
 if(items.length&&a){const strong=document.createElement('strong');strong.textContent=plural(items.length,'produit');text.replaceChildren('Ma sélection',document.createElement('br'),strong);a.firstChild.textContent='Demander le devis';a.setAttribute('href',devisUrl);}
}
let toastTimer;
function toast(name){
 const t=$('.mk-toast');if(!t)return;const link=document.createElement('a');link.href=devisUrl;link.textContent='Voir ma sélection';
 const span=document.createElement('span');span.textContent=name+'\u00a0: ajouté';t.hidden=false;t.replaceChildren(span,link);clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,5000);
}
function add(p,o,c,n,name){
 items=read();
 const same=items.find(i=>i.p===p&&i.o===o&&(i.c||'')===(c||''));
 if(same)same.n=Math.min(MAX,same.n+n);else items.push({p,o,c:c||'',n});
 save();toast(name);
}
badge();
// Retour par le bouton « précédent » : la sélection a pu changer entre-temps.
addEventListener('pageshow',e=>{if(e.persisted){items=read();badge();renderSelection?.();}});

// Cartes : ajout en un geste des produits sans choix à faire.
document.addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(!b)return;e.preventDefault();add(b.dataset.add,b.dataset.offre,'',1,b.dataset.nom);const t=$('span',b);t.textContent='Ajouté';b.classList.add('is-added');setTimeout(()=>{t.textContent='Ajouter';b.classList.remove('is-added');},1600);});

// Fiche produit : offre, coloris et quantité choisis.
const config=$('.product-config'),addButton=$('#product-add');
if(config&&addButton){
 const name=$('h1').textContent,quote=$('#product-quote');addButton.hidden=false;quote.hidden=true;
 const submit=()=>{const lots=$('#product-lots'),n=Number(lots.value);if(!Number.isInteger(n)||n<1||n>MAX){lots.focus();lots.reportValidity?.();return;}add(config.dataset.product,$('#product-version').value,$('#product-coloris')?.value,n,name);};
 addButton.addEventListener('click',submit);
 const bar=$('.mobile-cta');
 if(bar){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Ajouter à ma sélection';b.addEventListener('click',submit);$('.btn',bar)?.replaceWith(b);const text=$('[data-cta-text]',bar),total=$('#product-total');const sync=()=>{const parts=total.textContent.split(' · ');const strong=document.createElement('strong');strong.textContent=parts[1]||'';text.replaceChildren(parts[0],document.createElement('br'),strong);};new MutationObserver(sync).observe(total,{childList:true,characterData:true,subtree:true});sync();}
}

// Catalogue : recherche (?q=), rayon (?type=), catalogue (?cat=) et logo.
const grid=$('[data-grille]');
if(grid){
 const cards=$$('.pcard',grid),tools=$('[data-filtres]'),result=$('[data-resultat]'),empty=$('[data-vide]'),input=$('#mk-q');
 const url=new URLSearchParams(location.search),state={q:(url.get('q')||'').slice(0,60),cat:url.get('cat')||'',type:url.get('type')||'',logo:url.get('logo')==='1'?'1':''};
 const known=(attr,v)=>!v||$$(`[data-${attr}]`,tools).some(b=>b.dataset[attr]===v);
 if(!known('cat',state.cat))state.cat='';if(!known('type',state.type))state.type='';
 tools.hidden=false;if(input)input.value=state.q;
 const small=['de','du','la','le','les','pour','avec','et','au','en','un','une','des'];
 const apply=push=>{
  // Chaque mot cherché doit commencer un mot de la fiche ; le pluriel est ignoré (« parkas » trouve « parka »).
  const words=plain(state.q).split(/[^a-z0-9]+/).filter(w=>w.length>1&&!small.includes(w)).map(w=>w.length>3?w.replace(/[sx]$/,''):w);let n=0;
  cards.forEach(c=>{const d=c.dataset,mots=' '+d.mots.replace(/[^a-z0-9]+/g,' '),ok=(!state.cat||d.cat===state.cat)&&(!state.type||d.type===state.type)&&(!state.logo||d.logo==='1')&&words.every(w=>mots.includes(' '+w));c.hidden=!ok;if(ok)n++;});
  $$('.mk-chip',tools).forEach(b=>{const d=b.dataset;b.setAttribute('aria-pressed',String('logo' in d?state.logo==='1':'type' in d?d.type===state.type:d.cat===state.cat));});
  result.textContent=plural(n,'référence')+(state.q?' pour « '+state.q+' »':'');empty.hidden=n>0;
  if(push){const u=new URL(location.href);for(const k of ['q','cat','type','logo'])state[k]?u.searchParams.set(k,state[k]):u.searchParams.delete(k);history.replaceState(null,'',u);}
 };
 tools.addEventListener('click',e=>{const b=e.target.closest('.mk-chip');if(!b)return;const d=b.dataset;if('logo' in d)state.logo=state.logo?'':'1';else if('type' in d)state.type=d.type;else state.cat=d.cat;apply(true);});
 $('[data-effacer]')?.addEventListener('click',()=>{if(location.pathname!=='/solutions/'){location.assign('/solutions/');return;}Object.assign(state,{q:'',cat:'',type:'',logo:''});if(input)input.value='';apply(true);});
 if(location.pathname==='/solutions/')input?.addEventListener('input',()=>{state.q=input.value;apply(true);});
 apply(false);
}
const search=$('.mk-search');
if(campagne&&search){const h=document.createElement('input');h.type='hidden';h.name='campagne';h.value=campagne;search.append(h);}

// Formulaire unique : la sélection remplace la description du besoin et part avec la demande.
const form=$('#quote-form'),box=$('#selection'),data=$('#catalogue-data');
if(form&&box&&data){
 const cat=JSON.parse(data.textContent),money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:Number.isInteger(n)?0:2}).format(n);
 const ht=t=>Math.round(t*10000/(100+cat.taux))/100,round=n=>Math.round(n*100)/100;
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const both=(node,ttc,short)=>{const isTtc=document.documentElement.dataset.prix==='ttc';node.append(el('strong','',money(isTtc?ttc:ht(ttc))+(isTtc?' TTC':' HT')),el('small','',(short?'':'soit ')+money(isTtc?ht(ttc):ttc)+(isTtc?' HT':' TTC')));return node;};
 const detail=i=>{const p=Object.hasOwn(cat.produits,i.p)?cat.produits[i.p]:null,o=p&&p.offres.find(x=>x.id===i.o);return o&&{p,o,qty:i.n*o.pack,ttc:round(i.n*o.lot)};};
 const need=$('#besoin-fields'),field=n=>form.elements.namedItem(n);
 const option=i=>{const d=detail(i);return i.c&&d.p.coloris.includes(i.c)?i.c:d.p.coloris.length?'coloris à préciser':'';};
 renderSelection=()=>{
  items=items.filter(detail);const rows=items.map(i=>[i,detail(i)]),had=!box.hidden,has=rows.length>0;
  box.hidden=!has;need.hidden=has;field('objet').required=!has;box.replaceChildren();
  if(!has){field('selection').value='';field('total').value='';if(had){field('objet').value='';field('famille').value='';field('famille').dispatchEvent(new Event('change'));}return;}
  const list=el('ul','sel-list');
  rows.forEach(([i,d])=>{
   const li=el('li'),img=el('img');img.src=d.p.img;img.alt='';img.width=72;img.height=72;
   const info=el('div','sel-info'),a=el('a','',d.p.nom);a.href='/produits/'+i.p+'/';info.append(a,el('p','',[d.o.nom,option(i),d.qty+' '+d.p.unites[d.qty>1?1:0]].filter(Boolean).join(' · ')));
   const step=el('div','sel-step'),unit=d.o.pack>1?'lot':'kilo',btn=(t,l,delta)=>{const b=el('button','',t);b.type='button';b.setAttribute('aria-label',l+' : '+d.p.nom);b.disabled=i.n+delta<1||i.n+delta>MAX;b.addEventListener('click',()=>{i.n+=delta;const at=items.indexOf(i);save();renderSelection();const again=$$('.sel-list li',box)[at]?.querySelectorAll('.sel-step button')[delta<0?0:1];if(again&&!again.disabled)again.focus();});return b;};
   step.append(btn('−','Retirer un '+unit,-1),el('span','',plural(i.n,unit)),btn('+','Ajouter un '+unit,1));
   const del=el('button','sel-del','Retirer');del.type='button';del.setAttribute('aria-label','Retirer '+d.p.nom+' de ma sélection');del.addEventListener('click',()=>{items=items.filter(x=>x!==i);save();renderSelection();});
   li.append(img,info,both(el('p','sel-price'),d.ttc,true),step,del);list.append(li);
  });
  const total=round(rows.reduce((n,[,d])=>n+d.ttc,0)),foot=el('div','sel-total'),more=el('a','text-link','Ajouter d’autres produits');more.href='/solutions/'+(campagne?'?campagne='+campagne:'');
  foot.append(more,both(el('p'),total));box.append(list,foot,el('p','tiny','Montant des articles uniquement. Livraison et conditions précisées dans le devis.'));
  field('selection').value=rows.map(([i,d])=>'- '+[d.p.nom,d.o.nom,option(i),d.qty+' '+d.p.unites[d.qty>1?1:0],money(ht(d.ttc))+' HT / '+money(d.ttc)+' TTC'].filter(Boolean).join(' | ')).join('\n');
  field('total').value=`${money(ht(total))} HT / ${money(total)} TTC`;
  field('objet').value=('Sélection : '+rows.map(([,d])=>d.p.nom).join(', ')).slice(0,160);
  field('famille').value=(rows.find(([,d])=>d.p.cat==='textiles')||rows[0])[1].p.cat;field('quantite').value='';
  // Champs d'une ancienne adresse « devis d'un produit » : remplacés par la sélection.
  for(const n of ['produit','version','coloris'])field(n).value='';
  field('famille').dispatchEvent(new Event('change'));
 };
 // app.js (chargé ensuite) applique d'abord les paramètres d'adresse ; la sélection passe en dernier.
 // Précisions préparées dans un calculateur de l'espace pro (tailles, usage) : reprises une fois dans le message.
 document.addEventListener('DOMContentLoaded',()=>{renderSelection();try{const t=sessionStorage.getItem('bbd-precisions');if(t&&!field('message').value){field('message').value=t.slice(0,1000);sessionStorage.removeItem('bbd-precisions');}}catch{}});
}

// Après l'envoi, si la personne l'a demandé : mémorise de quoi préremplir l'espace pro (30 jours au plus), puis vide la sélection.
// `add` sert aussi aux calculateurs de l'espace pro.
window.bbdSelection={add,url:devisUrl,sent(form){
 const v=n=>(form.elements.namedItem(n)?.value||'').trim();
 if(form.querySelector('#memoriser')?.checked)try{localStorage.setItem('bbd-pro',JSON.stringify({le:Date.now(),email:v('email').toLowerCase(),nom:v('nom'),structure:v('structure'),profil:v('profil'),telephone:v('telephone'),site:v('identifiant')}));}catch{}
 items=[];save();
}};
})();
