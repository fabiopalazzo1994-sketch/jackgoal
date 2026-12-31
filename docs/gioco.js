// Regole del gioco: le usano sia l'app sia la centralina delle notifiche.
export const isScore=s=>/^\d+-\d+$/.test(s||'');
export const eu=c=>(c/100).toLocaleString('it-IT',{style:'currency',currency:'EUR',minimumFractionDigits:c%100?2:0,maximumFractionDigits:2});
export const ULTIMA=38,segno=x=>{const [a,b]=x.split('-');return Math.sign(a-b)};
export function calcola(rounds,schedine){
  let pot=0,fermo=false;const out={};
  for(const g of [...rounds].sort((a,b)=>a.n-b.n)){
    const ps=schedine.filter(s=>s.n===g.n),hits={};
    for(const s of ps)hits[s.p]=s.s.filter((x,i)=>isScore(g.r?.[i])&&x===g.r[i]).length;
    const finita=g.m.every((_,i)=>g.r?.[i]),riporto=fermo?0:pot,o=out[g.n]={hits,finita,riporto,vincitori:[],vinto:{},ps};
    o.pot=riporto+g.q*Math.max(g.tot||0,ps.length);
    if(!finita)fermo=true;
    if(fermo){o.stato=finita?'attesa':'aperta';continue}
    pot=o.pot;
    const max=Math.max(0,...Object.values(hits));
    if(!ps.length||(max<g.min&&g.n!==ULTIMA)){o.stato='rinviata';continue}
    o.stato='vinta';let punti=hits;
    if(max<g.min){ // ultima giornata senza vincitore: contano i segni 1X2
      punti=o.segni=Object.fromEntries(ps.map(s=>[s.p,s.s.filter((x,i)=>isScore(g.r[i])&&isScore(x)&&segno(x)===segno(g.r[i])).length]))}
    const top=Math.max(...Object.values(punti));o.vincitori=ps.filter(s=>punti[s.p]===top).map(s=>s.p).sort();
    const k=o.vincitori.length,parte=Math.floor(pot/k);let resto=pot-parte*k;o.parte=parte;
    for(const p of o.vincitori)o.vinto[p]=parte+(resto-->0?1:0);
    pot=0;
  }
  return out;
}
