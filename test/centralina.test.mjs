// Prova della centralina con Google, ESPN e telefoni finti.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {giro} from '../server/centralina.js';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const env={FIREBASE:JSON.stringify({client_email:'a@b',private_key:privateKey,project_id:'p'})};
const enc=x=>typeof x==='string'?{stringValue:x}:typeof x==='boolean'?{booleanValue:x}:typeof x==='number'?{integerValue:String(x)}:Array.isArray(x)?{arrayValue:x.length?{values:x.map(enc)}:{}}:{mapValue:{fields:f(x)}},f=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
const dec=v=>v.stringValue??(v.integerValue!==undefined?+v.integerValue:v.booleanValue??(v.arrayValue?(v.arrayValue.values||[]).map(dec):g(v.mapValue.fields))),g=o=>Object.fromEntries(Object.entries(o||{}).map(([k,v])=>[k,dec(v)]));
const D={},inviate=[];let eventi=[],chiamate=0;
const J=(x,s=200)=>new Response(JSON.stringify(x),{status:s}),doc=k=>({name:'projects/p/databases/(default)/documents/'+k,fields:f(D[k]),createTime:D[k]._c||'2026-12-31T00:00:00Z',updateTime:'2027-01-01T00:00:00Z'});
globalThis.fetch=async(u,o={})=>{chiamate++;const url=new URL(u);
  if(url.host==='oauth2.googleapis.com')return J({access_token:'x'});
  if(url.host==='fcm.googleapis.com'){const m=JSON.parse(o.body).message;for(const v of Object.values(m.data))assert.equal(typeof v,'string');if(m.token==='morto')return J({},404);inviate.push([m.token,m.data.t,m.data.b]);return J({})}
  if(url.host==='site.api.espn.com')return J({events:eventi});
  const p=decodeURIComponent(url.pathname.split('/documents/')[1]);
  if(p.endsWith(':runQuery')){const b=p.slice(0,-9)+'/giornate/',da=+JSON.parse(o.body).structuredQuery.where.fieldFilter.value.integerValue;return J(Object.keys(D).filter(k=>k.startsWith(b)&&!k.slice(b.length).includes('/')&&D[k].lock>da).map(k=>({document:doc(k)})))}
  if(o.method==='PATCH'){const n=g(JSON.parse(o.body).fields),m=url.searchParams.get('updateMask.fieldPaths');D[p]=m?{...D[p],...n}:n;return J({})}
  if(o.method==='DELETE'){delete D[p];return J({})}
  if(p.split('/').length%2)return J({documents:Object.keys(D).filter(k=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(doc)});
  return D[p]?J(doc(p)):J({},404)};
const H=36e5,L=Date.parse('2027-01-02T11:30Z'),M='Cagliari-Genoa,Fiorentina-Lazio,Torino-Venezia,Roma-Frosinone,Monza-Milan,Inter-Sassuolo,Como-Lecce,Udinese-Atalanta,Parma-Napoli,Bologna-Juventus'.split(','),T='tornei/t1',G=T+'/giornate/17';
const S=(x,n)=>Array.from({length:10},(_,i)=>i<n?x:'9-9');
const prendi=()=>inviate.splice(0).map(x=>x.join(' | ').replaceAll('\u00a0',' '));
test('un giro completo',async()=>{
  D[T]={nome:'Cugini',np:5,q:500,org:'uorg',pl:[{id:'uorg',nome:'Fabio'},{id:'uugo',nome:'Ugo'},{id:'upia',nome:'Pia'},{id:'f-1',nome:'Cugino 1'}]};
  D[G]={n:17,lock:L,q:500,min:1,m:M,k:M.map((_,i)=>L+i*3*H),r:[]};
  D['utenti/uorg/mio/avvisi']={nuova:true,promemoria:true,ore:[1,24],esatto:true,finale:true,disp:{a:'org'}};
  D['utenti/uugo/mio/avvisi']={nuova:true,promemoria:true,ore:[24],esatto:true,finale:true,disp:{a:'ugo',b:'morto'}};
  D['utenti/upia/mio/avvisi']={nuova:false,promemoria:false,ore:[24],esatto:false,finale:true,disp:{a:'pia'}};
  await giro(env,L-50*H);assert.deepEqual(prendi(),['ugo | 17ª giornata aperta | Gioca la schedina entro sabato 2 gennaio alle ore 12:30.']);
  assert.deepEqual(D['utenti/uugo/mio/avvisi'].disp,{a:'ugo'});
  await giro(env,L-50*H+6e4);assert.deepEqual(prendi(),[]);
  D[G+'/giocate/uorg']={da:'uorg'};
  await giro(env,L-24*H+5e3);assert.deepEqual(prendi(),['ugo | Mancano 24 ore | Non hai ancora giocato la 17ª giornata. Si chiude sabato 2 gennaio alle ore 12:30.']);
  await giro(env,L-24*H+65e3);assert.deepEqual(prendi(),[]);
  await giro(env,L-H+5e3);assert.deepEqual(prendi(),[]); // Fabio ha già giocato, Ugo non ha scelto 1 ora
  D[G+'/schedine/uorg']={s:S('1-0',3),da:'uorg'};D[G+'/schedine/uugo']={s:S('1-0',1),da:'uugo'};
  const ev=(m,s)=>({competitions:[{date:'2027-01-02T11:30Z',status:{type:s},competitors:[{homeAway:'home',score:'1',team:{displayName:m.split('-')[0]}},{homeAway:'away',score:'0',team:{displayName:m.split('-')[1]}}]}]}),fine={name:'STATUS_FULL_TIME',state:'post',completed:true};
  eventi=[ev(M[0],{name:'STATUS_SECOND_HALF',state:'in',completed:false})];
  await giro(env,L+2*H);assert.deepEqual(prendi(),[]);
  eventi=[ev(M[0],fine)];await giro(env,L+2*H+12e4);
  assert.deepEqual(prendi().sort(),['org | Risultato esatto! | Cagliari Genoa 1-0','ugo | Risultato esatto! | Cagliari Genoa 1-0']);assert.equal(D[G].r[0],'1-0');
  await giro(env,L+2*H+24e4);assert.deepEqual(prendi(),[]);
  eventi=M.map(m=>ev(m,fine));await giro(env,L+40*H);
  assert.deepEqual(prendi().sort(),['org | 2 risultati esatti! | Fiorentina Lazio 1-0, Torino Venezia 1-0','org | Hai vinto la 17ª giornata! | Il montepremi di 25 € è tuo.','pia | 17ª giornata: vince Fabio | Montepremi: 25 €.','ugo | 17ª giornata: vince Fabio | Montepremi: 25 €.']);
  await giro(env,L+40*H+12e4);assert.deepEqual(prendi(),[]);
  D['prove/uugo']={il:1};chiamate=0;await giro(env,L+41*H);assert.deepEqual(prendi(),['ugo | Jackgoal | Le notifiche funzionano.']);assert.ok(!D['prove/uugo']);assert.ok(chiamate<12);
});
test('nessun vincitore',async()=>{
  D[T+'/giornate/18']={n:18,lock:L+60*H,q:500,min:1,m:M,k:[],r:S('2-2',10)};
  await giro(env,L+61*H);assert.equal(prendi().filter(x=>x.includes('nessun vincitore | Il montepremi di 25 € verrà trasferito')).length,3);
});

test('giornata cancellata e riaperta: si avvisa di nuovo',async()=>{
  delete D[T+'/giornate/18'];D[T+'/giornate/18']={n:18,lock:L+90*H,q:500,min:1,m:M,k:[],r:[],_c:'2027-01-04T00:00:00Z'};
  await giro(env,L+62*H);assert.equal(prendi().filter(x=>x.includes('18ª giornata aperta')).length,1);
});
