export const topServices = [
  {name:"Barbering", keywords:["barber","beard","fade"], image:"photo-1503951914875-452162b0f3f1"},
  {name:"Braids", keywords:["braid"], image:"photo-1562322140-8baeececf3df"},
  {name:"Hair Color", keywords:["color","balayage","highlight"], image:"photo-1522337360788-8b13dee7a37e"},
  {name:"Natural Hair", keywords:["natural","curl"], image:"photo-1562322140-8baeececf3df"},
  {name:"Hair Extensions", keywords:["extension","weave","wig"], image:"photo-1580618672591-eb180b1a973f"},
  {name:"Makeup", keywords:["makeup"], image:"photo-1487412947147-5cebf100ffc2"},
  {name:"Skin Care", keywords:["skin","facial","peel","microdermabrasion","light therapy"], image:"photo-1556228720-195a672e8a03"},
  {name:"Lashes & Brows", keywords:["lash","brow"], image:"photo-1487412947147-5cebf100ffc2"},
  {name:"Nail Art", keywords:["nail","manicure","pedicure"], image:"photo-1604654894610-df63bc536371"},
  {name:"Trainings", keywords:["training","mentor","instructor","course"], image:"photo-1560066984-138dadb4c035"},
] as const;

export const shopCategories = ["All","Makeup and skin care","Hair care and treatments","Nail care","Barbering supplies","Salon furniture","Salon tools","Digital downloads","Online courses","Spa"] as const;
export const shopCategoryMap: Record<string,string> = {Hair:"Hair care and treatments",Skin:"Makeup and skin care",Makeup:"Makeup and skin care",Nails:"Nail care",Tools:"Salon tools",Spa:"Spa"};
export const searchLink = (category:string) => "/website/services?category="+encodeURIComponent(category);
