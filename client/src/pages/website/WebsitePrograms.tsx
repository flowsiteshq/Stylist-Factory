import WebsiteLayout from "@/components/WebsiteLayout";
import { Link, useLocation } from "wouter";

export default function WebsitePrograms() {
 const [path] = useLocation();
 const network=path.endsWith("/network"), instructors=path.endsWith("/instructors");
 const title=network?"StylNET":instructors?"Stylist Instructor Factory":"Membership";
 return <WebsiteLayout>
 <section className="bg-gradient-to-br from-teal-900 to-teal-600 py-20 text-center text-white"><h1 className="text-4xl font-bold">{title}</h1><p className="mt-4 text-teal-100">Your career. Your terms.</p></section>
 <section className="max-w-6xl mx-auto px-4 py-12">
 <p className="rounded-xl bg-teal-50 p-4 text-teal-800 mb-8">Explore a working sample workflow. Real registration and paid billing are not yet enabled.</p>
 {network?<><h2 className="text-2xl font-bold">A community for beauty professionals</h2><p className="mt-3 text-gray-600">Discover professionals, share work, network and connect through private messaging. Try the community feed in the interactive sandbox.</p></>:instructors?<><h2 className="text-2xl font-bold">Connect schools and qualified instructors</h2><div className="grid md:grid-cols-2 gap-4 mt-5">{["Schools — post available substitute instructor jobs","Instructors — discover opportunities and manage your schedule"].map(t=><div key={t} className="p-6 rounded-xl border">{t}</div>)}</div></>:<div className="grid md:grid-cols-3 gap-5">
 {[
 ["Basic","Free","Public clients, mentees and students"],
 ["Professional","$29.99 / month","Beauticians, barbers, mentors and salon owners"],
 ["Elite","$99.99 / month","Colleges, schools and advanced professional roles"]
 ].map(([name,price,roles])=><article key={name} className="rounded-2xl border p-6"><h2 className="text-xl font-bold text-teal-700">{name}</h2><p className="text-3xl font-bold mt-4">{price}</p><p className="mt-4 text-gray-600">{roles}</p>{name!=="Basic"&&<p className="mt-4 text-sm">Proposed introductory price: $10/month for three months.</p>}</article>)}
 </div>}
 <Link href={"/demo?tab="+(network?"network":instructors?"instructors":"membership")} className="inline-block mt-8 mr-3 rounded-xl bg-slate-900 text-white font-semibold px-6 py-3">Try {title} Demo</Link>
 <Link href="/website/contact" className="inline-block mt-8 rounded-xl bg-teal-600 text-white font-semibold px-6 py-3">Contact Stylist Factory</Link>
 </section>
 </WebsiteLayout>
}
