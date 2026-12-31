// Centralina delle notifiche: ogni minuto guarda le giornate e avvisa chi lo ha chiesto.
// Serve un solo segreto, FIREBASE: il contenuto del file della chiave di servizio del progetto Firebase.
import {calcola,isScore,eu} from '../docs/gioco.js';
import {evento} from '../docs/espn.js';
const SITO='https://fabiopalazzo1994-sketch.github.io/jackgoal/',H=36e5,FINITA=105*6e4;
const ESPN='https://site.api.espn.com/apis/site/v2/sports/soccer/ita.1/scoreboard?dates=';

// ---------- Google: accesso e database ----------
const b64=x=>btoa(typeof x==='string'?x:String.fromCharCode(...new Uint8Array(x))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
let tok=null;
async function accesso(c){
  if(tok&&tok.per===c.client_email&&tok.fino>Date.now())return tok.t;
  const ora=Math.floor(Date.now()/1e3),corpo=b64('{"alg":"RS256","typ":"JWT"}')+'.'+b64(JSON.stringify({iss:c.client_email,scope:'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:ora,exp:ora+3600}));
  const der=Uint8Array.from(atob(c.private_key.replace(/-----[^-]+-----|\s/g,'')),x=>x.charCodeAt(0));
  const k=await crypto.subtle.importKey('pkcs8',der,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const firma=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',k,new TextEncoder().encode(corpo));
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:`grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${corpo}.${b64(firma)}`});
  if(!r.ok)throw Error('accesso '+r.status);
  tok={per:c.client_email,t:(await r.json()).access_token,fino:Date.now()+50*6e4};return tok.t;
}
const da=v=>'stringValue' in v?v.stringValue:'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'booleanValue' in v?v.booleanValue:'arrayValue' in v?(v.arrayValue.values||[]).map(da):'mapValue' in v?dati(v.mapValue.fields):null;
const dati=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,da(v)]));
const verso=x=>typeof x==='string'?{stringValue:x}:typeof x==='boolean'?{booleanValue:x}:typeof x==='number'?(Number.isInteger(x)?{integerValue:String(x)}:{doubleValue:x}):Array.isArray(x)?{arrayValue:{values:x.map(verso)}}:x===null?{nullValue:null}:{mapValue:{fields:campi(x)}};
const campi=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,verso(v)]));
function banca(c,t){
  const R=`projects/${c.project_id}/databases/(default)/documents`,U='https://firestore.googleapis.com/v1/'+R;
  const chiama=async(u,o={})=>{const r=await fetch(u,{...o,headers:{authorization:'Bearer '+t,'content-type':'application/json'}});if(r.status===404)return null;if(!r.ok)throw Error('database '+r.status);return r.json()};
  const doc=d=>({...dati(d.fields),id:d.name.split('/').pop(),_agg:d.updateTime,_nata:Date.parse(d.createTime)||0});
  return {
    leggi:async p=>{const d=await chiama(`${U}/${p}`);return d&&doc(d)},
    lista:async p=>{const o=[];let g='';do{const r=await chiama(`${U}/${p}?pageSize=300${g&&'&pageToken='+g}`);o.push(...(r?.documents||[]).map(doc));g=r?.nextPageToken||''}while(g);return o},
    // Le giornate chiuse da poco o ancora aperte: le altre non vengono nemmeno lette.
    recenti:async(t,da)=>(await chiama(`${U}/tornei/${t}:runQuery`,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'giornate'}],where:{fieldFilter:{field:{fieldPath:'lock'},op:'GREATER_THAN',value:{integerValue:String(da)}}}}})})||[]).filter(x=>x.document).map(x=>doc(x.document)),
    scrivi:(p,d)=>chiama(`${U}/${p}`,{method:'PATCH',body:JSON.stringify({fields:campi(d)})}),
    // Cambia un solo campo, e solo se nel frattempo nessun altro ha toccato il documento.
    campo:(p,k,v,agg)=>chiama(`${U}/${p}?updateMask.fieldPaths=${encodeURIComponent(k)}&currentDocument.updateTime=${encodeURIComponent(agg)}`,{method:'PATCH',body:JSON.stringify({fields:{[k]:verso(v)}})}),
    togli:p=>chiama(`${U}/${p}`,{method:'DELETE'}),
  };
}

