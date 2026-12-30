import {readFileSync,writeFileSync} from 'node:fs';
import {daEspn} from './docs/espn.js';
const g=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10),F='docs/partite.json';
// Due letture, perché ogni lettura copre al massimo 10 giorni di gara.
const nuovo=JSON.stringify([...await daEspn(g(-7),g(0)),...await daEspn(g(1),g(30))]);
if(nuovo!==readFileSync(F,'utf8').trim()){writeFileSync(F,nuovo+'\n');console.log('Partite aggiornate')}
