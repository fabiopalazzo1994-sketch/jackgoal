import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment as init,assertSucceeds as si,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,collection,writeBatch,arrayUnion} from 'firebase/firestore';
const T='tornei/abcd2345',M=Array(10).fill('A-B'),P=Array(10).fill('1-0');
let env;
const da=(p,v=0)=>env.authenticatedContext(p+v,{email:`${p}.${v}@jackgoal.example.com`}).firestore();
const reg=(p,nome)=>setDoc(doc(da(p),'utenti/'+p),{nome,ver:0});
const entra=(p,nome)=>updateDoc(doc(da(p),T),{pl:arrayUnion({id:p,nome}),['acc.'+p]:true});
const gioca=(db,n,p,io)=>{const b=writeBatch(db),g=`${T}/giornate/${n}`;b.set(doc(db,`${g}/schedine/${p}`),{s:P,da:io});b.set(doc(db,`${g}/giocate/${p}`),{da:io,il:1});return b.commit()};
const G=(n,lock)=>({n,lock,q:500,min:1,m:M,r:[]});
before(async()=>{
  env=await init({projectId:'demo-dieci',firestore:{rules:readFileSync('firestore.rules','utf8')}});await env.clearFirestore();
  for(const [p,n] of [['uorg','Org'],['uugo','Ugo'],['upia','Pia'],['uleo','Leo'],['ueva','Eva'],['utom','Tom']])await si(reg(p,n));
  const d=da('uorg'),b=writeBatch(d);b.set(doc(d,T),{nome:'Prova',q:500,min:1,org:'uorg',pl:[{id:'uorg',nome:'Org'}],acc:{uorg:true}});b.set(doc(d,'utenti/uorg/tornei/abcd2345'),{nome:'Prova',il:1});await si(b.commit());
  await si(entra('uugo','Ugo'));await si(entra('upia','Pia'));
  await si(setDoc(doc(d,T+'/giornate/18'),G(18,Date.now()+36e5)));
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();await setDoc(doc(d,T+'/giornate/17'),G(17,Date.now()-36e5));await setDoc(doc(d,T+'/giornate/17/schedine/uugo'),{s:P,da:'uugo'})});
});
after(()=>env.cleanup());
test('schedina aperta: ognuno legge solo la sua',async()=>{
  const u=da('uugo'),p=da('upia');
  await si(gioca(u,18,'uugo','uugo'));await si(getDoc(doc(u,T+'/giornate/18/schedine/uugo')));
  await no(getDoc(doc(p,T+'/giornate/18/schedine/uugo')));await no(getDoc(doc(da('uorg'),T+'/giornate/18/schedine/uugo')));
  await no(getDocs(collection(p,T+'/giornate/18/schedine')));await si(getDocs(collection(p,T+'/giornate/18/giocate')));
  await no(gioca(p,18,'uugo','upia'));await si(gioca(da('uorg'),18,'upia','uorg'));
});
test('schedina chiusa: tutti leggono, nessuno scrive',async()=>{await si(getDocs(collection(da('upia'),T+'/giornate/17/schedine')));await no(gioca(da('uugo'),17,'uugo','uugo'));await no(gioca(da('uorg'),17,'uugo','uorg'))});
test('solo l’organizzatore gestisce',async()=>{
  await no(updateDoc(doc(da('uugo'),T),{q:1}));await si(updateDoc(doc(da('uorg'),T+'/giornate/17'),{r:P}));
  await no(updateDoc(doc(da('uorg'),T+'/giornate/17'),{lock:Date.now()+1e6}));await no(updateDoc(doc(da('uorg'),T+'/giornate/18'),{r:P}));
  await si(updateDoc(doc(da('uorg'),T+'/giornate/18'),{lock:Date.now()+72e5}));
});
test('pagato: solo chi riceve',async()=>{
  const d={n:17,da:'uugo',a:'upia',c:500,il:1},id=T+'/pagati/17_uugo_upia';
  await no(setDoc(doc(da('uugo'),id),d));await si(setDoc(doc(da('upia'),id),d));await no(deleteDoc(doc(da('uugo'),id)));await si(deleteDoc(doc(da('upia'),id)));
});
test('ci si registra solo col proprio nickname',async()=>{
  await no(setDoc(doc(da('utom'),'utenti/unuovo'),{nome:'Furbo',ver:0}));
  await no(updateDoc(doc(da('utom'),'utenti/uugo'),{nome:'Rubato'}));
  await no(getDocs(collection(da('utom'),'utenti')));
  await no(getDocs(collection(da('utom'),'utenti/uorg/tornei')));
  await si(getDocs(collection(da('uorg'),'utenti/uorg/tornei')));
});
test('estranei fuori dal torneo',async()=>{for(const d of [da('utom'),da('uugo',5),da('umai'),env.unauthenticatedContext().firestore()])await no(getDocs(collection(d,T+'/giornate')))});
test('chi ha il link entra da solo, ma non tocca gli altri',async()=>{
  const l=da('uleo'),r=doc(l,T),io={id:'uleo',nome:'Leo'},ok={pl:arrayUnion(io),'acc.uleo':true};
  await no(updateDoc(r,{pl:arrayUnion({id:'ualtro',nome:'Finto'}),'acc.uleo':true}));
  await no(updateDoc(r,{...ok,'acc.uugo':false}));await no(updateDoc(r,{...ok,q:1}));await no(updateDoc(r,{...ok,org:'uleo'}));await no(updateDoc(r,{pl:[io],'acc.uleo':true}));
  await si(updateDoc(r,ok));await si(getDocs(collection(l,T+'/giornate')));await no(updateDoc(r,{q:1}));
  await si(entra('ueva','Eva'));
});
test('ritirato: non vede e non rientra',async()=>{
  const o=doc(da('uorg'),T);await si(updateDoc(o,{fuori:{uleo:true}}));
  await no(getDocs(collection(da('uleo'),T+'/giornate')));await no(updateDoc(doc(da('uleo'),T),{fuori:{}}));
  await no(updateDoc(o,{'acc.utom':true}));
});
test('password: la azzera solo l’organizzatore e solo ai suoi',async()=>{
  const z=(io,p,via='abcd2345')=>updateDoc(doc(da(io),'utenti/'+p),{ver:1,via});
  await no(z('uugo','upia'));await no(z('uorg','utom'));await no(z('uorg','uorg'));await si(z('uorg','upia'));
  await no(getDocs(collection(da('upia',0),T+'/giornate')));await si(getDocs(collection(da('upia',1),T+'/giornate')));
});
const togli=(io,n,p)=>{const d=da(io),b=writeBatch(d),g=`${T}/giornate/${n}`;b.delete(doc(d,`${g}/schedine/${p}`));b.delete(doc(d,`${g}/giocate/${p}`));return b.commit()};
test('elimina solo la propria schedina e solo prima della chiusura',async()=>{
  await si(gioca(da('uugo'),18,'uugo','uugo'));await no(togli('ueva',18,'uugo'));await si(togli('uugo',18,'uugo'));await no(togli('uugo',17,'uugo'));
});
test('partite: le corregge solo l’organizzatore e solo prima della chiusura',async()=>{
  const m=Array(10).fill('C-D');
  await no(updateDoc(doc(da('uugo'),T+'/giornate/18'),{m}));await no(updateDoc(doc(da('uorg'),T+'/giornate/17'),{m}));
  await no(updateDoc(doc(da('uorg'),T+'/giornate/18'),{m:['C-D']}));await no(updateDoc(doc(da('uorg'),T+'/giornate/18'),{m,q:1}));
  await si(updateDoc(doc(da('uorg'),T+'/giornate/18'),{m,k:Array(10).fill(1)}));
});