// ---------- Giro di un minuto ----------
export async function giro(env,ora=Date.now()){
  const c=JSON.parse(env.FIREBASE),t=await accesso(c),db=banca(c,t);
  const note={};// scelte già lette in questo giro
  const scelte=async p=>note[p]??=await db.leggi(`utenti/${p}/mio/avvisi`)||{};
  async function manda(p,m){
    const a=await scelte(p),via=[];
    await Promise.all(Object.entries(a.disp||{}).map(async([d,g])=>{
      const r=await fetch(`https://fcm.googleapis.com/v1/projects/${c.project_id}/messages:send`,{method:'POST',headers:{authorization:'Bearer '+t,'content-type':'application/json'},
        body:JSON.stringify({message:{token:g,data:m,webpush:{headers:{Urgency:'high',TTL:'10800'}}}})});
      if(r.status===404)via.push(d); // il telefono non ha più l'app: si dimentica
      else if(!r.ok)console.log('invio',r.status);
    }));
    if(via.length&&a._agg){const disp={...a.disp};for(const d of via)delete disp[d];await db.campo(`utenti/${p}/mio/avvisi`,'disp',disp,a._agg).catch(()=>{})}
  }
  for(const x of await db.lista('prove')){await db.togli('prove/'+x.id);await manda(x.id,{t:'Jackgoal',b:'Le notifiche funzionano.',k:'prova',u:SITO})}
  for(const t of await db.lista('tornei'))for(const g of await db.recenti(t.id,ora-8*24*H))
    try{await giornata({db,t,g,ora,scelte,manda})}catch(e){console.log(t.id,g.n,e.message)}
}

