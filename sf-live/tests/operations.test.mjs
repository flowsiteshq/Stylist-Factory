import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import express from 'express';
import { initOperations } from '../server/operations.mjs';

// Isolate business rules from the admin suite's Google authentication checks.
async function fixture(t){
  const app=express(),db=new DatabaseSync(':memory:'),auditLog=[];
  let failAudit=false;
  app.use(express.json());
  initOperations(app,db,{
    authorize(req){ if(req.get('Test-Role')!=='manager')throw Object.assign(Error('denied'),{httpStatus:403}); },
    audit(req,action,id,details){
      if(failAudit)throw Error('Audit unavailable');
      auditLog.push({action,id,details});
    }
  });
  app.use((err,req,res,next)=>res.status(err.httpStatus||500).json({error:err.message}));
  const srv=app.listen(0,'127.0.0.1');
  await once(srv,'listening');
  t.after(()=>{srv.close();db.close()});
  async function call(path,body=undefined,status=200,role='manager'){
    const r=await fetch('http://127.0.0.1:'+srv.address().port+'/api/admin/operations/'+path,{
      method:body===undefined?'GET':'POST',
      headers:{'Content-Type':'application/json','Test-Role':role},body:JSON.stringify(body)
    });
    const result=await r.json();
    if(Array.isArray(status)){
      assert.ok(status.includes(r.status),path+' unexpected status '+r.status);
      return r.status;
    }
    assert.equal(r.status,status,path+' '+(result.error||'Unexpected status '+r.status));
    return result;
  }
  return {call,auditLog,setFailure:()=>{failAudit=true;}};
}

const date='2026-12-28',amount='45.10';
const slot={date,amount,start:'09:30',end:'12:00'};
const seeds={
  appointments:{...slot,client:'Sample',service:'Hair',resource:'Professional A'},
  rentals:{...slot,renter:'Sample',salon:'Salon A',resource:'North chair'},
  products:{name:'Sample',seller:'Sample',sku:'SKU12',stock:'4',amount},
  orders:{date,amount,reference:'ORDER21',customer:'Sample',items:'Sample'},
  memberships:{date,amount,expires:'2027-12-28',member:'Sample',plan:'Yearly'},
  moderation:{date,subject:'Sample',reference:'POST4',category:'Spam'},
  finance:{date,amount,reference:'TRANS12',type:'Income'}
};
test('staff records are independent, searchable, audited and versioned in every module',async t=>{
  const {call,auditLog}=await fixture(t);
  for(const [module,seed] of Object.entries(seeds)){
    const first=await call(module);
    assert.equal(first.total,0);
    const item=await call(module,{data:{...seed,notes:'Staff only note'}},201);
    assert.equal(item.version,1);
    assert.equal(item.status,first.schema.initial[0]);
    assert.equal(auditLog.at(-1).action,'create_'+module);
    assert.equal(auditLog.at(-1).id,item.id);
    assert.ok(!auditLog.at(-1).details.includes('Staff only'));
    const list=await call(module+'?q=STAFF%20ONLY&status='+item.status+'&limit=1&page=1');
    assert.equal(list.total,1);
    assert.deepEqual(list.items,[item]);
    assert.equal((await call(module+'?limit=1&page=2')).items.length,0);
    assert.equal((await call(module+'?q=%25')).total,0);
    assert.equal(list.counts[item.status],1);
    assert.equal(list.totals===null?null:list.totals[item.status],seed.amount?4510:null);
    const edit=await call(module+'/'+item.id,{version:1,data:{...seed,notes:'Updated'}});
    assert.equal(edit.version,2);
    assert.equal(edit.data.notes,'Updated');
    const change={version:2,status:item.transitions[0]};
    const update=()=>call(module+'/'+item.id,change,[200,409]);
    const statuses=await Promise.all([update(),update()]);
    assert.deepEqual(statuses.sort(),[200,409]);
    assert.equal(auditLog.at(-1).action,'update_'+module);
    assert.equal((await call(module+'?status='+item.status)).total,0);
  }
  assert.equal(auditLog.length,21);
});
test('appointment and chair conflicts include updates but not adjacent slots or cancellations',async t=>{
  const {call}=await fixture(t);
  for(const module of ['appointments','rentals']){
    const data=seeds[module];
    const first=await call(module,{data},201);
    await call(module,{data:{...data,resource:' '+data.resource.toUpperCase()+'  ',start:'10:00'}},409);
    const second=await call(module,{data:{...data,start:'12:00',end:'13:00'}},201);
    const edit={version:1,data:{...second.data,start:'11:59'}};
    await call(module+'/'+second.id,edit,409);
    await call(module+'/'+first.id,{version:1,status:'cancelled'});
    await call(module+'/'+first.id,{version:2,status:'scheduled'},409);
    await call(module+'/'+second.id,edit);
    await call(module,{data:{...data,resource:'Different'}},201);
    if(module==='rentals')await call(module,{data:{...data,salon:'Other salon'}},201);
  }
});
test('transaction cents are exact, grouped by type and do not count pending or voided entries',async t=>{
  const {call}=await fixture(t);
  const data={...seeds.finance,amount:'0.10'};
  const one=await call('finance',{data,status:'recorded'},201);
  await call('finance',{data},409);
  await call('finance',{data:{...data,reference:'Two',amount:'0.20'},status:'recorded'},201);
  const three=await call('finance',{data:{...data,reference:'Three',type:'Payout'}},201);
  assert.deepEqual((await call('finance')).recordedByType,{Income:30,Payout:0,Expense:0,Commission:0});
  await call('finance/'+one.id,{version:1,data:{...data,amount:'0.01'}},409);
  await call('finance/'+one.id,{version:1,status:'voided'});
  await call('finance/'+three.id,{version:1,status:'recorded'});
  assert.deepEqual((await call('finance')).recordedByType,{Income:20,Payout:10,Expense:0,Commission:0});
});
test('unauthorized, invalid, cross-module and unauditable staff changes fail closed',async t=>{
  const {call,setFailure}=await fixture(t);
  const data=seeds.orders;
  await call('orders',undefined,403,'reviewer');
  await call('orders',{data},403,'reviewer');
  await call('constructor',undefined,404);
  await call('orders?limit=101',undefined,400);
  await call('orders?status=unknown',undefined,400);
  await call('orders',{data,status:'cancelled'},400);
  for(const bad of [{amount:'-1'},{amount:'1.111'},{amount:'1e2'},{amount:null},{date:'2026-02-29'},{id:'fake'},{customer:' '}])
    await call('orders',{data:{...data,...bad}},400);
  await call('rentals',{data:{...seeds.rentals,start:'12:00'}},400);
  const order=await call('orders',{data},201);
  await call('orders',{data:{...data,reference:data.reference.toLowerCase()}},409);
  await call('finance/'+order.id,{version:1,status:'voided'},404);
  setFailure();
  await call('orders/'+order.id,{version:1,status:'cancelled'},500);
  await call('products',{data:seeds.products},500);
  assert.equal((await call('products')).total,0);
  assert.equal((await call('orders')).items[0].status,'pending');
});
