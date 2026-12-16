import {describe,it,expect,beforeEach} from "vitest";
import {initialDemo,readDemo,saveDemo,addProduct,cartItems,slotTaken,updateDemo} from "./demo";
const values=new Map<string,string>();
Object.defineProperty(globalThis,"localStorage",{value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)},configurable:true});
beforeEach(()=>values.clear());
describe("sample workspace state",()=>{
 it("initializes and retains state across reads",()=>{
  expect(readDemo()).toEqual(initialDemo());
  updateDemo(x=>({...x,plan:"Professional"}));expect(readDemo().plan).toBe("Professional");
 });
 it("shares purchases across marketplace and sandbox and limits quantities",()=>{
  addProduct(1);addProduct(1);addProduct(999);
  expect(cartItems(readDemo()).map(x=>[x.id,x.qty])).toEqual([[1,2]]);
  for(let i=0;i<20;i++)addProduct(1);
  expect(cartItems(readDemo())[0].qty).toBe(10);
 });
 it("blocks an existing appointment and releases a cancelled slot",()=>{
  const booking={id:"sample",service:"Haircut",stylist:"Maya",date:"2026-12-20",time:"9:00 AM",price:35,status:"Requested" as const};
  saveDemo({...initialDemo(),bookings:[booking]});
  expect(slotTaken(readDemo(),booking.stylist,booking.date,booking.time)).toBe(true);
  expect(slotTaken(readDemo(),"Jordan",booking.date,booking.time)).toBe(false);
  updateDemo(s=>({...s,bookings:s.bookings.map(b=>({...b,status:"Cancelled"}))}));
  expect(slotTaken(readDemo(),booking.stylist,booking.date,booking.time)).toBe(false);
 });
 it("reset clears demo activity",()=>{addProduct(1);saveDemo(initialDemo());expect(cartItems(readDemo())).toEqual([])});
});
