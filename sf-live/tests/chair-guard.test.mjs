import test from 'node:test';
import assert from 'node:assert/strict';
import {validate,validateChange} from '../server/workspace.mjs';
const studio=(...rentals)=>({bookings:[],orders:[],profiles:[],rentals,chairs:[],jobs:[],cart:[0,0,0],ledger:[],likes:[],wishlist:[]});
const rental={id:'first',chairId:'north',date:'2026-12-28',last:'2027-01-03',start:9,end:13};
const other=(fields={})=>({...rental,id:'next',...fields});

test('Chair conflicts include the last day and all days inside a multi-day rental, independent of input ordering',()=>{
 for(const date of ['2026-12-28','2026-12-31','2027-01-03']){
  const same=other({date,last:date,start:12,end:17});
  for(const rentals of [[rental,same],[same,rental]])assert.match(validate(studio(...rentals)),/chair is already booked/);
 }
});
test('Adjacent bookings, later dates and other chairs are allowed without mutating the snapshot',()=>{
 const s=studio(other({date:'2027-01-04',last:'2027-01-04'}),rental,other({id:'early',start:8,end:9}),other({id:'late',start:13,end:18}),other({id:'other',chairId:'luxe'}));
 const copy=structuredClone(s);
 assert.equal(validate(s),null);
 assert.deepEqual(s,copy);
});
test('Malformed ranges, invalid calendar days, missing chairs and duplicate reservation ids fail closed',()=>{
 for(const fields of [{date:'2026-02-29'},{last:'2026-12-27'},{start:13},{start:-1},{start:9.1},{end:25},{chairId:''},{id:'first',chairId:'other'}]){
  assert.match(validate(studio(rental,other(fields))),/Invalid/);
 }
 assert.match(validate(studio(null)),/Invalid/);
});
test('The write guard returns a validation error for overlaps and a revision conflict for stale writes',()=>{
 const current={revision:3,state:studio(rental)};
 const state=studio(other(),rental);
 assert.equal(validateChange({revision:3,state},current)[0],422);
 assert.equal(validateChange({revision:2,state},current)[0],409);
});
