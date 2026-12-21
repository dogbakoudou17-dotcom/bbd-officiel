// Mesure de fréquentation de BBD Officiel : aucun cookie, aucune adresse IP enregistrée, aucun nom ni e-mail.
// Le numéro de visite est tiré au hasard et disparaît à la fermeture de l'onglet. Données lues dans /admin/ uniquement.
(()=>{
const meta=n=>document.querySelector(`meta[name="${n}"]`)?.content||'';
const BASE=meta('bbd-supabase-url').replace(/\/$/,''),KEY=meta('bbd-supabase-key'),page=meta('bbd-page');
const lire=(s,k)=>{try{return s.getItem(k);}catch{return null;}},ecrire=(s,k,v)=>{try{v==null?s.removeItem(k):s.setItem(k,v);}catch{}};
// Choix du visiteur (page Confidentialité).
const bouton=document.querySelector('[data-mesure]'),etat=document.querySelector('[data-mesure-etat]');
const signal=navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true;
const refus=()=>signal||lire(localStorage,'bbd-mesure')==='non';
const oublier=()=>{for(const k of ['bbd-visite','bbd-source','bbd-campagne'])ecrire(sessionStorage,k,null);};
if(refus())oublier();
if(bouton){
 const dire=()=>{bouton.hidden=signal;bouton.textContent=refus()?'Accepter la mesure de fréquentation':'Refuser la mesure de fréquentation';etat.textContent=refus()?(signal?'Votre navigateur demande à ne pas être suivi : vos visites ne sont pas mesurées.':'Vos visites ne sont pas mesurées sur cet appareil.'):'Vos visites sont comptées, sans vous identifier.';};
 bouton.addEventListener('click',()=>{ecrire(localStorage,'bbd-mesure',refus()?null:'non');if(refus())oublier();dire();});dire();
}
// Non comptés : refus, robots, aperçu dans le back-office et collaborateurs connectés à /admin/.
if(!BASE||!page||refus()||navigator.webdriver||window.top!==window||lire(localStorage,'bbd-admin-session'))return;
if(!crypto.randomUUID)return;
let visite=lire(sessionStorage,'bbd-visite');if(!visite){visite=crypto.randomUUID();ecrire(sessionStorage,'bbd-visite',visite);}
const param=new URLSearchParams(location.search);
let source=lire(sessionStorage,'bbd-source');
if(source===null){try{const h=document.referrer&&new URL(document.referrer).hostname.replace(/^www\./,'');source=h&&h!==location.hostname.replace(/^www\./,'')?h:'';}catch{source='';}ecrire(sessionStorage,'bbd-source',source);}
const c=(param.get('campagne')||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60);if(c)ecrire(sessionStorage,'bbd-campagne',c);
const id=crypto.randomUUID(),campagne=c||lire(sessionStorage,'bbd-campagne')||'';
const appareil=innerWidth<768?'mobile':innerWidth<1100&&matchMedia('(pointer:coarse)').matches?'tablette':'ordinateur';
const court=(t,n=60)=>String(t||'').replace(/\s+/g,' ').trim().slice(0,n);
let duree=0,profondeur=0,actif=Date.now(),envoye='';
const clics=[],actions=[],vus=new Set();
const sections=[...document.querySelectorAll('main > *')].filter(s=>s.querySelector('h1,h2')&&!s.matches('nav')),noms=sections.map(s=>court(s.querySelector('h1,h2').innerText));
if('IntersectionObserver' in window){const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)vus.add(sections.indexOf(e.target));}),{rootMargin:'0px 0px -25% 0px'});sections.forEach(s=>o.observe(s));}
const defile=()=>{const h=document.documentElement.scrollHeight;profondeur=Math.max(profondeur,Math.min(100,Math.round((scrollY+innerHeight)/h*100)));};
addEventListener('scroll',()=>{actif=Date.now();defile();},{passive:true});addEventListener('load',defile);defile();
for(const t of ['pointerdown','keydown','pointermove'])addEventListener(t,()=>{actif=Date.now();},{passive:true});
// Temps réellement passé : onglet visible et activité depuis moins d'une minute.
setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-actif<60000)duree++;},1000);
addEventListener('click',e=>{
 const b=e.target.closest?.('a,button,summary');if(!b||clics.length>=40||b===bouton)return;
 if(b.closest('[data-espace]')&&!b.closest('.espace-box'))return; // aucun détail des dossiers clients
 const produit=b.closest('.pcard')?.querySelector('h3')?.textContent;
 const texte=court(b.getAttribute('aria-label')||b.innerText||b.querySelector('img')?.alt);
 const href=b.getAttribute('href')||'';let vers='';try{const u=new URL(href,location.href);vers=!href?'':u.origin===location.origin?u.pathname:u.protocol==='mailto:'||u.protocol==='tel:'?u.protocol.slice(0,-1):u.hostname;}catch{}
 clics.push([produit&&texte!==court(produit)?court(produit+' : '+texte):texte,vers]);
 if(b.matches('[data-add]'))actions.push(['selection',b.dataset.add]);
 if(b.id==='product-add'||b.matches('.mobile-cta button'))actions.push(['selection',document.querySelector('.product-config')?.dataset.product||'']);
},true);
if(page==='/merci/')actions.push(['demande','']);
const envoyer=()=>{
 if(refus())return; // refus exprimé pendant la visite : plus aucun envoi, même pour cette page
 const vuesTriees=[...vus].sort((a,b)=>a-b).map(i=>noms[i]).slice(0,30);
 const corps={id,visite,page,titre:court(document.title.replace(/ \| BBD Officiel$/,''),160),source,campagne,appareil,duree,profondeur,blocs:vuesTriees,clics,actions:actions.slice(0,80)};
 const s=JSON.stringify({v:corps});if(s===envoye)return;envoye=s;
 fetch(BASE+'/rest/v1/rpc/mesurer',{method:'POST',keepalive:true,headers:{apikey:KEY,'Content-Type':'application/json'},body:s}).catch(()=>{});
};
// Recherche tapée dans le catalogue, avec le nombre de résultats.
const recherche=document.querySelector('[data-resultat]'),champ=document.querySelector('#mk-q');let attente;
const noter=()=>{const mot=court(champ.value,40).toLowerCase();if(mot.length<3||/@|(?:\d[ .-]?){6}/.test(mot)||location.pathname!=='/solutions/')return;const vide=!document.querySelector('[data-vide]').hidden;const x=actions.find(a=>a[0]==='recherche'&&(mot.startsWith(a[1])||a[1].startsWith(mot)));if(x){x[1]=mot;x[2]=vide?0:1;}else if(actions.length<30)actions.push(['recherche',mot,vide?0:1]);};
if(recherche&&champ){champ.addEventListener('input',()=>{clearTimeout(attente);attente=setTimeout(noter,1200);});if(champ.value)setTimeout(noter,50);}
setTimeout(envoyer,2500);setInterval(envoyer,30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')envoyer();});addEventListener('pagehide',envoyer);
})();
