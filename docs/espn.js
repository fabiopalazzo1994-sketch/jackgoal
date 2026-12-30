// Partite di Serie A da ESPN. Lo usano sia l'app sia l'automazione su GitHub.
const URL_ESPN='https://site.api.espn.com/apis/site/v2/sports/soccer/ita.1/scoreboard';
const NOMI=['Atalanta','Bologna','Cagliari','Como','Fiorentina','Frosinone','Genoa','Juventus','Lazio','Lecce','Milan','Monza','Napoli','Parma','Roma','Sassuolo','Torino','Udinese','Venezia'];
export function squadra(nome){
  const p=String(nome).toLowerCase().split(/[^a-z]+/);
  if(p.includes('inter')||p.includes('internazionale'))return 'Inter';
  return NOMI.find(n=>p.includes(n.toLowerCase()))||null;
}
export function evento(ev){
  const c=ev.competitions[0],t=c.status?.type??{},lato=k=>c.competitors.find(x=>x.homeAway===k),h=lato('home'),a=lato('away'),nome=String(t.name??'');
  const s=/POSTPONED|CANCELL?ED/.test(nome)?'rinviata':/SUSPENDED|ABANDONED/.test(nome)?'sospesa':t.state==='post'&&t.completed?'fine':t.state==='in'?'live':'pre';
  return {m:`${squadra(h.team.displayName)}-${squadra(a.team.displayName)}`,t:Date.parse(c.date),u:c.timeValid!==false,s,r:s==='live'||s==='fine'?`${Number(h.score)}-${Number(a.score)}`:''};
}
// da, a: "2027-01-02". ESPN risponde un giorno alla volta; l'elenco dei giorni di gara è nel suo calendario.
export async function daEspn(da,a){
  const leggi=async d=>{const r=await fetch(URL_ESPN+(d?'?dates='+d.replaceAll('-',''):''));if(!r.ok)throw Error('ESPN '+r.status);return r.json()};
  const giorni=(await leggi('')).leagues[0].calendar.map(x=>x.slice(0,10)).filter(d=>d>=da&&d<=a).slice(0,10);
  return (await Promise.all(giorni.map(leggi))).flatMap(x=>x.events??[]).map(evento);
}
// Se il telefono non riesce a leggere ESPN, si usa la copia salvata ogni mezz'ora dall'automazione.
export async function partite(da,a){
  try{return await daEspn(da,a)}
  catch(e){
    const [utente,repo]=[location.hostname.split('.')[0],location.pathname.split('/')[1]];
    const r=await fetch(location.hostname.endsWith('.github.io')?`https://raw.githubusercontent.com/${utente}/${repo}/main/docs/partite.json`:'partite.json',{cache:'no-store'});
    if(!r.ok)throw e;
    const g=t=>new Date(t).toISOString().slice(0,10);return (await r.json()).filter(p=>g(p.t)>=da&&g(p.t)<=a);
  }
}
