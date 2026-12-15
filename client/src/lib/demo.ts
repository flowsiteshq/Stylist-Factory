export const PRODUCTS = [
 {id:1, name:"Argan Oil Hair Serum", brand:"OGX", price:14.99, category:"Hair care and treatments", image:"https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=400&q=80"},
 {id:2, name:"Vitamin C Brightening Serum", brand:"TruSkin", price:24.99, category:"Makeup and skin care", image:"https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400&q=80"},
 {id:3, name:"Gel Nail Polish Set", brand:"OPI", price:39.99, category:"Nail care", image:"https://images.unsplash.com/photo-1604654894610-df63bc536371?w=400&q=80"},
 {id:4, name:"Hydrating Face Mask", brand:"Cetaphil", price:18.99, category:"Makeup and skin care", image:"https://images.unsplash.com/photo-1556228720-195a672e8a03?w=400&q=80"},
 {id:5, name:"Professional Hair Dryer", brand:"Dyson", price:199.99, category:"Salon tools", image:"https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=400&q=80"},
 {id:6, name:"Lavender Body Scrub", brand:"Tree Hut", price:9.99, category:"Spa", image:"https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=400&q=80"},
 {id:7, name:"Curl Defining Cream", brand:"SheaMoisture", price:12.99, category:"Hair care and treatments", image:"https://images.unsplash.com/photo-1562322140-8baeececf3df?w=400&q=80"},
 {id:8, name:"Eyebrow Styling Kit", brand:"Anastasia", price:29.99, category:"Makeup and skin care", image:"https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=400&q=80"},
] as const;
export const SERVICES = [
 {name:"Haircut & Styling",price:35,mins:45},{name:"Barber Fade",price:35,mins:45},{name:"Protective Braids",price:120,mins:120},{name:"Hair Coloring",price:90,mins:90},{name:"Natural Curl Styling",price:65,mins:60},{name:"Hair Extensions",price:150,mins:120},{name:"Makeup Artistry",price:85,mins:60},{name:"Classic Facial",price:65,mins:60},{name:"Lash & Brow Styling",price:55,mins:45},{name:"Gel Manicure",price:45,mins:45},{name:"Beauty Training Consultation",price:40,mins:45},{name:"Balayage",price:150,mins:120},{name:"Keratin Treatment",price:200,mins:120},{name:"Chemical Peel",price:90,mins:45},{name:"Microdermabrasion",price:120,mins:60},{name:"LED Light Therapy",price:55,mins:30},{name:"Classic Manicure",price:30,mins:30},{name:"Pedicure",price:40,mins:45},{name:"Nail Art",price:60,mins:60},{name:"Swedish Massage",price:80,mins:60},{name:"Deep Tissue Massage",price:90,mins:60},{name:"Hot Stone Massage",price:110,mins:75},{name:"Aromatherapy",price:85,mins:60}
] as const;
export const STYLISTS = ["Maya — Luxe Studio","Jordan — Studio North","Avery — The Beauty Collective"] as const;
export const TIMES = ["9:00 AM","11:30 AM","2:00 PM","4:30 PM"] as const;
export const PLANS = [{name:"Basic",price:0},{name:"Professional",price:29.99},{name:"Elite",price:99.99}] as const;
export type Status = "Requested"|"Confirmed"|"Completed"|"Cancelled";
export type Booking={id:string;service:string;stylist:string;date:string;time:string;price:number;status:Status};
export type Order={id:string;items:{productId:number;qty:number}[];total:number;status:"Placed"|"Fulfilled"};
export type Rental={id:string;chair:string;date:string;status:Status};
export type Post={id:string;author:string;body:string;likes:number;liked:boolean};
export type Job={id:string;title:string;school:string;status:"Open"|"Applied"|"Accepted"};
export type DemoState={bookings:Booking[];cart:Record<number,number>;orders:Order[];rentals:Rental[];plan:string;posts:Post[];jobs:Job[]};
const storageKey="stylist-factory-demo-v2";
export function initialDemo(): DemoState {return {
 bookings:[],cart:{},orders:[],rentals:[],plan:"Basic",
 posts:[{id:"p1",author:"Maya • Sample stylist",body:"Sharing a great lesson from the studio: consistent consultations make every appointment smoother.",likes:4,liked:false}],
 jobs:[{id:"j1",title:"Substitute cosmetology instructor",school:"Sample Beauty Academy",status:"Open"},{id:"j2",title:"Guest barbering workshop instructor",school:"Sample Career Institute",status:"Open"}]
};}
export function readDemo():DemoState {try{const v=JSON.parse(localStorage.getItem(storageKey)||"null");if(v&&Array.isArray(v.bookings)&&Array.isArray(v.orders)&&Array.isArray(v.rentals)&&Array.isArray(v.posts)&&Array.isArray(v.jobs)&&v.cart&&typeof v.plan==="string")return v;}catch{}return initialDemo();}
export function saveDemo(s:DemoState){try{localStorage.setItem(storageKey,JSON.stringify(s));}catch{}return s;}
export function updateDemo(fn:(s:DemoState)=>DemoState){return saveDemo(fn(readDemo()));}
export function addProduct(id:number){if(!PRODUCTS.some(p=>p.id===id))return; updateDemo(s=>({...s,cart:{...s.cart,[id]:Math.min(10,(s.cart[id]||0)+1)}}));}
export const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
export const uid=()=>globalThis.crypto.randomUUID();
export function tomorrow(){const d=new Date();d.setDate(d.getDate()+1);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
export const slotTaken=(s:DemoState,stylist:string,date:string,time:string)=>s.bookings.some(b=>b.status!=="Cancelled"&&b.stylist===stylist&&b.date===date&&b.time===time);
export const cartItems=(s:DemoState)=>PRODUCTS.flatMap(p=>s.cart[p.id]>0?[{...p,qty:s.cart[p.id]}]:[]);
