import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load} from './helpers/platform.mjs';

// From the Worker every query to D1 is a trip to the base, and the person waits for the trips made one after another,
// not for their number. Here every query issued while the code waits goes in one «trip»; a trip ends when the code has
// nothing left to do but wait for it. The test counts the trips the main screens and the guest's map take, with the test
// places of every kind of Pavlodar (car washes too), so a loop of one query per place or per box shows up at once.
async function counted(){
 const f=await fixture(),db=f.db;db.raw.exec('PRAGMA foreign_keys=OFF');
 for(const line of readFileSync('scripts/demo-venues/demo-venues.sql','utf8').split('\n').filter(l=>l.startsWith('INSERT')))db.raw.exec(line);
 db.raw.exec("UPDATE properties SET published=1 WHERE id LIKE 'a10e0000-0000-4000-8001-0000210000%'");
 let waiting=[],trips=0;
 const flush=()=>{const now=waiting;waiting=[];trips++;for(const go of now)go();};
 const trip=run=>new Promise((resolve,reject)=>{if(!waiting.length)setImmediate(flush);waiting.push(()=>{try{resolve(run());}catch(error){reject(error);}});});
 const prepare=db.prepare.bind(db),batch=db.batch.bind(db);
 db.prepare=sql=>{const statement=prepare(sql),wrapped={bind(...values){statement.bind(...values);return wrapped;},first:()=>trip(()=>statement.first()),all:()=>trip(()=>statement.all()),run:()=>trip(()=>statement.run()),execute:()=>statement.execute()};return wrapped;};
 db.batch=statements=>trip(()=>batch(statements));
 return {db,measure:async run=>{trips=0;await run();return trips;}};
}

test('the guest map and the main screens of every role wait for a few trips to the base, not dozens',async()=>{
 const {RentalService}=await load('service'),{db,measure}=await counted();
 // Before: the map waited for 57 trips (most of them the load of the car places, one place and one box at a time).
 const map=await measure(()=>new RentalService(db,'').publicSearch({map:'1',limit:'60',city:'Павлодар'}));
 assert.ok(map<=14,'map: '+map+' trips');
 for(const role of ['guest','owner','cleaner']){
  const service=new RentalService(db,role);
  const state=await measure(()=>service.roleState(role,{catalog:true}));assert.ok(state<=16,role+' state: '+state+' trips');
  const account=await measure(()=>service.accountState(role));assert.ok(account<=4,role+' account: '+account+' trips');
 }
});
