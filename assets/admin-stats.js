// Back-office : statistiques de trafic, calculées dans le navigateur à partir de la table « visites ».
(()=>{
const A=window.bbdAdmin;if(!A?.pret)return;const {el,bouton,choix,pluriel}=A;
const PERIODES=[['7','7 derniers jours'],['30','30 derniers jours'],['90','3 derniers mois'],['365','12 derniers mois']];
const jourCle=d=>new Date(d).toLocaleDateString('fr-CA');
const duree=s=>s<60?Math.round(s)+' s':Math.floor(s/60)+' min '+String(Math.round(s%60)).padStart(2,'0');
const pc=(a,b)=>b?Math.round(a/b*100):0;
const moyenne=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:0;
const compter=l=>{const m=new Map();l.forEach(x=>m.set(x,(m.get(x)||0)+1));return [...m].sort((a,b)=>b[1]-a[1]);};
const parVisite=v=>{const m=new Map();v.forEach(x=>{if(!m.has(x.visite))m.set(x.visite,[]);m.get(x.visite).push(x);});return m;};
const svg=(t,a)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);return e;};

// Barres horizontales : libellé, barre, valeur écrite. max = valeur de la barre pleine.
function barres(rows,{max,entetes,action}={}){
 const m=max||Math.max(1,...rows.map(r=>r.v));
 return el('table',{class:'barres'},entetes&&el('thead',{},el('tr',{},entetes.map(h=>el('th',{scope:'col',text:h})))),el('tbody',{},rows.map(r=>{const b=el('i',{class:'barre'});b.style.width=Math.max(1,r.v/m*100)+'%';return el('tr',{},el('th',{scope:'row'},action&&r.id?bouton(r.t,()=>action(r.id),{cls:'b--lien'}):r.t,r.s&&el('small',{text:r.s})),el('td',{class:'piste'},b),el('td',{class:'valeur',text:r.e??r.v.toLocaleString('fr-FR')}));})));
}
// Visites par jour (ou par semaine au-delà de 3 mois) : une seule série, valeur au survol et au clavier.
function courbe(points,nom){
 const W=860,H=220,B=24,G=34,max=Math.max(1,...points.map(p=>p.v)),pas=max<=5?1:Math.ceil(max/4/(10**Math.floor(Math.log10(max/4))))*10**Math.floor(Math.log10(max/4)),haut=Math.ceil(max/pas)*pas,y=v=>H-B-(H-B-12)*v/haut,w=(W-G)/points.length;
 const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'courbe',role:'img','aria-label':nom+' : maximum '+max}),info=el('p',{class:'courbe-info',role:'status',text:'Survolez une colonne pour lire sa valeur.'});
 for(let v=0;v<=haut;v+=pas){s.append(svg('line',{x1:G,x2:W,y1:y(v),y2:y(v),class:v?'trait':'base'}));const t=svg('text',{x:G-8,y:y(v)+4,'text-anchor':'end'});t.textContent=v;s.append(t);}
 points.forEach((p,i)=>{
  const x=G+i*w,l=Math.max(2,Math.min(28,w-2)),cx=x+(w-l)/2,g=svg('g',{tabindex:'0',class:'colonne'}),t=svg('title',{});t.textContent=p.t+' : '+pluriel(p.v,'visite');
  const r=Math.min(4,l/2),yy=y(p.v),bas=y(0);
  g.append(t,svg('rect',{x,y:8,width:w,height:H-B-8,class:'cible'}));if(p.v)g.append(svg('path',{d:`M${cx} ${bas}V${Math.min(bas,yy+r)}Q${cx} ${yy} ${cx+r} ${yy}H${cx+l-r}Q${cx+l} ${yy} ${cx+l} ${Math.min(bas,yy+r)}V${bas}Z`}));
  const dire=()=>{info.textContent=t.textContent;};g.addEventListener('pointerenter',dire);g.addEventListener('focus',dire);s.append(g);
  if(i%Math.ceil(points.length/7)===0){const n=svg('text',{x:x+w/2,y:H-6,'text-anchor':i===0?'start':'middle'});n.textContent=p.c;s.append(n);}
 });
 return el('div',{class:'courbe-zone'},s,info);
}
const carte=(titre,aide,...k)=>el('section',{class:'bloc'},el('h2',{text:titre}),aide&&el('p',{class:'aide',text:aide}),k);

