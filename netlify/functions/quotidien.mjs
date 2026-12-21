// Chaque nuit : régénère le site seulement si une remise, une annonce ou un article commence ou se termine ce jour-là.
const jour=d=>new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris'}).format(d);
export default async()=>{
 const {SUPABASE_URL,SUPABASE_ANON_KEY,BUILD_HOOK_URL}=process.env;if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!BUILD_HOOK_URL)return;
 const r=await fetch(SUPABASE_URL.trim().replace(/\/$/,'')+'/rest/v1/rpc/contenu_publie',{method:'POST',headers:{apikey:SUPABASE_ANON_KEY.trim(),'Content-Type':'application/json'},body:'{}'});
 if(!r.ok)throw new Error('Contenus illisibles : '+r.status);
 const auj=jour(new Date()),hier=jour(new Date(Date.now()-864e5)),lignes=((await r.json())?.contenu||[]).filter(x=>x.etat==='en_ligne');
 const change=lignes.some(({type,data:d={}})=>{const p=type==='produit'?d.remise:type==='reglage'?d:null;return (p&&(p.debut===auj||p.fin===hier))||(type==='article'&&d.date===auj);});
 if(change)await fetch(BUILD_HOOK_URL,{method:'POST',body:'{}'});
};
export const config={schedule:'30 23 * * *'};