test('prova: finti giocatori, chiusura anticipata, risultati e pulizia',async()=>{
  const d=da('uorg'),g=T+'/giornate/30',pl=(await getDoc(doc(d,T))).data().pl;
  await si(updateDoc(doc(d,T),{pl:[...pl,{id:'f-1',nome:'Cugino 1'}]}));
  await si(setDoc(doc(d,g),G(30,Date.now()+36e5)));await si(gioca(d,30,'f-1','uorg'));await si(gioca(d,30,'uorg','uorg'));
  const x={...G(30,Date.now()-6e5)};await si(setDoc(doc(d,g),x));await si(getDocs(collection(d,g+'/schedine')));await si(setDoc(doc(d,g),{...x,r:P}));
  await si(updateDoc(doc(d,T),{'tot.30':5}));await no(updateDoc(doc(da('uugo'),T),{'tot.30':1}));
  const b=writeBatch(d);b.delete(doc(d,g+'/schedine/f-1'));b.delete(doc(d,g+'/giocate/f-1'));await si(b.commit());
  await si(deleteDoc(doc(d,g)));await si(updateDoc(doc(d,T),{pl}));
});

test('profilo: foto e notifiche',async()=>{
  const u=da('uugo'),p=da('uorg'),f='data:image/jpeg;base64,AAAA';
  await si(setDoc(doc(u,'utenti/uugo/mio/foto'),{f}));await si(setDoc(doc(u,'utenti/uugo/mio/avvisi'),{nuova:true}));await si(getDocs(collection(u,'utenti/uugo/mio')));
  await no(getDoc(doc(p,'utenti/uugo/mio/avvisi')));await no(getDocs(collection(p,'utenti/uugo/mio')));await no(setDoc(doc(p,'utenti/uugo/mio/foto'),{f}));
  await si(setDoc(doc(u,T+'/foto/uugo'),{f}));await si(getDocs(collection(p,T+'/foto')));await no(setDoc(doc(p,T+'/foto/uugo'),{f}));await no(setDoc(doc(p,T+'/foto/uorg'),{f:'https://x'}));
  await no(getDocs(collection(da('uleo'),T+'/foto')));await si(deleteDoc(doc(u,T+'/foto/uugo')));
  await si(setDoc(doc(u,'prove/uugo'),{il:1}));await no(setDoc(doc(p,'prove/uugo'),{il:1}));await no(getDoc(doc(u,'prove/uugo')));await no(getDoc(doc(u,'centralina/x')));
});

test('giornate giocate prima dell’app',async()=>{
  const d=da('uorg'),g=T+'/giornate/14',x={...G(14,Date.now()+6e5),storia:true},y={...x,lock:Date.now()-9e8};
  await si(setDoc(doc(d,g),x));await si(gioca(d,14,'uugo','uorg'));await si(setDoc(doc(d,g),y));await si(setDoc(doc(d,g),{...y,r:P}));await si(getDocs(collection(d,g+'/schedine')));
});
