// Back-office : connexion, appels à Supabase, composants partagés. Aucun HTML n'est construit à partir des données.
(()=>{
const meta=n=>document.querySelector(`meta[name="${n}"]`)?.content||'';
const BASE=meta('bbd-supabase-url').replace(/\/$/,''),KEY=meta('bbd-supabase-key'),STORE='bbd-admin-session';
const lire=()=>{try{return JSON.parse(localStorage.getItem(STORE)||'null');}catch{return null;}};
const ecrire=s=>{try{s?localStorage.setItem(STORE,JSON.stringify(s)):localStorage.removeItem(STORE);}catch{}};
const A=window.bbdAdmin={pret:Boolean(BASE&&KEY),lienExpire:false,acces:null,vues:{}};

// Retour du lien de connexion reçu par e-mail.
(()=>{const h=new URLSearchParams(location.hash.slice(1));if(h.get('access_token'))ecrire({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_at:Date.now()+Number(h.get('expires_in')||3600)*1000});else if(h.get('error_description'))A.lienExpire=true;else return;history.replaceState(null,'',location.pathname);})();
let enCours=null;
async function session(){
 const s=lire();if(!s||s.expires_at>Date.now()+60000)return s;
 return enCours??=(async()=>{try{const r=await fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});if(!r.ok)throw 0;const j=await r.json(),n={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+j.expires_in*1000};ecrire(n);return n;}catch{ecrire(null);return null;}finally{enCours=null;}})();
}
const traduire=m=>/row-level security|permission denied/i.test(m)?'Votre accès ne permet pas cette modification.':/duplicate|unique/i.test(m)?'Cet élément existe déjà.':/Failed to fetch|NetworkError/i.test(m)?'Connexion internet indisponible. Réessayez dans un instant.':m||'Le service ne répond pas pour le moment.';
async function appel(url,opt){
 let r;try{r=await fetch(url,opt);}catch(e){throw new Error(traduire(e.message));}
 if(r.status===401){ecrire(null);location.reload();throw new Error('Votre session a expiré. Reconnectez-vous.');}
 if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(traduire(j.msg||j.message||j.error_description||j.error));}
 return r;
}
async function api(path,{method='GET',body,prefer,headers}={}){
 const s=await session();
 const r=await appel(BASE+path,{method,headers:{apikey:KEY,'Content-Type':'application/json',...(s?{Authorization:'Bearer '+s.access_token}:{}),...(prefer?{Prefer:prefer}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 return r.status===204?null:r.json().catch(()=>null);
}
const rpc=(nom,body={})=>api('/rest/v1/rpc/'+nom,{method:'POST',body});
const envoyerLien=async email=>{await appel(BASE+'/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+'/admin/'),{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:true})});};
const deconnexion=async()=>{try{await api('/auth/v1/logout',{method:'POST'});}catch{}ecrire(null);location.reload();};

// ---- Composants ----
const el=(tag,attrs={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k==='value')e.value=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v);}for(const k of kids.flat(9))if(k!=null&&k!==false)e.append(k.nodeType?k:document.createTextNode(String(k)));return e;};
const PIC={accueil:'M4 11 12 4l8 7v9h-5v-6H9v6H4z',demandes:'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',pros:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11.500a2.500 2.500 0 1 0 0-5M16 14.300c3 .3 5 2.700 5 5.700',cadeau:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C10.500 4.500 6 4 6 6.500S9.500 8 12 8zm0 0c1.500-3.500 6-4 6-1.500S14.500 8 12 8z',produits:'m3 7.500 9-4.500 9 4.500v9L12 21l-9-4.500zM3 7.500l9 4.500 9-4.500M12 12v9',rayons:'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',visuels:'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.500 9.500h.01',textes:'M4 6h16M4 11h16M4 16h10',articles:'M4 4h13v16H4zM17 8h3v10a2 2 0 0 1-3 2M7 8h7M7 12h7M7 16h4',stats:'M4 20V10M10 20V4M16 20v-7M22 20H2',reglages:'M4 7h10M18 7h2M4 17h4M12 17h8M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',equipe:'M12 3 19 6v6c0 4.400-2.900 7.600-7 9-4.100-1.400-7-4.600-7-9V6zM9 12l2 2 4-4',publier:'M12 16V4M7 9l5-5 5 5M4 20h16',plus:'M12 5v14M5 12h14',haut:'M12 19V5M6 11l6-6 6 6',bas:'M12 5v14M6 13l6 6 6-6',croix:'M6 6l12 12M18 6 6 18',photo:'M12 16V5M8 9l4-4 4 4M4 15v5h16v-5',oeil:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',retour:'M19 12H5M11 6l-6 6 6 6',menu:'M4 6h16M4 12h16M4 18h16'};
const ico=n=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ico');s.setAttribute('aria-hidden','true');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',PIC[n]||PIC.produits);s.append(p);return s;};
const bouton=(texte,action,{cls='',icone,titre,type='button'}={})=>{const b=el('button',{type,class:('b '+cls).trim(),title:titre,'aria-label':texte?null:titre},icone&&ico(icone),texte&&el('span',{text:texte}));if(action)b.addEventListener('click',async e=>{if(b.disabled)return;b.disabled=true;try{await action(e,b);}catch(err){note(err.message,true);}finally{b.disabled=false;}});return b;};
let minuteur;
const note=(texte,erreur=false)=>{let t=document.querySelector('.note');if(!t){t=el('div',{class:'note',role:'status'});document.body.append(t);}t.textContent=texte;t.dataset.erreur=erreur?'1':'';t.hidden=false;clearTimeout(minuteur);minuteur=setTimeout(()=>{t.hidden=true;},erreur?8000:3500);};
const champ=(label,controle,aide,cls='')=>{const id=controle.id||=('c'+Math.random().toString(36).slice(2,9));return el('div',{class:('champ '+cls).trim()},el('label',{for:id,text:label}),controle,aide&&el('p',{class:'aide',text:aide}));};
const texte=(value='',attrs={})=>el('input',{type:'text',...attrs,value:value??''});
const nombre=(value,attrs={})=>el('input',{type:'number',min:'0',step:'0.01',inputmode:'decimal',...attrs,value:value??''});
const zone=(value='',attrs={})=>{const t=el('textarea',{rows:'3',...attrs,value:value??''});const ajuster=()=>{t.style.height='auto';t.style.height=Math.min(t.scrollHeight+2,420)+'px';};t.addEventListener('input',ajuster);requestAnimationFrame(ajuster);return t;};
const choix=(options,value,attrs={})=>el('select',{...attrs,value:undefined},options.map(([v,t])=>{const o=el('option',{value:v,text:t});o.selected=String(v)===String(value??'');return o;}));
const coche=(label,checked,onchange)=>{const i=el('input',{type:'checkbox',onchange:e=>onchange?.(e.target.checked)});i.checked=Boolean(checked);const l=el('label',{class:'coche'},i,el('span',{text:label}));l.input=i;return l;};
// Fenêtre de dialogue native : focus, touche Échap et lecteurs d'écran gérés par le navigateur.
const dialogue=(titre,contenu,actions=()=>[])=>new Promise(ok=>{const d=el('dialog',{class:'dialogue','aria-label':titre});const fermer=v=>{d.close();d.remove();ok(v);};d.append(el('h2',{text:titre}),el('div',{class:'dialogue-corps'},contenu),el('div',{class:'dialogue-actions'},actions(fermer)));d.addEventListener('cancel',e=>{e.preventDefault();fermer(null);});document.body.append(d);d.showModal();});
const confirmer=(titre,texte,oui='Confirmer',danger=true)=>dialogue(titre,el('p',{text:texte}),f=>[bouton('Annuler',()=>f(false),{cls:'b--clair'}),bouton(oui,()=>f(true),{cls:danger?'b--danger':''})]);
const euro=v=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(v)||0);
const jour=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
const moment=d=>new Date(d).toLocaleString('fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
const slug=t=>String(t).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/œ/g,'oe').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
const pluriel=(n,s,p=s+'s')=>n.toLocaleString('fr-FR')+' '+(n>1?p:s);

// ---- Photos : réduites dans le navigateur avant l'envoi ----
const image=s=>!s?'':/^media:/.test(s)?BASE+'/storage/v1/object/public/medias/'+s.slice(6):s;
async function reduire(source,max,qualite=.86){
 const k=Math.min(1,max/Math.max(source.width,source.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(source.width*k));c.height=Math.max(1,Math.round(source.height*k));
 c.getContext('2d').drawImage(source,0,0,c.width,c.height);
 let b=await new Promise(r=>c.toBlob(r,'image/webp',qualite));
 if(b?.type!=='image/webp'){const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let alpha=false;for(let i=3;i<x.length;i+=40)if(x[i]<250){alpha=true;break;}b=await new Promise(r=>c.toBlob(r,alpha?'image/png':'image/jpeg',qualite));}
 return {b,l:c.width,h:c.height};
}
async function deposer(b,nom){
 const s=await session(),ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'}[b.type],cle=(slug(nom).slice(0,40)||'photo')+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+'.'+ext;
 await appel(BASE+'/storage/v1/object/medias/'+cle,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+s.access_token,'Content-Type':b.type,'Cache-Control':'31536000'},body:b});
 return 'media:'+cle;
}
// Renvoie {src,l,h,mini} ; mini = vignette de 240 px (coloris).
async function envoyerPhoto(fichier,{mini=false}={}){
 if(!fichier||!/^image\//.test(fichier.type))throw new Error('Ce fichier n’est pas une photo (formats acceptés : JPG, PNG, WebP).');
 if(fichier.size>40e6)throw new Error('Cette photo dépasse 40 Mo.');
 let bmp;try{bmp=await createImageBitmap(fichier,{imageOrientation:'from-image'});}catch{throw new Error('Cette photo ne peut pas être lue. Enregistrez-la en JPG ou PNG, puis réessayez.');}
 const nom=fichier.name.replace(/\.[^.]+$/,''),g=await reduire(bmp,2000),src=await deposer(g.b,nom);let m=null;
 if(mini)m=await deposer((await reduire(bmp,240,.8)).b,nom+'-mini');
 return {src,l:g.l,h:g.h,mini:m,poids:g.b.size};
}
// Zone de dépôt : glisser-déposer, clic ou clavier.
function depot(noeud,surPhoto,{multiple=false}={}){
 const f=el('input',{type:'file',accept:'image/jpeg,image/png,image/webp',multiple,class:'fichier',tabindex:'-1','aria-hidden':'true'});noeud.append(f);let n=0;
 const prendre=async files=>{const l=[...files];if(!l.length)return;noeud.classList.add('occupe');try{for(const x of multiple?l:[l[0]])await surPhoto(x);}catch(e){note(e.message,true);}finally{noeud.classList.remove('occupe');f.value='';}};
 noeud.addEventListener('dragenter',e=>{e.preventDefault();n++;noeud.classList.add('survol');});
 noeud.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';});
 noeud.addEventListener('dragleave',()=>{if(--n<=0){n=0;noeud.classList.remove('survol');}});
 noeud.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();n=0;noeud.classList.remove('survol');prendre(e.dataTransfer.files);});
 f.addEventListener('change',()=>prendre(f.files));
 noeud.choisir=()=>f.click();return noeud;
}
// Une photo lâchée à côté d'une zone ne doit pas remplacer la page.
for(const t of ['dragover','drop'])addEventListener(t,e=>e.preventDefault());
// Texte simple : *italique*, **gras**, retour à la ligne, construit en nœuds.
const noeuds=(t,doc=document)=>{const frag=doc.createDocumentFragment();String(t).split(/(\*\*[^*]+\*\*|\*[^*]+\*|\n)/).forEach(x=>{if(!x)return;if(x==='\n')frag.append(doc.createElement('br'));else if(/^\*\*.+\*\*$/.test(x)){const s=doc.createElement('strong');s.textContent=x.slice(2,-2);frag.append(s);}else if(/^\*.+\*$/.test(x)){const s=doc.createElement('em');s.textContent=x.slice(1,-1);frag.append(s);}else frag.append(doc.createTextNode(x));});return frag;};
Object.assign(A,{api,rpc,session,envoyerLien,deconnexion,el,ico,bouton,note,champ,texte,nombre,zone,choix,coche,dialogue,confirmer,euro,jour,moment,slug,pluriel,image,envoyerPhoto,depot,noeuds,BASE});
A.peut=d=>Boolean(A.acces&&(A.acces.admin||A.acces.droits.includes(d)));
})();
