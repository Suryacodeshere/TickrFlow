'use client';

import Image from 'next/image';
import Link from 'next/link';
import {memo, useState} from 'react';
import {ArrowRight, Clock3, Ticket, Users, QrCode} from 'lucide-react';

const steps=[
  ['See the price upfront','Compare prices by section and see your group total before you reserve.','feeGouging'],
  ['Stay together','Choose your group size and find the lowest-priced stretch of seats in the same row.','weakEventNavigation'],
  ['Take five minutes','Once you reserve your seats, they stay yours for five minutes. Refresh the page and your countdown continues.','snubbedArtists'],
  ['Walk in together','One QR pass covers the whole booking. Meet your group at the entrance and have it scanned once.','transferRisk']
];
const tools=[
  ['Plan the room','Name each seating tier, assign rows and set the ticket price for each section.'],
  ['Follow sales','Compare revenue and orders over 7, 14 or 30 days. See how many seats are sold or on hold in each section.'],
  ['Manage the door','Scan a QR pass or enter a booking reference. See the group size and catch repeat scans.']
];
const benefits=[
  [Users,'Seats together','Find a row for up to ten people.'],
  [Clock3,'Time to decide','Release your hold if plans change.'],
  [Ticket,'Tickets on hand','Reopen your pass in My Tickets.'],
  [QrCode,'Ready offline','Download the QR code before you leave.']
] as const;

export default memo(function Story({organizer,signedIn}:{organizer:boolean;signedIn:boolean}){
  const [tool,setTool]=useState(0);
  return <div className="story mx-auto max-w-[1440px] px-6 sm:px-12">
    <section className="storySteps">
      <div>
        <p className="tfKicker">From the seat map to the door</p>
        <h2>Rethinking <strong className="text-gradient-peach-lilac">ticketing.</strong></h2>
      </div>
      <div className="space-y-7">
        {steps.map(([title,body,image],i)=><article key={title}
          className={'storyCard realticket-card-'+(i+1)} style={{top:100+i*18}}>
          <div>
            <span className="font-mono text-sm text-white/70">0{i+1} / 04</span>
            <h3 className="text-3xl tracking-tight mt-6">{title}</h3>
            <p className="mt-4 text-white/80">{body}</p>
          </div>
          <Image src={'/realticket/'+image+'.png'} alt="" width={220} height={240} sizes="(max-width:640px) 24vw, 210px"/>
        </article>)}
      </div>
    </section>
    <section className="text-center rounded-[2rem] border border-white/10 pt-12 sm:pt-20 bg-[radial-gradient(ellipse_at_bottom,#443558,transparent_76%)] overflow-hidden">
      <p className="tfKicker">Live and in person</p>
      <h2>Better <strong className="text-gradient-lilac-aqua">in a crowd.</strong></h2>
      <Image className="mx-auto w-full max-w-[800px] mt-5" src="/realticket/audienceGroup.png" width={680} height={256} sizes="(max-width:800px) 96vw, 800px" alt="Fans at a live show"/>
    </section>
    <section id="organizers" className="storyPair">
      <div>
        <p className="tfKicker">For organizers</p>
        <h2>Run <strong className="text-gradient-blue-mint">your show.</strong></h2>
        <div className="my-8">
          {tools.map(([title,body],i)=><div key={title} className="border-b border-white/15">
            <button className="w-full flex justify-between text-lg py-4 text-left aria-expanded:text-[#a4f2e0]" aria-expanded={tool===i} aria-controls={'tool-'+i} onClick={()=>setTool(tool===i?-1:i)}>
              {title}<span aria-hidden>{tool===i?'−':'+'}</span>
            </button>
            <p hidden={tool!==i} className="text-white/65 pb-5" id={'tool-'+i}>{body}</p>
          </div>)}
        </div>
        {(!signedIn||organizer)&&<Link className="tfAction" href={organizer?'/dashboard':'/login'}>{organizer?'Open dashboard':'Organizer sign in'} <ArrowRight size={16}/></Link>}
      </div>
      <Image src="/realticket/laptop-fold.png" alt="Event management on a laptop" width={976} height={779} sizes="(max-width:800px) 90vw, 600px"/>
    </section>
    <section id="fans" className="storyPair">
      <Image className="max-md:order-last" src="/realticket/phonesImage.png" alt="Mobile tickets" width={1931} height={1746} sizes="(max-width:800px) 90vw, 550px"/>
      <div>
        <p className="tfKicker">For fans</p>
        <h2>Make it <strong className="text-gradient-lilac-aqua">a night.</strong></h2>
        <div className="mt-8 grid grid-cols-2 gap-3">
          {benefits.map(([Icon,title,body],i)=><article key={title} className={'rounded-3xl p-4 sm:p-6 pill-bento-'+(i+1)}>
            <Icon size={22}/><h3 className="mt-5 font-semibold">{title}</h3>
            <p className="text-white/65 mt-1 text-sm">{body}</p>
          </article>)}
        </div>
      </div>
    </section>
    <section className="text-center mx-auto max-w-2xl py-20">
      <p className="tfKicker">Book with confidence</p>
      <h2>One seat. <strong className="text-[#d7f3f6]">One hold.</strong></h2>
      <p className="my-6 text-white/70">If two groups choose the same seat, only one can reserve it. Your group gets every seat you selected together, or you can choose again on the updated map.</p>
      <a href="#events" className="tfAction">Explore events <ArrowRight size={16}/></a>
    </section>
  </div>;
});
