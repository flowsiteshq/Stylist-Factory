/**
 * WebsiteHome - Marketing website landing page
 * Design: Bold hero, feature sections, testimonials, CTA
 */
import WebsiteLayout from "@/components/WebsiteLayout";
import { Link, useLocation } from "wouter";
import { useState } from "react";
import { topServices, searchLink, shopCategories } from "@/lib/catalog";
import { ArrowRight, Smartphone, BarChart2, Calendar, Shield, Sparkles } from "lucide-react";

const features = [
  { icon: Calendar, title: "Easy Booking", desc: "Book appointments at your favorite salons in seconds. Live scheduling is planned.", color: "text-teal-600 bg-teal-50" },
  { icon: Smartphone, title: "Mobile App", desc: "Manage everything from our beautiful mobile app. Mobile-friendly web experience; store availability to be confirmed.", color: "text-blue-600 bg-blue-50" },
  { icon: BarChart2, title: "Analytics Dashboard", desc: "Salon owners get powerful insights into revenue, bookings, and customer trends.", color: "text-purple-600 bg-purple-50" },
  { icon: Shield, title: "Secure Payments", desc: "Payment integration is planned.", color: "text-green-600 bg-green-50" },
];

export default function WebsiteHome() {
  const [query,setQuery] = useState("");
  const [,navigate] = useLocation();
  return (
    <WebsiteLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-teal-900 via-teal-800 to-teal-700 min-h-[85vh] flex items-center">
        <div className="absolute inset-0">
          <img
            src="https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1600&q=80"
            alt="Salon"
            className="w-full h-full object-cover opacity-20"
          />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm text-teal-200 text-sm font-medium px-4 py-2 rounded-full mb-6 border border-white/20">
              <Sparkles className="w-4 h-4" />
              Beauty & Barber Agency
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight">
              Book Your Perfect<br />
              <span className="text-teal-300">Beauty Experience</span>
            </h1>
            <p className="text-lg text-teal-100 mt-5 leading-relaxed max-w-xl">
              Discover beauty professionals, explore services and find the right fit for your beauty routine.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <Link href="/user/home">
                <button className="flex items-center justify-center gap-2 bg-white text-teal-700 font-semibold px-6 py-3.5 rounded-xl hover:bg-teal-50 transition-colors shadow-lg">
                  Explore booking preview
                  <ArrowRight className="w-4 h-4" />
                </button>
              </Link>
              <Link href="/website/membership">
                <button className="flex items-center justify-center gap-2 bg-white/10 backdrop-blur-sm text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/20 transition-colors border border-white/30">
                  List Your Salon
                </button>
              </Link>
            </div>

            <form onSubmit={e=>{e.preventDefault();navigate("/website/services?q="+encodeURIComponent(query.trim()));}} className="mt-8 flex gap-2 rounded-xl bg-white p-2 shadow-lg">
              <input aria-label="Search beauty services" placeholder="Search services, e.g. braids" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 flex-1 px-3 text-gray-900 outline-none"/>
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-3 text-white font-semibold">Search</button>
            </form>
            <p className="text-teal-100 text-sm mt-4">Preview: sample listings only. Live booking and verified provider search are not connected yet.</p>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900">Top Services</h2>
            <p className="text-gray-500 mt-2">Find the perfect service for every beauty need</p>
          </div>
          <div className="flex overflow-x-auto gap-4 pb-4 snap-x">
            {topServices.map((cat) => (
              <Link key={cat.name} href={searchLink(cat.name)}>
                <div className="w-52 shrink-0 snap-start group relative rounded-2xl overflow-hidden cursor-pointer shadow-sm hover:shadow-lg transition-shadow">
                  <img src={"https://images.unsplash.com/"+cat.image+"?w=500&q=80"} alt={cat.name} className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex flex-col justify-end p-4">
                    <h3 className="text-white font-semibold">{cat.name}</h3>
                    <p className="text-gray-200 text-xs mt-0.5">Explore services</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900">Why Choose StylistFactory?</h2>
            <p className="text-gray-500 mt-2">Everything you need to manage your beauty business or bookings</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-6 rounded-2xl border border-gray-100 hover:shadow-md transition-shadow">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${feat.color}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-2">{feat.title}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 mb-2">StylCart</h2>
          <p className="text-gray-500 mb-6">Explore beauty supplies, tools and learning resources.</p>
          <div className="flex flex-wrap gap-3">{shopCategories.filter(c=>c!=="All" && c!=="Spa").map(c=><Link key={c} href={"/website/shop?category="+encodeURIComponent(c)} className="rounded-xl bg-white border px-5 py-3 font-medium text-teal-700 hover:bg-teal-50">{c}</Link>)}</div>
        </div>
      </section>
      <section className="py-16 bg-white"><div className="max-w-7xl mx-auto px-4 grid md:grid-cols-3 gap-5">
        {[["Membership","Choose your role and explore membership options.","membership"],["StylNET","Connect with beauty professionals.","network"],["Instructor Factory","For schools and substitute instructors.","instructors"]].map(([title,desc,slug])=><Link key={slug} href={"/website/"+slug} className="rounded-2xl border border-gray-200 p-6 hover:border-teal-500"><h2 className="font-bold text-xl text-teal-700">{title}</h2><p className="mt-2 text-gray-500">{desc}</p><span className="mt-4 block font-medium">Learn more →</span></Link>)}
      </div></section>
      {/* CTA Section */}
      <section className="py-16 bg-teal-600">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold text-white mb-3">Ready to Transform Your Beauty Business?</h2>
          <p className="text-teal-100 mb-8">Join our network of beauty professionals.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/website/membership">
              <button className="bg-white text-teal-700 font-semibold px-8 py-3.5 rounded-xl hover:bg-teal-50 transition-colors shadow-lg">
                Register Your Salon
              </button>
            </Link>
            <Link href="/user/home">
              <button className="bg-teal-700 text-white font-semibold px-8 py-3.5 rounded-xl hover:bg-teal-800 transition-colors border border-teal-500">
                Book as Customer
              </button>
            </Link>
          </div>
        </div>
      </section>
    </WebsiteLayout>
  );
}
