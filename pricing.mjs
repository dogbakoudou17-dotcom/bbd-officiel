// Tarifs : les montants des données sont TTC, tels que transmis par BBD Officiel ;
// le HT en est déduit avec le taux de data/site.json (arrondi au centime).
// Partagé par build.mjs et check.mjs pour que les montants affichés et contrôlés soient identiques.
export const htFromTtc=(ttc,rate)=>Math.round(ttc*10000/(100+rate))/100;
export const euro=v=>{const n=Math.round(v*100)/100;return (Number.isInteger(n)?String(n):n.toFixed(2).replace('.',','))+' €';};
const centimes=v=>Math.round(v*100)/100;
// Offres sélectionnables d'un produit (prix unitaires TTC) : déclarées dans `offers`, ou déduites des tarifs sans/avec logo.
const offresDeBase=p=>p.offers||[
 {id:'sans',label:'Sans logo',unit:p.unitPlain,pack:p.packSize},
 {id:'avec',label:'Avec votre logo',unit:p.unitLogo,pack:p.packSize}
];
// Remise en cours (`remiseActive`, calculée par contenu.mjs) : pourcentage, ou montant TTC par pièce
// (par lot pour les produits vendus au prix du lot). `avant` et `lotAvant` gardent le prix normal.
export const offersOf=p=>offresDeBase(p).map(o=>{
 const r=p.remiseActive;if(!r)return o;
 const lot=lotTtc(o),baisse=v=>Math.max(0,centimes(r.type==='montant'?v-Number(r.valeur):v*(1-Number(r.valeur)/100)));
 if(p.lotPrice||o.lot!=null){const neuf=p.lotPrice||r.type!=='montant'?baisse(lot):Math.max(0,centimes(lot-Number(r.valeur)*o.pack));return {...o,avant:o.unit,lotAvant:lot,lot:neuf,unit:centimes(neuf/o.pack)};}
 return {...o,avant:o.unit,lotAvant:lot,unit:baisse(o.unit)};
});
// Prix TTC d'un lot : le montant transmis quand l'offre en déclare un (`lot`), sinon prix unitaire × nombre de pièces.
export const lotTtc=o=>o.lot??Math.round(o.unit*o.pack*100)/100;
export const unitWords=p=>p.unitLabel||['pièce','pièces'];
