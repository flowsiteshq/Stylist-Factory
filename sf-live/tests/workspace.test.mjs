import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { decode, newSQL, readSQL, validate, validateChange, writeSQL } from '../server/workspace.mjs';

const base=()=>({bookings:[],orders:[],profiles:[],rentals:[],chairs:[],jobs:[],cart:[0,0,0],ledger:[],likes:[],wishlist:[]});
const slot = (id,time='10:30 AM',provider='s0') => ({id,provider,time,date:'2027-02-04',mins:120,status:'Confirmed'});
const charge={from:'client',to:'platform',cents:3000,memo:'Maya, first deposit'};
test('Appointments block overlaps, allow adjacent starts, and release cancelled slots',()=>{
 const ws=base();
 ws.bookings.push(slot('a'),slot('b','12:00 PM'));
 assert.match(validate(ws),/already booked/);
 ws.bookings[1].time='12:30 PM';assert.equal(validate(ws),null);
 ws.bookings.push({...slot('c'),status:'Cancelled'});assert.equal(validate(ws),null);
 ws.bookings.push(slot('d','10:30 AM','s1'));assert.equal(validate(ws),null);
 ws.bookings.push(slot('a','2:30 PM'));assert.match(validate(ws),/Invalid appointment/);
});
test('A class blocks a lesson with its instructor, even after payout',()=>{
 const ws=base();
 ws.bookings=[slot('a','11:00 AM','t0')];
 ws.jobs=[{teacher:0,date:'2027-02-04',start:'09:00',end:'12:00',status:'Accepted'}];
 assert.match(validate(ws),/already booked/);
 ws.jobs[0].status='Completed';assert.match(validate(ws),/already booked/);
 ws.jobs[0].teacher=1;assert.equal(validate(ws),null);
 ws.jobs[0].teacher=0;ws.jobs[0].status='Cancelled';assert.equal(validate(ws),null);
});
test('Wallet history is append-only and accepts only positive, funded whole cents',()=>{
 const before=base();before.ledger.push(charge);
 assert.equal(validate(before),null);
 const now=structuredClone(before);now.ledger.push({...charge,to:'stylist0',cents:9000});
 assert.equal(validate(now,before),null);
 now.ledger[0].cents+=1;assert.match(validate(now,before),/cannot be edited/);
 for(const cents of [-10,1.25,0,NaN,50001]){
   const ws=base();ws.ledger=[{...charge,cents}];assert.ok(validate(ws));
 }
});
test('Saving from two tabs cannot duplicate a payment or overwrite another workspace',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('./fixtures/studio.sql',import.meta.url),'utf8'));
 const save=db.prepare(writeSQL), open=db.prepare(newSQL), read=id=>decode(db.prepare(readSQL).get(id));
 const old=JSON.stringify(base()), now=base();now.ledger.push(charge);
 for (const k of ['owner1','owner2']) assert.equal(open.run(k,old,1).changes,1);
 assert.equal(open.run('owner1',old,1).changes,0);
 assert.equal(validateChange({revision:1,state:now},read('owner1')),null);
 assert.equal(save.run(JSON.stringify(now),2,'owner1',1).changes,1);
 assert.equal(save.run(old,2,'owner1',1).changes,0);
 assert.equal(validateChange({revision:1,state:now},read('owner1'))[0],409);
 assert.deepEqual(read('owner1'),{revision:2,state:now});
 assert.deepEqual(read('owner2'),{revision:1,state:base()});db.close();
});