export async function giornata({db,t,g,ora,scelte,manda}){
  if(g.storia)return; // giocata prima dell'app: niente avvisi
  // L'ora di creazione distingue una giornata cancellata (la prova) da quella vera riaperta dopo.
  const id=`centralina/${t.id}_${g.n}_${g._nata||0}`,st=await db.leggi(id)||{},prima=JSON.stringify(st),base=`tornei/${t.id}/giornate/${g.n}`,u=`${SITO}?t=${t.id}`;
  const veri=t.pl.filter(p=>!p.off&&p.id.startsWith('u')).map(p=>p.id),nome=p=>t.pl.find(x=>x.id===p)?.nome||'?';
  const chi=async(l,f)=>{const o=[];for(const p of l)if(f(await scelte(p)))o.push(p);return o};
  // Si segna prima di inviare: meglio perdere un avviso che mandarlo due volte.
  const segna=()=>{const {id:_,_agg,_nata,...d}=st;return db.scrivi(id,d)};
  if(ora<g.lock){
    if(!st.aperta){st.aperta=true;await segna();
      for(const p of await chi(veri.filter(p=>p!==t.org),a=>a.nuova))await manda(p,{t:`${g.n}ª giornata aperta`,b:`Gioca la schedina entro ${quando(g.lock)}.`,k:`${t.id}-${g.n}-a`,u})}
    // Un promemoria vale nei 30 minuti dopo il suo orario: se la giornata si apre più tardi, si salta.
    const ore=[48,24,12,6,3,1].filter(h=>ora>=g.lock-h*H&&ora<g.lock-h*H+H/2&&!st.prom?.includes(`${h}:${g.lock}`));
    if(ore.length){st.prom=[...(st.prom||[]),...ore.map(h=>`${h}:${g.lock}`)];await segna();
      const fatte=(await db.lista(base+'/giocate')).map(x=>x.id);
      for(const p of await chi(veri.filter(p=>!fatte.includes(p)),a=>a.promemoria&&ore.some(h=>a.ore?.includes(h)))){const h=ore.at(-1);
        await manda(p,{t:h===1?'Manca 1 ora':`Mancano ${h} ore`,b:`Non hai ancora giocato la ${g.n}ª giornata. Si chiude ${quando(g.lock)}.`,k:`${t.id}-${g.n}-p`,u})}}
    return;
  }
  if(st.finale)return;
  // Risultati: quelli salvati contano per primi; i mancanti si chiedono a ESPN quando la partita dovrebbe essere finita.
  const r=g.m.map((_,i)=>g.r?.[i]||''),manca=g.m.map((_,i)=>i).filter(i=>!r[i]&&(g.k?.[i]||g.lock)+FINITA<ora);
  if(manca.length&&Math.floor(ora/6e4)%2===0){
    const giorni=[...new Set(manca.map(i=>new Date(g.k?.[i]||g.lock).toISOString().slice(0,10).replaceAll('-','')))].slice(0,4),ps=[];
    for(const d of giorni){const x=await fetch(ESPN+d);if(x.ok)ps.push(...((await x.json()).events||[]).map(evento))}
    let nuovi=false;for(const i of manca){const e=ps.find(e=>e.m===g.m[i]&&e.s==='fine');if(e){r[i]=e.r;nuovi=true}}
    if(nuovi)await db.campo(base,'r',r,g._agg);
  }
  const noti=st.noti||[],freschi=g.m.map((_,i)=>i).filter(i=>r[i]&&!noti.includes(i));
  if(!freschi.length)return;
  st.noti=[...noti,...freschi];const fine=r.every(Boolean);if(fine)st.finale=true;await segna();
  const sch=await db.lista(base+'/schedine');
  for(const s of sch.filter(s=>veri.includes(s.id))){const ok=freschi.filter(i=>isScore(r[i])&&s.s[i]===r[i]);
    if(ok.length&&(await scelte(s.id)).esatto)await manda(s.id,{t:ok.length===1?'Risultato esatto!':`${ok.length} risultati esatti!`,b:ok.map(i=>g.m[i].replace('-',' ')+' '+r[i]).join(', '),k:`${t.id}-${g.n}-e${st.noti.length}`,u})}
  if(!fine)return;
  const l=await chi(veri,a=>a.finale);if(!l.length)return;
  // Per il montepremi servono anche le giornate prima, che possono averlo passato avanti.
  const gs=(await db.lista(`tornei/${t.id}/giornate`)).filter(x=>x.n<=g.n).map(x=>({...x,r:x.n===g.n?r:x.r,tot:t.tot?.[x.n]??Math.max(t.np||5,t.pl.filter(p=>!p.off).length)}));
  const tutte=[];for(const x of gs)tutte.push(...(x.n===g.n?sch:await db.lista(`tornei/${t.id}/giornate/${x.n}/schedine`)).map(s=>({n:x.n,p:s.id,s:s.s})));
  const o=calcola(gs,tutte)[g.n],w=o.vincitori;
  for(const p of l){
    const m=w.includes(p)?{t:`Hai vinto la ${g.n}ª giornata!`,b:w.length>1?`Montepremi diviso in ${w.length}: ${eu(o.vinto[p])} a te.`:`Il montepremi di ${eu(o.pot)} è tuo.`}
      :w.length?{t:`${g.n}ª giornata: ${w.length>1?'vincono':'vince'} ${w.map(nome).join(' e ')}`,b:`Montepremi: ${eu(o.pot)}.`}
      :{t:`${g.n}ª giornata: nessun vincitore`,b:o.stato==='attesa'?'Il montepremi si decide quando finiscono le giornate prima.':`Il montepremi di ${eu(o.pot)} verrà trasferito sulla prossima giornata.`};
    await manda(p,{...m,k:`${t.id}-${g.n}-f`,u})}
}
const quando=d=>new Date(d).toLocaleString('it-IT',{timeZone:'Europe/Rome',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});

export default {
  async scheduled(e,env){await giro(env)},
  // Aprendo l'indirizzo della centralina si vede solo se è collegata.
  async fetch(q,env){
    let m;
    if(!env.FIREBASE)m='Manca il segreto FIREBASE.';
    else try{const c=JSON.parse(env.FIREBASE);await banca(c,await accesso(c)).leggi('prove/controllo');
      const e=await fetch(ESPN+new Date().toISOString().slice(0,10).replaceAll('-',''));m=`Collegata a Firebase. Risultati: ${e.ok?'raggiungibili':'errore '+e.status}.`}
    catch(e){m=e instanceof SyntaxError?'Il segreto FIREBASE non è stato incollato per intero.':'Non riesco a collegarmi a Firebase: '+e.message}
    return new Response('Centralina Jackgoal. '+m,{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
  },
};
