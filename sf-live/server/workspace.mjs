// Shared guards for the preview database and the optional Express staging adapter.
export const start = {client:50000,pro:150000,salon:200000,school:300000,platform:0,escrow:0,store:0,teacher0:0,teacher1:0,teacher2:0,bank:0,stylist0:0,stylist1:0,stylist2:0,stylist3:0,stylist4:0};
export const writeSQL = 'UPDATE studios SET revision=revision+1,snapshot=?,modified=? WHERE owner=? AND revision=?';
export const newSQL = 'INSERT INTO studios (owner,revision,snapshot,modified) VALUES (?,1,?,?) ON CONFLICT(owner) DO NOTHING';
export const readSQL = 'SELECT revision,snapshot FROM studios WHERE owner=?';
const clock = x => {
 const m = /^(\d{1,2}):(\d\d) (AM|PM)$/.exec(x);
 return m && +m[1]>0 && +m[1]<=12 && +m[2]<60 ? (+m[1]%12+(m[3]==='PM'?12:0))*60 + Number(m[2]) : NaN;
};
function rentalDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T12:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value;
}
function validateRentals(rentals){
 const ids=new Set(), occupied=new Map();
 for(const r of rentals){
  if(typeof r?.id!=='string'||!r.id.trim()||ids.has(r.id)||typeof r.chairId!=='string'||!r.chairId.trim())return 'Invalid chair reservation';
  ids.add(r.id);
  if(!rentalDay(r.date)||!rentalDay(r.last)||r.date>r.last||
   !Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<0||r.end>24||r.start>=r.end)return 'Invalid rental dates or hours';
 }
 // Calendar dates include the last day. Each daily hour range excludes its end.
 // A scan in start-date order only needs the last day held for each chair/hour.
 for(const r of [...rentals].sort((a,b)=>a.date.localeCompare(b.date))){
  const held=occupied.get(r.chairId)||[];
  for(let h=r.start;h<r.end;h++){
   if(held[h]>=r.date)return 'That chair is already booked for those dates and hours';
   held[h]=r.last;
  }
  occupied.set(r.chairId,held);
 }
 return null;
}
export function validate(s,prev){
 if(!s || typeof s!=='object'||Array.isArray(s))return 'Invalid studio';
 for(const name of ['bookings','orders','profiles','rentals','chairs','jobs','cart','ledger','likes','wishlist']){
  if(!Array.isArray(s[name]))return 'Invalid '+name;
 }
 if(s.cart.length!==3||s.cart.some(q=>!Number.isSafeInteger(q)||q<0))return 'Invalid bag';
 const rentalError=validateRentals(s.rentals);
 if(rentalError)return rentalError;
 const before=prev?.ledger||[];
 if(s.ledger.length<before.length||JSON.stringify(s.ledger.slice(0,before.length))!==JSON.stringify(before))return 'Previous wallet entries cannot be edited';
 const totals={...start};
 for(const entry of s.ledger){
  const {from,to,cents,memo}=entry;
  if(!Number.isSafeInteger(cents)||cents<1||cents>100000000||from===to||!Object.hasOwn(totals,to)||!(from==='funds'||Object.hasOwn(totals,from))||typeof memo!=='string'||memo.length>1000)return 'Invalid wallet entry';
  if(from!=='funds'&&(totals[from]-=cents)<0)return 'Insufficient test funds';
  totals[to]+=cents;
 }
 const spans=new Map(),ids=new Set();
 for(const b of s.bookings){
  if(!b.id||ids.has(b.id)||!['Confirmed','Completed','Cancelled'].includes(b.status))return 'Invalid appointment';
  ids.add(b.id);
  if(b.status==='Cancelled')continue;
  const k=b.provider+'|'+b.date,a=clock(b.time),z=a+b.mins;
  if(!rentalDay(b.date)||!/^([st])\d+$/.test(b.provider)||!Number.isFinite(a)||!Number.isInteger(b.mins)||b.mins<1||z>1440)return 'Invalid slot';
  const other=spans.get(k)||[];
  if(other.some(([lo,hi])=>lo<z&&hi>a))return 'That time is already booked';
  other.push([a,z]);spans.set(k,other);
 }
 for(const job of s.jobs){
  if(job.status!=='Accepted'&&job.status!=='Completed')continue;
  const toMins=t=>Number(t.split(':')[0])*60+Number(t.split(':')[1]);
  const k='t'+job.teacher+'|'+job.date,a=toMins(job.start),z=toMins(job.end);
  if(!rentalDay(job.date)||![job.start,job.end].every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))||!Number.isFinite(a)||!Number.isFinite(z)||a>=z)return 'Invalid class hours';
  const other=spans.get(k)||[];
  if(other.some(([lo,hi])=>lo<z&&hi>a))return 'This instructor is already booked';
  other.push([a,z]);spans.set(k,other);
 }
 return null;
}
export function decode(row){
 return row ? {revision:row.revision,state:JSON.parse(row.snapshot)} : {revision:0,state:null};
}
export function validateChange(input,current){
 if(!Number.isSafeInteger(input?.revision)||input.revision!==current.revision)return [409,'This workspace changed in another tab. Please try again.'];
 const reason=validate(input.state,current.state);
 return reason?[422,reason]:null;
}
