'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ticket, ChartNoAxesCombined, Activity, ArrowUpRight } from 'lucide-react';

export default function DemoLayout({children}:{children:React.ReactNode}){
  const path=usePathname();
  const url=(process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000').trim().replace(/\/+$/,'');
  return <div className="min-h-screen bg-[radial-gradient(ellipse_at_65%_-15%,#242339,transparent_55%)]">
    <div className="mx-auto max-w-[1420px] px-4 sm:px-10 py-5">
      <header className="flex flex-wrap justify-between gap-4 items-center border-b border-white/10 pb-5 mb-9">
        <Link className="text-2xl tracking-tighter" href="/">tickr<b>flow</b></Link>
        <nav className="flex items-center gap-1 order-last md:order-none w-full md:w-auto rounded-full bg-white/5 border border-white/10 p-1">
          {[
            {href:'/demo',label:'Attendee',Icon:Ticket},
            {href:'/demo/organizer',label:'Organizer',Icon:ChartNoAxesCombined},
            {href:'/demo/race',label:'Seat race',Icon:Activity}
          ].map(({href,label,Icon})=><Link key={href} href={href} aria-current={path===href?'page':undefined} className="flex flex-1 justify-center gap-1.5 items-center text-xs sm:text-sm md:px-6 py-2.5 rounded-full text-white/70 aria-[current=page]:bg-[#d7f3f6] aria-[current=page]:text-black whitespace-nowrap"><Icon size={15}/>{label}</Link>)}
        </nav>
        <Link href="/#events" className="text-sm flex gap-1 items-center">All events <ArrowUpRight size={15}/></Link>
      </header>
      {children}
      <footer className="flex gap-5 flex-wrap items-center text-sm text-white/60 mt-10 py-6 border-t border-white/10">
        <span className="mr-auto">TickrFlow demo</span>
        <a href={url+'/docs/'}>API docs ↗</a><a href="https://github.com/Suryacodeshere/TickrFlow">Source code ↗</a>
      </footer>
    </div>
  </div>;
}
