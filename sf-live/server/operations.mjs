// Staff-maintained records are deliberately separate from the public preview's
// user-editable snapshots. These records do not trigger billing or messages.
import { randomUUID } from 'node:crypto';

const field = (key,label,type='text',params={})=>({
  key,label,type,required:true,...(type==='text'?{maxLength:100}:{}), ...params
});
const amount = (label='Amount (USD)')=>field('amount',label,'money',{min:0,max:9999999.99});
const date = label=>field('date',label,'date');
const select = (key,label,options)=>field(key,label,'select',{options});
const notes = field('notes','Staff notes','textarea',{required:false,maxLength:500});
const times = [date('Date'), field('start','Start time','time'),field('end','End time','time')];
const booked = {scheduled:['completed','cancelled'],completed:[],cancelled:[]};
const definitions={
  appointments:{
    title:'Appointments',initial:['scheduled','completed'], moves:booked,
    fields:[field('client','Client'),field('service','Service'),field('resource','Professional'),...times,amount('Service price (USD)'),notes]
  },
  rentals:{
    title:'Chair rentals',initial:['scheduled','completed'],moves:booked,
    fields:[field('renter','Renter'),field('salon','Salon'),field('resource','Chair number or name'),...times,amount('Rental fee (USD)'),notes]
  },
  products:{
    title:'Products',initial:['draft','active'],moves:{draft:['active','archived'],active:['archived'],archived:['draft']},
    fields:[field('name','Product name'),field('seller','Seller'),field('sku','SKU'),field('stock','Units in stock','number',{min:0,max:999999}),amount('Unit price (USD)'),notes]
  },
  orders:{
    title:'Orders',initial:['pending','fulfilled'],moves:{pending:['processing','fulfilled','cancelled'],processing:['fulfilled','cancelled'],fulfilled:['returned'],returned:[],cancelled:[]},
    fields:[field('reference','Order reference'),field('customer','Customer'),field('items','Items'),date('Order date'),amount('Order total (USD)'),notes]
  },
  memberships:{
    title:'Memberships',initial:['active','paused'],moves:{active:['paused','expired','cancelled'],paused:['active','expired','cancelled'],expired:['active'],cancelled:[]},
    fields:[field('member','Member'),field('plan','Membership plan'),date('Start date'),field('expires','End date','date'),amount('Plan fee (USD)'),notes]
  },
  moderation:{
    title:'StylNet moderation',initial:['open'],moves:{open:['investigating','resolved','dismissed'],investigating:['resolved','dismissed'],resolved:['open'],dismissed:['open']},
    fields:[field('subject','Case title'),field('reference','Post or profile reference'),select('category','Category',['Spam','Harassment','Impersonation','Safety','Other']),date('Report date'),notes]
  },
  finance:{
    title:'Finance',initial:['pending','recorded'],moves:{pending:['recorded','voided'],recorded:['voided'],voided:[]},
    fields:[field('reference','Transaction reference'),select('type','Type',['Income','Commission','Payout','Expense']),date('Transaction date'),amount(),notes]
  }
};
function check(valid, message, status=400) {
  if(!valid) throw Object.assign(new Error(message),{httpStatus:status});
}
function object(value,keys){
  check(value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).every(k=>keys.includes(k)), 'Unexpected record fields.');
}
function key(value){
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
}
function validate(def,raw) {
  object(raw,def.fields.map(f=>f.key));
  const data={};
  for (const field of def.fields){
    const input=raw[field.key];
    if(!field.required&&input===undefined){data[field.key]='';continue;}
    const err='Check '+field.label.toLowerCase()+'.';
    check(typeof input==='string',err);
    const value=input.trim().normalize('NFC');
    check(value.length<=(field.maxLength??40) && (!field.required||value.length) &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value) &&
      (field.type==='textarea'||!/[\n\r\t]/u.test(value)),err);
    switch(field.type){
      case 'select': check(field.options.includes(value),err); break;
      case 'date': {
        const date = new Date(value+'T12:00:00Z');
        check(/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value,err);
        break;
      }
      case 'time': check(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value),err); break;
      case 'number': check(/^\d{1,6}$/.test(value)&&Number(value)<=field.max,err); break;
      case 'money': check(/^\d{1,7}(?:\.\d{1,2})?$/.test(value)&&Number(value)<=field.max,err); break;
    }
    data[field.key]=value;
  }
  if(data.start)check(data.end>data.start,'End time must be after the start time.');
  if(data.expires)check(data.expires>=data.date,'End date must be on or after the start date.');
  return data;
}
function integer(v,defaultValue,max){
  if(v===undefined)return defaultValue;
  check(typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number(v)<=max,'Invalid page or limit.');
  return Number(v);
}
const path='/api/admin/operations/:module';
export function initOperations(app,db,{authorize,audit}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_records(
      id TEXT PRIMARY KEY,module TEXT NOT NULL,status TEXT NOT NULL,
      data TEXT NOT NULL, search TEXT NOT NULL, version INTEGER NOT NULL,
      createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL,
      cents INTEGER, reference TEXT, resource TEXT, day TEXT, starts TEXT, ends TEXT,
      UNIQUE(module,reference)
    );
    CREATE INDEX IF NOT EXISTS staff_list ON staff_records(module,createdAt DESC);
    CREATE INDEX IF NOT EXISTS staff_slots ON staff_records(module,resource,day);
  `);
  const find=db.prepare('SELECT id,status,data,version,createdAt,updatedAt FROM staff_records WHERE module=? AND id=?');
  function details(req){
    authorize(req);
    const mod=req.params.module;
    check(Object.hasOwn(definitions,mod),'Unknown module.',404);
    return [mod,definitions[mod]];
  }
  function view(row,def){
    return {...row,data:JSON.parse(row.data),transitions:def.moves[row.status]};
  }
  app.get(path,(req,res)=>{
    const [mod,def]=details(req);
    const {fields,title,initial,moves}=def;
    const statuses=Object.keys(moves);
    const {q='',status=''}=req.query;
    check(typeof q==='string'&&q.length<=100 && !q.includes('\0'),'Check search text.');
    check(status===''||statuses.includes(status),'Unknown status.');
    const page=integer(req.query.page,1,1000000),limit=integer(req.query.limit,20,100);
    const args=[mod];
    let where='WHERE module=?';
    if(status){where+=' AND status=?';args.push(status);}
    if(q.trim()){where+=' AND instr(search,?)>0';args.push(key(q));}
    const total=db.prepare('SELECT count(*) AS n FROM staff_records '+where).get(...args).n;
    const items=db.prepare('SELECT id,status,data,version,createdAt,updatedAt FROM staff_records '+where+
      ' ORDER BY createdAt DESC,rowid DESC LIMIT ? OFFSET ?').all(...args,limit,(page-1)*limit).map(row=>view(row,def));
    const counts=Object.fromEntries(statuses.map(s=>[s,0]));
    const totals=fields.some(f=>f.type==='money')?{...counts}:null;
    for(const row of db.prepare('SELECT status,count(*) AS n,sum(cents) AS cents FROM staff_records WHERE module=? GROUP BY status').all(mod)){
      counts[row.status]=row.n;
      if(totals)totals[row.status]=row.cents;
    }
    let recordedByType;
    if(mod==='finance'){
      recordedByType=Object.fromEntries(fields.find(f=>f.key==='type').options.map(type=>[type,0]));
      for(const row of db.prepare("SELECT json_extract(data,'$.type') AS type,sum(cents) AS total FROM staff_records WHERE module=? AND status='recorded' GROUP BY type").all(mod)){
        recordedByType[row.type]=row.total;
      }
    }
    res.json({schema:{title,fields,statuses,initial},items,total,page,limit,counts,totals,recordedByType});
  });
  app.post([path,path+'/:id'],(req,res)=>{
    const [mod,def]=details(req);
    const {id}=req.params;
    object(req.body,id?['data','status','version']:['data','status']);
    const {data:raw,status:choice,version}=req.body;
    const target=id||randomUUID();
    const now=Date.now();
    let result;
    db.exec('BEGIN IMMEDIATE');
    try {
      const old=id?find.get(mod,id):null;
      if(id){
        check(old,'Record not found.',404);
        check(old.version===version,'Someone changed this record. Refresh to see their edits.',409);
        check(def.moves[old.status].length,'This record is closed.',409);
        check(raw!==undefined||choice!==undefined,'Provide a status or record fields.');
        // Do not allow the amount or attribution of money already recorded to change.
        if(mod==='finance'&&old.status==='recorded')check(raw===undefined,'Void the entry and record a correction.',409);
      }
      const data=old&&raw===undefined?JSON.parse(old.data):validate(def,raw);
      const status=choice===undefined?(old?.status??def.initial[0]):choice;
      check(old?((old.status===status&&raw!==undefined)||def.moves[old.status].includes(status)):def.initial.includes(status),'Invalid status change.');
      let ref=null,slot=null;
      if(mod==='orders'||mod==='finance'||mod==='products'){
        ref=key(data.reference??data.sku);
        check(!db.prepare('SELECT id FROM staff_records WHERE module=? AND reference=? AND id<>?').get(mod,ref,target),
          mod==='products'?'That SKU already exists.':'That reference already exists.',409);
      }
      if(data.resource){
        slot=JSON.stringify([key(data.salon||''),key(data.resource)]);
        if(status!=='cancelled'){
          const conflict=db.prepare(`SELECT id FROM staff_records WHERE module=? AND resource=? AND day=?
            AND status<>'cancelled' AND id<>? AND starts<? AND ends>? LIMIT 1`).get(mod,slot,data.date,target,data.end,data.start);
          check(!conflict,mod==='rentals'?'This chair is already reserved at that time.':'The professional already has a booking at that time.',409);
        }
      }
      const cents=data.amount===undefined?null:Math.round(Number(data.amount)*100);
      const values=[status,JSON.stringify(data),key(Object.values(data).join(' ')),now,cents,ref,slot,data.date??null,data.start??null,data.end??null];
      if(old){
        db.prepare(`UPDATE staff_records SET status=?,data=?,search=?,updatedAt=?,cents=?,reference=?,resource=?,day=?,starts=?,ends=?,version=version+1 WHERE id=?`).run(...values,target);
      }else{
        db.prepare(`INSERT INTO staff_records(status,data,search,updatedAt,cents,reference,resource,day,starts,ends,id,module,createdAt,version)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1)`).run(...values,target,mod,now);
      }
      const summary=old&&old.status!==status ? old.status+' → '+status : status;
      audit(req,(old?'update_':'create_')+mod,target,summary);
      result=view(find.get(mod,target),def);
      db.exec('COMMIT');
    } catch(e) {
      db.exec('ROLLBACK');
      throw e;
    }
    res.status(id?200:201).json(result);
  });
}
