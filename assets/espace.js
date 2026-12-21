// Espace pro : connexion par lien e-mail et suivi des demandes, via l'API Supabase (sans bibliothèque).
// Configuration injectée au build dans <meta name="bbd-supabase-url"> et <meta name="bbd-supabase-key">
// (clé publique « anon » : la sécurité repose sur les règles RLS de supabase/schema.sql).
(()=>{
const meta=n=>document.querySelector(`meta[name="${n}"]`)?.content||'';
const BASE=meta('bbd-supabase-url').replace(/\/$/,''),KEY=meta('bbd-supabase-key');
const configured=Boolean(BASE&&KEY);
const STORE='bbd-espace-session';
const STATUS={recue:'Demande reçue',devis_envoye:'Devis envoyé',validee:'Commande validée',preparation:'En préparation',expediee:'Expédiée',livree:'Livrée',annulee:'Annulée'};
const STEPS=['recue','devis_envoye','validee','preparation','expediee','livree'];
const read=()=>{try{return JSON.parse(localStorage.getItem(STORE)||'null');}catch{return null;}};
const write=s=>{try{s?localStorage.setItem(STORE,JSON.stringify(s)):localStorage.removeItem(STORE);}catch{}};
const money=n=>n==null?'':new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(n));
const date=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
const el=(tag,attrs={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else e.setAttribute(k,v===true?'':v);}for(const k of kids.flat())if(k!=null&&k!==false)e.append(k.nodeType?k:document.createTextNode(String(k)));return e;};

// Retour du lien de connexion : Supabase place les jetons dans l'ancre de l'URL.
let linkError='';
(()=>{const h=new URLSearchParams(location.hash.slice(1));if(h.get('access_token')){write({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_at:Date.now()+Number(h.get('expires_in')||3600)*1000});history.replaceState(null,'',location.pathname+location.search);}else if(h.get('error_description')){linkError=h.get('error_description');history.replaceState(null,'',location.pathname+location.search);}})();

async function refresh(s){
 try{const r=await fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});
  if(!r.ok)throw new Error();const j=await r.json();const n={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+j.expires_in*1000};write(n);return n;}
 catch{write(null);return null;}
}
async function session(){let s=read();if(s&&s.expires_at<Date.now()+60000)s=await refresh(s);return s;}
async function api(path,{method='GET',body,prefer}={}){
 const s=await session();
 const r=await fetch(BASE+path,{method,headers:{apikey:KEY,'Content-Type':'application/json',...(s?{Authorization:'Bearer '+s.access_token}:{}),...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 if(r.status===401){write(null);throw new Error('Votre session a expiré. Reconnectez-vous.');}
 if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.msg||j.message||j.error_description||'Le service ne répond pas pour le moment.');}
 return r.status===204?null:r.json().catch(()=>null);
}
const sendLink=email=>fetch(BASE+'/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+'/espace-pro/'),{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:true})}).then(async r=>{if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.msg||j.message||'Envoi impossible pour le moment.');}});
const me=()=>api('/auth/v1/user');
const logout=async()=>{try{await api('/auth/v1/logout',{method:'POST'});}catch{}write(null);location.reload();};

// Compte validé par BBD (ou administrateur) : seul cas où les devis s'ajoutent au suivi.
let validCache;
const validated=()=>validCache??=api('/rest/v1/rpc/est_valide',{method:'POST',body:{}}).then(Boolean).catch(()=>false);

// Enregistrement automatique d'une demande de devis quand le client est connecté (appelé par app.js).
// Visiteur non connecté ou non validé : si la personne coche « Mémoriser », la demande est gardée dans ce navigateur (30 jours au plus) et rejoint le suivi
// à l'ouverture de l'espace pro avec le même e-mail, pour que la première demande n'y manque pas.
const PRO='bbd-pro',WAIT='bbd-demande',DAYS30=30*864e5;
const recall=k=>{try{const d=JSON.parse(localStorage.getItem(k)||'null');if(d&&Date.now()-d.le<DAYS30)return d;localStorage.removeItem(k);}catch{}return null;};
const forget=k=>{try{localStorage.removeItem(k);}catch{}};
const create=async body=>{const rows=await api('/rest/v1/requests',{method:'POST',prefer:'return=representation',body});return rows&&rows[0];};
async function record(form){
 if(!configured)return null;
 const body=payload(form);
 if(!(await session())||!(await validated())){
  if(form.dataset.preview!=='true'&&form.querySelector('#memoriser')?.checked)try{localStorage.setItem(WAIT,JSON.stringify({le:Date.now(),email:form.elements.namedItem('email').value.trim().toLowerCase(),body}));}catch{}
  return null;
 }
 return create(body);
}
async function recordWaiting(user){
 const w=recall(WAIT);if(!w||w.email!==String(user.email).toLowerCase())return;
 forget(WAIT);try{await create(w.body);}catch{try{localStorage.setItem(WAIT,JSON.stringify(w));}catch{}}
}
function payload(form){
 const v=n=>(form.elements.namedItem(n)?.value||'').trim()||null;
 const q=Number(v('quantite'));
 // La sélection de produits et son total sont joints au message (aucune colonne supplémentaire).
 const message=[v('selection')&&'Sélection :\n'+v('selection')+'\nTotal indicatif : '+v('total'),v('message')].filter(Boolean).join('\n\n').slice(0,5000)||null;
 return {profil:v('profil'),famille:v('famille'),objet:v('objet'),produit:v('produit'),version:v('version'),coloris:v('coloris'),quantite:Number.isInteger(q)&&q>0?q:null,structure:v('structure'),message,utiliser_cagnotte:Boolean(form.elements.namedItem('cagnotte')?.checked)};
}
window.bbdEspace={configured,record,signedIn:async()=>Boolean(configured&&await session())};

// Formulaire de devis : client connecté → e-mail prérempli et mention du suivi automatique.
const quote=document.querySelector('#quote-form');
if(quote&&configured)(async()=>{if(!(await session())||!(await validated()))return;try{const u=await me();const mail=quote.elements.namedItem('email');if(mail&&!mail.value)mail.value=u.email;const hint=document.querySelector('.espace-hint');if(hint){hint.querySelector('strong').textContent=u.email;hint.hidden=false;}}catch{}})();

// ---------------------------------------------------------------------------
// Page Espace pro (la gestion est dans /admin/)
// ---------------------------------------------------------------------------
const root=document.querySelector('[data-espace]');
if(!root)return;

const show=state=>root.querySelectorAll('[data-state]').forEach(p=>p.hidden=p.dataset.state!==state);
const flash=(msg,kind='')=>{const f=root.querySelector('.espace-flash');f.textContent=msg;f.dataset.kind=kind;f.hidden=!msg;};
if(!configured){show('off');return;}

const loginForm=root.querySelector('.espace-login');
if(loginForm&&recall(PRO)?.email)loginForm.elements.email.value=recall(PRO).email;
loginForm?.addEventListener('submit',async e=>{
 e.preventDefault();const email=loginForm.elements.email.value.trim();const btn=loginForm.querySelector('button');
 if(!loginForm.reportValidity())return;btn.disabled=true;flash('');
 try{await sendLink(email);root.querySelector('.espace-sent-email').textContent=email;show('sent');}
 catch(err){flash(err.message,'error');}finally{btn.disabled=false;}
});
root.querySelectorAll('[data-espace-logout]').forEach(b=>b.addEventListener('click',logout));
root.querySelector('[data-espace-retry]')?.addEventListener('click',()=>show('login'));

function timeline(r){
 if(r.status==='annulee')return el('p',{class:'espace-cancel',text:'Demande annulée.'});
 const at=STEPS.indexOf(r.status);
 return el('ol',{class:'espace-steps','aria-label':'Avancement'},STEPS.map((s,i)=>el('li',{class:i<at?'done':i===at?'current':'','aria-current':i===at?'step':null},el('span',{class:'espace-dot','aria-hidden':'true'}),el('span',{text:STATUS[s]}))));
}
function details(r){
 const rows=[['Version',r.version],['Coloris',r.coloris],['Quantité',r.quantite],['Structure',r.structure]].filter(([,x])=>x);
 return el('dl',{class:'espace-details'},rows.map(([k,x])=>el('div',{},el('dt',{text:k}),el('dd',{text:String(x)}))));
}
function trackingNode(t){
 if(!t)return null;const isUrl=/^https:\/\/\S+$/.test(t);
 return el('p',{class:'espace-tracking'},'Suivi du colis : ',isUrl?el('a',{href:t,target:'_blank',rel:'noopener noreferrer',text:'suivre mon colis'}):el('strong',{text:t}));
}
function cagnotteNode(r){
 if(Number(r.cagnotte_deduite)>0)return el('p',{class:'espace-amount espace-amount--pot'},'Cagnotte de parrainage déduite : ',el('strong',{text:money(r.cagnotte_deduite)}));
 return r.utiliser_cagnotte?el('p',{class:'espace-date',text:'Utilisation de votre cagnotte de parrainage demandée.'}):null;
}
function requestCard(r){
 return el('article',{class:'espace-card'},
  el('header',{class:'espace-card-head'},el('div',{},el('p',{class:'espace-ref',text:r.reference}),el('h3',{text:r.objet||r.produit||'Demande de devis'}),el('p',{class:'espace-date',text:'Envoyée le '+date(r.created_at)})),el('span',{class:'espace-badge','data-status':r.status,text:STATUS[r.status]||r.status})),
  timeline(r),details(r),r.message?el('p',{class:'espace-message',text:r.message}):null,
  r.amount_ttc!=null?el('p',{class:'espace-amount'},'Montant du devis : ',el('strong',{text:money(r.amount_ttc)+' TTC'})):null,
  cagnotteNode(r),
  r.note?el('p',{class:'espace-note'},el('strong',{text:'Message de BBD : '}),r.note):null,
  trackingNode(r.tracking));
}

async function parrainView(){
 const box=root.querySelector('.espace-parrain');if(!box)return;
 if(document.querySelector('a[href="/espace-pro/parrainage/"]')===null)return; // programme fermé (parrainageOuvert: false)
 let rows;try{rows=await api('/rest/v1/parrainages?select=code,statut,cagnotte,note');}catch{return;}
 const p=rows&&rows[0];
 if(!p){box.replaceChildren(el('div',{class:'espace-parrain-none'},el('p',{},el('strong',{text:'Programme de parrainage. '}),'Partagez un code promo à votre nom : chaque achat de vos contacts sur bbd-officiel.fr alimente une cagnotte déduite de vos devis.'),el('a',{class:'btn outline',href:'/espace-pro/parrainage/#demande',text:'Demander mon code'})));box.hidden=false;return;}
 const copy=el('button',{type:'button',class:'btn outline',text:'Copier le code'});
 copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(p.code);copy.textContent='Code copié';}catch{copy.textContent='Sélectionnez le code pour le copier';}setTimeout(()=>{copy.textContent='Copier le code';},2500);});
 box.replaceChildren(el('div',{class:'espace-parrain-card'},
  el('div',{class:'espace-parrain-part'},el('p',{class:'espace-ref',text:'Mon code de parrainage'}),el('p',{class:'espace-parrain-code',text:p.code}),p.statut==='suspendu'?el('p',{class:'espace-cancel',text:'Code suspendu : contactez BBD Officiel.'}):el('p',{class:'espace-date',text:'À partager : vos contacts le saisissent sur bbd-officiel.fr.'}),copy),
  el('div',{class:'espace-parrain-part espace-parrain-pot'},el('p',{class:'espace-ref',text:'Ma cagnotte'}),el('p',{class:'espace-parrain-amount',text:money(p.cagnotte)}),el('p',{class:'espace-date',text:'Déduite de vos devis : cochez « utiliser ma cagnotte » dans votre demande.'}),el('a',{class:'btn',href:'/devis/?cagnotte=1&source=cagnotte',text:'Utiliser ma cagnotte'})),
  p.note?el('p',{class:'espace-note'},el('strong',{text:'Message de BBD : '}),p.note):null));
 box.hidden=false;
}
// Informations déjà données dans la demande de devis : reprises dans la demande d'accès.
function prefillAccess(form,user){
 const d=recall(PRO);if(!d||d.email!==String(user.email).toLowerCase())return;
 const profil={eleveurs:'eleveur',clubs:'club',evenements:'organisateur',autre:'autre'}[d.profil];
 for(const [n,val]of [['nom',d.nom],['structure',d.structure],['profil',profil],['telephone',d.telephone],['site',d.site]]){const f=form.elements.namedItem('acces-'+n);if(f&&val&&!f.value)f.value=val;}
}
async function accessGate(user){
 if(await validated())return true;
 const rows=await api('/rest/v1/membres?select=statut,note');const m=rows&&rows[0];
 if(!m){const form=root.querySelector('.espace-access');form.elements.email.value=user.email;prefillAccess(form,user);show('access');return false;}
 if(m.statut==='refuse'){const n=root.querySelector('.espace-refused-note');if(m.note){n.textContent='Message de BBD : '+m.note;n.hidden=false;}show('refused');return false;}
 show('pending');return false;
}
const accessForm=root.querySelector('.espace-access');
accessForm?.addEventListener('submit',async e=>{
 e.preventDefault();if(!accessForm.reportValidity())return;const btn=accessForm.querySelector('[type=submit]');btn.disabled=true;flash('');
 const v=n=>accessForm.elements.namedItem(n).value.trim()||null;
 try{
  await api('/rest/v1/membres',{method:'POST',prefer:'return=minimal',body:{nom:v('acces-nom'),structure:v('acces-structure'),profil:v('acces-profil'),telephone:v('acces-telephone'),site:v('acces-site')}});
  // Copie par e-mail à BBD via Netlify Forms (site publié uniquement) ; un échec n'empêche pas la demande.
  if(accessForm.hasAttribute('data-netlify'))fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(accessForm)).toString()}).catch(()=>{});
  forget(PRO);show('pending');window.scrollTo({top:root.offsetTop-90});
 }catch(err){flash(/duplicate|unique/i.test(err.message)?'Une demande d’accès existe déjà pour cette adresse.':err.message,'error');}
 finally{btn.disabled=false;}
});
async function clientView(){
 const user=await me();root.querySelectorAll('.espace-user').forEach(n=>n.textContent=user.email);
 if(!(await accessGate(user)))return;
 forget(PRO);await recordWaiting(user);
 const list=await api('/rest/v1/requests?select=*&order=created_at.desc');
 const box=root.querySelector('.espace-list');box.replaceChildren();
 const open=list.filter(r=>!['livree','annulee'].includes(r.status)).length;
 root.querySelector('.espace-count').textContent=list.length?`${list.length} demande${list.length>1?'s':''} · ${open} en cours`:'Aucune demande pour le moment';
 root.querySelector('.espace-empty').hidden=list.length>0;
 list.forEach(r=>box.append(requestCard(r)));
 await parrainView();
 const membre=(await api('/rest/v1/membres?select=*'))?.find(m=>m.user_id===user.id)||null;
 window.bbdPro?.({root,api,el,money,date,membre,email:user.email});
 show('dashboard');
}

(async()=>{
 if(linkError)flash('Le lien de connexion n’est plus valable. Demandez-en un nouveau.','error');
 if(!(await session())){show('login');return;}
 show('loading');
 try{await clientView();}
 catch(err){flash(err.message,'error');show(read()?'dashboard':'login');}
})();
})();