A.vues.stats=async(jours='30',...chemin)=>{
 const n=Number(jours)||30,fin=Date.now(),debut=new Date();debut.setHours(0,0,0,0);debut.setDate(debut.getDate()-n+1);
 const avantDebut=new Date(debut-n*864e5),tout=await A.toutLire('/rest/v1/visites?select=visite,page,titre,source,campagne,appareil,arrivee,duree,profondeur,blocs,clics,actions&order=arrivee.asc&arrivee=gte.'+avantDebut.toISOString());
 const liste=x=>Array.isArray(x)?x:[];for(const x of tout){x.blocs=liste(x.blocs).filter(s=>typeof s==='string');x.clics=liste(x.clics).filter(c=>Array.isArray(c)&&c.every(t=>typeof t==='string'));x.actions=liste(x.actions).filter(a=>Array.isArray(a)&&typeof a[0]==='string');}
 const v=tout.filter(x=>new Date(x.arrivee)>=debut),avant=tout.filter(x=>new Date(x.arrivee)<debut),visites=parVisite(v),vAvant=parVisite(avant);
 const sel=choix(PERIODES,String(n),{'aria-label':'Période'}),page=chemin.length?'/'+chemin.join('/'):null;sel.addEventListener('change',()=>{location.hash='stats/'+sel.value+(page?page:'');});
 const nomP=u=>A.nomPage(u);
 if(!v.length)return [A.tete('Statistiques','Trafic du site, mesuré sans cookie, sans nom ni adresse e-mail.',sel),A.vide('Aucune visite mesurée sur cette période. Les premières données arrivent dès qu’un visiteur ouvre le site en ligne.')];
 if(page)return detail(page,v,visites,sel,n,nomP);
 const evol=(a,b)=>!b?'pas de comparaison':a===b?'stable':(a>b?'+':'−')+Math.abs(Math.round((a-b)/b*100))+' % par rapport à la période précédente';
 const actions=v.flatMap(x=>x.actions.map(a=>[...a])),dem=m=>[...m.values()].filter(l=>l.some(x=>x.actions.some(a=>a[0]==='demande'))).length,temps=m=>moyenne([...m.values()].map(l=>l.reduce((s,x)=>s+x.duree,0)));
 const kpi=(val,t,e)=>el('div',{class:'tuile'},el('strong',{text:val}),el('span',{text:t}),e&&el('small',{text:e}));
 // Jours ou semaines
 const pts=[],parJour=new Map();for(const l of visites.values()){const k=jourCle(l[0].arrivee);parJour.set(k,(parJour.get(k)||0)+1);}
 const groupe=n>90?7:1;for(let i=0;i<n;i+=groupe){const d=new Date(debut);d.setDate(d.getDate()+i);let s=0;for(let j=0;j<groupe&&i+j<n;j++){const x=new Date(d);x.setDate(x.getDate()+j);s+=parJour.get(jourCle(x))||0;}if(+d<=fin)pts.push({v:s,t:(groupe>1?'Semaine du ':'')+d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}),c:d.toLocaleDateString('fr-FR',{day:'numeric',month:'short'})});}
 // Pages
 const sorties=compter([...visites.values()].map(l=>l.at(-1).page)),sort=new Map(sorties),pages=compter(v.map(x=>x.page)).map(([u,c])=>{const l=v.filter(x=>x.page===u);return {u,c,d:moyenne(l.map(x=>x.duree)),p:moyenne(l.map(x=>x.profondeur)),s:sort.get(u)||0};});
 const ouvrir=u=>{location.hash='stats/'+n+u;};
 const tableau=el('div',{class:'defile'},el('table',{class:'table'},el('thead',{},el('tr',{},['Page','Vues','Temps moyen','Part de page lue','Dernière page de la visite'].map(h=>el('th',{scope:'col',text:h})))),el('tbody',{},pages.slice(0,25).map(p=>el('tr',{},el('th',{scope:'row'},bouton(nomP(p.u),()=>ouvrir(p.u),{cls:'b--lien'})),el('td',{text:p.c.toLocaleString('fr-FR')}),el('td',{text:duree(p.d)}),el('td',{text:Math.round(p.p)+' %'}),el('td',{text:pc(p.s,p.c)+' % ('+p.s+')'}))))));
 // Parcours
 const nb=f=>[...visites.values()].filter(f).length,tot=visites.size,etapes=[['Visites',tot],['Ont ouvert une fiche produit',nb(l=>l.some(x=>x.page.startsWith('/produits/')))],['Ont ajouté un produit à leur sélection',nb(l=>l.some(x=>x.actions.some(a=>a[0]==='selection')))],['Ont ouvert la demande de devis',nb(l=>l.some(x=>x.page==='/devis/'))],['Ont envoyé leur demande',nb(l=>l.some(x=>x.actions.some(a=>a[0]==='demande')))]];
 const clics=compter(v.flatMap(x=>x.clics.map(c=>JSON.stringify(c)))).slice(0,15).map(([k,c])=>{const [t,vers]=JSON.parse(k);return {t:t||'(sans texte)',s:vers?'vers '+(vers[0]==='/'?nomP(vers):vers):'',v:c};});
 const prem=[...visites.values()].map(l=>l[0]),simple=(l,nom)=>compter(l).slice(0,8).map(([t,c])=>({t:nom?nom(t):t,v:c,e:c+' ('+pc(c,tot)+' %)'}));
 const prod=compter(v.filter(x=>x.page.startsWith('/produits/')).map(x=>x.page)).slice(0,10).map(([u,c])=>({t:nomP(u).replace(/^Fiche : /,''),id:u,v:c,s:pluriel(actions.filter(a=>a[0]==='selection'&&'/produits/'+a[1]+'/'===u).length,'ajout')+' à la sélection'}));
 const rech=new Map();actions.filter(a=>a[0]==='recherche').forEach(([,m,r])=>{const x=rech.get(m)||{v:0,z:0};x.v++;if(!r)x.z++;rech.set(m,x);});const recherches=[...rech].sort((a,b)=>b[1].v-a[1].v).slice(0,12).map(([t,x])=>({t,v:x.v,s:x.z?'sans résultat':''}));
 const csv=()=>{const q=x=>'"'+String(x).replace(/"/g,'""')+'"',l=[['Page','Adresse','Vues','Temps moyen (s)','Part lue (%)','Dernière page'],...pages.map(p=>[nomP(p.u),p.u,p.c,Math.round(p.d),Math.round(p.p),p.s])].map(r=>r.map(q).join(';')).join('\r\n');const a=el('a',{href:URL.createObjectURL(new Blob(['\ufeff'+l],{type:'text/csv'})),download:'bbd-pages-'+jourCle(fin)+'.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);};
 return [A.tete('Statistiques','Trafic du site, mesuré sans cookie, sans nom ni adresse e-mail. Vos propres visites ne sont pas comptées quand vous êtes connecté ici.',sel,bouton('Télécharger les pages (CSV)',csv,{cls:'b--clair'})),
  el('div',{class:'tuiles'},kpi(tot.toLocaleString('fr-FR'),'visites',evol(tot,vAvant.size)),kpi(v.length.toLocaleString('fr-FR'),'pages vues',evol(v.length,avant.length)),kpi(duree(temps(visites)),'temps moyen par visite',evol(Math.round(temps(visites)),Math.round(temps(vAvant)))),kpi(dem(visites).toLocaleString('fr-FR'),'visites avec une demande envoyée',evol(dem(visites),dem(vAvant)))),
  carte(groupe>1?'Visites par semaine':'Visites par jour',null,courbe(pts,'Visites')),
  carte('Pages les plus ouvertes','Ouvrez une page pour voir jusqu’où elle est lue et ce qui y est cliqué.',tableau),
  el('div',{class:'deux-egales'},carte('Ce qui est le plus cliqué',null,clics.length?barres(clics):A.vide('Aucun clic mesuré.')),carte('Où les visites s’arrêtent','Dernière page ouverte avant de quitter le site.',barres(sorties.slice(0,12).map(([u,c])=>({t:nomP(u),id:u,v:c,e:c+' ('+pc(c,tot)+' %)'})),{action:ouvrir}))),
  carte('Du catalogue à la demande de devis','Nombre de visites arrivées à chaque étape. La plus forte baisse montre où vous perdez du monde.',barres(etapes.map(([t,c])=>({t,v:c,e:c+' ('+pc(c,tot)+' %)'})),{max:tot})),
  el('div',{class:'deux-egales'},carte('Produits les plus regardés',null,prod.length?barres(prod,{action:ouvrir}):A.vide('Aucune fiche ouverte.')),carte('Mots recherchés','« Sans résultat » : une demande à laquelle le catalogue ne répond pas encore.',recherches.length?barres(recherches):A.vide('Aucune recherche.'))),
  el('div',{class:'deux-egales'},carte('D’où viennent les visites',null,barres(simple(prem.map(x=>x.source||'')).map(x=>({...x,t:x.t||'Accès direct, e-mail ou QR code'})))),carte('Appareils',null,barres(simple(prem.map(x=>x.appareil||'inconnu'),t=>({mobile:'Téléphone',tablette:'Tablette',ordinateur:'Ordinateur'}[t]||'Non identifié')))),prem.some(x=>x.campagne)&&carte('Salons et campagnes','Repère placé dans le lien ou le QR code (?campagne=…).',barres(simple(prem.map(x=>x.campagne).filter(Boolean)))))];
};
function detail(u,v,visites,sel,n,nomP){
 const l=v.filter(x=>x.page===u);if(!l.length)return [el('a',{class:'retour',href:'#stats/'+n},A.ico('retour'),'Toutes les pages'),A.tete(nomP(u),null,sel),A.vide('Aucune visite de cette page sur la période.')];
 // Ordre des parties : celui de la vue la plus complète, complété par les autres.
 const ordre=[];l.map(x=>x.blocs).sort((a,b)=>b.length-a.length).forEach(b=>b.forEach((s,i)=>{if(!ordre.includes(s)){const p=b[i-1];ordre.splice(p?ordre.indexOf(p)+1:0,0,s);}}));
 const vues=ordre.map(s=>({t:s,v:l.filter(x=>x.blocs.includes(s)).length})),arrets=new Map(compter(l.map(x=>[...x.blocs].sort((a,b)=>ordre.indexOf(a)-ordre.indexOf(b)).at(-1)).filter(Boolean)));
 const clics=compter(l.flatMap(x=>x.clics.map(c=>JSON.stringify(c)))).slice(0,20).map(([k,c])=>{const [t,vers]=JSON.parse(k);return {t:t||'(sans texte)',s:vers?'vers '+(vers[0]==='/'?nomP(vers):vers):'',v:c};});
 const suites=compter([...visites.values()].flatMap(s=>s.map((x,i)=>x.page===u?(s[i+1]?.page||''):null).filter(x=>x!==null))).slice(0,8);
 const kpi=(a,b)=>el('div',{class:'tuile'},el('strong',{text:a}),el('span',{text:b}));
 return [el('a',{class:'retour',href:'#stats/'+n},A.ico('retour'),'Toutes les pages'),A.tete(nomP(u),u,sel),
  el('div',{class:'tuiles'},kpi(l.length.toLocaleString('fr-FR'),'vues'),kpi(duree(moyenne(l.map(x=>x.duree))),'temps moyen'),kpi(Math.round(moyenne(l.map(x=>x.profondeur)))+' %','de la page lue en moyenne')),
  carte('Jusqu’où la page est lue','Part des vues qui atteignent chaque partie, de haut en bas.',vues.length?barres(vues.map(x=>({...x,e:pc(x.v,l.length)+' %',s:(arrets.get(x.t)||0)+' s’arrêtent ici'})),{max:l.length}):A.vide('Page trop courte pour être découpée.')),
  el('div',{class:'deux-egales'},carte('Ce qui est cliqué sur cette page',null,clics.length?barres(clics):A.vide('Aucun clic.')),carte('Et ensuite ?','Page ouverte juste après.',barres(suites.map(([x,c])=>({t:x?nomP(x):'Quitte le site',v:c,e:c+' ('+pc(c,l.length)+' %)'})))))];
}
})();
