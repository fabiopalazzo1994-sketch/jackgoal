import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment as init,assertSucceeds as si,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,collection,writeBatch,arrayUnion} from 'firebase/firestore';
const T='tornei/abcd2345',t={nome:'Prova',q:500,min:1,org:'org',pl:[{id:'org',nome:'Organizzatore'}],acc:{org:0,ugo:0,pia:1}},M=Array(10).fill('A-B'),P=Array(10).fill('1-0');
let env;
const da=(p,v=0,tid='abcd2345')=>env.authenticatedContext(p+v,{email:`${p}.${v}@${tid}.jackgoal.example.com`}).firestore();
const gioca=(db,n,p,io)=>{const b=writeBatch(db),g=`${T}/giornate/${n}`;b.set(doc(db,`${g}/schedine/${p}`),{s:P,da:io});b.set(doc(db,`${g}/giocate/${p}`),{da:io,il:1});return b.commit()};
const G=(n,lock)=>({n,lock,q:500,min:1,m:M,r:[]});
before(async()=>{
  env=await init({projectId:'demo-dieci',firestore:{rules:readFileSync('firestore.rules','utf8')}});await env.clearFirestore();
  await si(setDoc(doc(da('org'),T),t));await si(setDoc(doc(da('org'),T+'/giornate/18'),G(18,Date.now()+36e5)));
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();await setDoc(doc(d,T+'/giornate/17'),G(17,Date.now()-36e5));await setDoc(doc(d,T+'/giornate/17/schedine/ugo'),{s:P,da:'ugo'})});
});
after(()=>env.cleanup());
test('schedina aperta: ognuno legge solo la sua',async()=>{
  const u=da('ugo'),p=da('pia',1);
  await si(gioca(u,18,'ugo','ugo'));await si(getDoc(doc(u,T+'/giornate/18/schedine/ugo')));
  await no(getDoc(doc(p,T+'/giornate/18/schedine/ugo')));await no(getDoc(doc(da('org'),T+'/giornate/18/schedine/ugo')));
  await no(getDocs(collection(p,T+'/giornate/18/schedine')));await si(getDocs(collection(p,T+'/giornate/18/giocate')));
  await no(gioca(p,18,'ugo','pia'));await si(gioca(da('org'),18,'pia','org'));
});
test('schedina chiusa: tutti leggono, nessuno scrive',async()=>{await si(getDocs(collection(da('pia',1),T+'/giornate/17/schedine')));await no(gioca(da('ugo'),17,'ugo','ugo'));await no(gioca(da('org'),17,'ugo','org'))});
test('password azzerata, estranei e altri tornei restano fuori',async()=>{for(const d of [da('pia',0),da('ugo',0,'zzzz2345'),env.unauthenticatedContext().firestore()])await no(getDocs(collection(d,T+'/giornate')))});
test('solo l’organizzatore gestisce',async()=>{
  await no(updateDoc(doc(da('ugo'),T),{q:1}));await si(updateDoc(doc(da('org'),T+'/giornate/17'),{r:P}));
  await no(updateDoc(doc(da('org'),T+'/giornate/17'),{lock:Date.now()+1e6}));await no(updateDoc(doc(da('org'),T+'/giornate/18'),{r:P}));
  await si(updateDoc(doc(da('org'),T+'/giornate/18'),{lock:Date.now()+72e5}));
});
test('pagato: solo chi riceve',async()=>{
  const d={n:17,da:'ugo',a:'pia',c:500,il:1},id=T+'/pagati/17_ugo_pia';
  await no(setDoc(doc(da('ugo'),id),d));await si(setDoc(doc(da('pia',1),id),d));await no(deleteDoc(doc(da('ugo'),id)));await si(deleteDoc(doc(da('pia',1),id)));
});
test('un cugino si iscrive da solo, ma non tocca gli altri',async()=>{
  const l=da('leo'),r=doc(l,T),io={id:'leo',nome:'Leo'};
  await no(updateDoc(r,{pl:arrayUnion({id:'ugo2',nome:'Finto'}),'acc.leo':0}));
  await no(updateDoc(r,{pl:arrayUnion(io),'acc.leo':0,'acc.ugo':5}));
  await no(updateDoc(r,{pl:arrayUnion(io),'acc.leo':0,q:1}));
  await no(updateDoc(r,{pl:arrayUnion(io),'acc.leo':0,org:'leo'}));
  await si(updateDoc(r,{pl:arrayUnion(io),'acc.leo':0}));
  await si(getDocs(collection(l,T+'/giornate')));
  await no(updateDoc(r,{q:1}));
});
test('il secondo cugino si aggiunge senza cancellare il primo',async()=>{
  const l=da('eva'),r=doc(l,T),io={id:'eva',nome:'Eva'};
  await no(updateDoc(r,{pl:[io],'acc.eva':0}));
  await si(updateDoc(r,{pl:arrayUnion(io),'acc.eva':0}));
});
