// Bouton « Publier » du back-office : vérifie le droit de la personne connectée, puis relance la génération du site.
// Variables Netlify : SUPABASE_URL, SUPABASE_ANON_KEY et BUILD_HOOK_URL (adresse secrète, jamais dans le dépôt).
const repondre=(status,message)=>Response.json({message},{status});
export default async req=>{
 if(req.method!=='POST')return repondre(405,'Méthode refusée.');
 const {SUPABASE_URL,SUPABASE_ANON_KEY,BUILD_HOOK_URL}=process.env,autorisation=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/.test(autorisation))return repondre(401,'Connectez-vous au back-office.');
 if(!SUPABASE_URL||!SUPABASE_ANON_KEY)return repondre(500,'Base de données non configurée dans Netlify.');
 const r=await fetch(SUPABASE_URL.trim().replace(/\/$/,'')+'/rest/v1/rpc/a_droit',{method:'POST',headers:{apikey:SUPABASE_ANON_KEY.trim(),Authorization:autorisation,'Content-Type':'application/json'},body:JSON.stringify({d:'publier'})});
 if(!r.ok||(await r.json())!==true)return repondre(403,'Vous n’avez pas le droit de publier.');
 if(!/^https:\/\/api\.netlify\.com\/build_hooks\/\w+/.test(BUILD_HOOK_URL||''))return repondre(500,'Vos modifications sont prêtes, mais le réglage BUILD_HOOK_URL manque dans Netlify (guide BACK_OFFICE.md).');
 const h=await fetch(BUILD_HOOK_URL,{method:'POST',body:'{}'});
 return h.ok?repondre(202,'Publication lancée.'):repondre(502,'Netlify n’a pas accepté la mise à jour. Réessayez dans un instant.');
};
export const config={path:'/api/publier'};
