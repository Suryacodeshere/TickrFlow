'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';
import { ArrowRight, Check, RotateCcw, Timer, WandSparkles } from 'lucide-react';
import Stadium, { cheapestGroup, type Place } from '@/components/Stadium';
import Insights, {indiaDay,rupees} from '@/components/Insights';

const storage='tf-showcase-v1';
const tiers=['Front circle','Floor','Balcony'];
const inventory:Place[]=Array.from({length:112},(_,i)=>{
  const tier=i<28?0:i<84?1:2;
  const booked=[0,1,5,6,7,8,12,13,14,15,23,24,25,26,27,30,31,32,40,41,42,43,54,55,60,61,65,66,71,72,73,80,81,84,85,86,97,105,106,107].includes(i);
  return {id:i+1,row:'ABCDEFGH'[Math.floor(i/14)],number:i%14+1,price:[1800,1100,650][tier],
    category:tiers[tier],status:booked?'BOOKED':'AVAILABLE',isLocked:[17,18,19,36,37,58,59,93,94].includes(i),mine:false};
});
type Session={ids:number[];expiry:number;pass:string;admitted:boolean;paidAt:number};
const fresh:Session={ids:[],expiry:0,pass:'',admitted:false,paidAt:0};
function restore(){
  try{
    const saved=JSON.parse(sessionStorage.getItem(storage)||'null');
    if(saved && Array.isArray(saved.ids) && (saved.pass||saved.expiry>Date.now())) return saved as Session;
  }catch{}
  return fresh;
}

export default function Showcase({organizer}:{organizer:boolean}){
  const [session,update]=useState(fresh);
  const [now,clock]=useState(0);
  const [party,setParty]=useState(3);
  const [notice,report]=useState('');
  const [storageError,warn]=useState(false);
  const [showShortcut,setShortcut]=useState(false);
  const ready=now>0;
  function save(next:Session){
    clock(Date.now());
    update(next);
    report('');
    try{sessionStorage.setItem(storage,JSON.stringify(next));}catch{warn(true);}
  }
  useEffect(()=>{
    const init=window.setTimeout(()=>{update(restore());clock(Date.now());},0);
    return ()=>clearTimeout(init);
  },[]);
  const countingDown=session.expiry>now;
  useEffect(()=>{
    if(!countingDown)return;
    const interval=window.setInterval(()=>clock(Date.now()),1000);
    return ()=>clearInterval(interval);
  },[countingDown]);
  useEffect(()=>{
    if(!ready||organizer)return;
    const summary=document.getElementById('order-summary');
    if(!summary)return;
    const observer=new IntersectionObserver(([entry])=>setShortcut(!entry.isIntersecting));
    observer.observe(summary);
    return ()=>observer.disconnect();
  },[ready,organizer]);
  if(!now) return <p role="status" className="py-16 text-center">Preparing your private demo…</p>;
  const {pass,expiry,admitted,paidAt}=session;
  const left=Math.max(0,Math.ceil((expiry-now)/1000));
  const expired=!!expiry&&!left;
  const ids=expired?[]:session.ids;
  const chosen=inventory.filter(s=>ids.includes(s.id));
  const amount=chosen.reduce((a,s)=>a+s.price,0);
  const held=left>0;
  const seats=inventory.map(s=>ids.includes(s.id)?{...s,mine:true,isLocked:held}:s);
  function suggest(){
    const best=cheapestGroup(inventory,party);
    save({...fresh,ids:best});
    if(!best.length)report('No adjacent group of this size. Select seats individually or try a smaller group.');
  }
  function toggle(s:Place){
    if (ids.includes(s.id)) save({...fresh,ids:ids.filter(id=>id!==s.id)});
    else if(ids.length===10) report('Choose up to ten seats.');
    else save({...fresh,ids:[...ids,s.id]});
  }
  function pay(){
    const time=Date.now();
    if(time>=expiry){clock(time);return;}
    save({...session,expiry:0,paidAt:time,pass:'DEMO-'+crypto.randomUUID().slice(0,8).toUpperCase()});
  }
  const sold=inventory.filter(s=>s.status==='BOOKED');
  const daily=Array.from({length:30},(_,i)=>({day:indiaDay(now-(29-i)*86400000),revenue:0,orders:0}));
  sold.forEach((seat,i)=>{
    const day=daily[(i*7+i%3*2+Math.floor(i/5))%30];
    day.revenue+=seat.price;
    day.orders++;
  });
  const paidDay=daily.find(d=>d.day===indiaDay(paidAt));
  if(pass && paidDay){paidDay.revenue+=amount;paidDay.orders++;}
  const stats=tiers.map(category=>{
    const inTier=inventory.filter(s=>s.category===category);
    return {category,capacity:inTier.length,
      sold:inTier.filter(s=>s.status==='BOOKED'||(pass&&ids.includes(s.id))).length,
      held:inTier.filter(s=>s.isLocked||(held&&ids.includes(s.id))).length};
  });
  const labels=chosen.map(s=>s.row+s.number).join(', ');
  const sales=sold.length+(pass?ids.length:0);
  const gross=sold.reduce((n,s)=>n+s.price,0)+(pass?amount:0);

  return <>
    <div className="flex flex-wrap gap-4 justify-between items-center mb-7">
      <div>
        <p className="tfKicker">{organizer?'Organizer · Sample sales':'Attendee · Simulated checkout'}</p>
        <h1 className="mt-3 text-4xl sm:text-5xl font-light tracking-tight">Midnight <strong>Echoes</strong></h1>
        <p className="text-white/65 text-sm mt-3">Skyline Theatre · Bengaluru · 7:30 pm IST</p>
      </div>
      <button className="tfAction secondary" onClick={()=>save(fresh)}><RotateCcw size={16}/>Reset demo</button>
    </div>
    {storageError&&<p role="alert">Storage is unavailable. Changes will only last on this page.</p>}
    {organizer?<div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {[['Gross sales',rupees(gross)],['Tickets sold',sales],['Occupancy',Math.round(sales/inventory.length*100)+'%'],['Active holds',stats.reduce((n,t)=>n+t.held,0)]].map(([label,value],i)=>
          <div className="tfPanel" key={label} style={{borderTopColor:['#f2b58e','#a4f2e0','#b6aaf7','#90c7fe'][i]}}>
            <p className="text-xs sm:text-sm text-white/65">{label}</p><p className="text-2xl sm:text-4xl font-semibold mt-3">{value}</p>
          </div>)}
      </div>
      <Insights events={[{id:1,title:'Midnight Echoes',tiers:stats,daily,admitted:admitted?19:18}]} today={indiaDay(now)}/>
      <div className="tfPanel flex flex-wrap justify-between items-center gap-5">
        <div><h2 className="text-xl font-semibold">Guest check-in</h2>
          <p className="mt-2 text-white/65 text-sm">{pass?pass+' · '+labels+' · '+rupees(amount):'Book as an attendee to see that order here. Only this tab sees your changes.'}</p></div>
        {pass?<button className="tfAction" disabled={admitted} onClick={()=>save({...session,admitted:true})}><Check size={16}/>{admitted?'Group admitted':'Admit group'}</button>:
          <Link className="tfAction" href="/demo">Try as attendee <ArrowRight size={16}/></Link>}
      </div>
    </div>:<div className="grid gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(315px,1fr)] items-start">
      <div className="tfPanel min-w-0">
        <div className="flex flex-wrap gap-3 items-center justify-between mb-5">
          <h2 className="text-lg font-medium">Choose your seats</h2>
          {!pass&&!held&&<div className="flex gap-2">
            <select aria-label="Party size" className="mapChip" value={party} onChange={e=>setParty(+e.target.value)}>
              {Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1} {i?'seats':'seat'}</option>)}
            </select>
            <button className="mapChip" onClick={suggest}><WandSparkles size={15}/>Find seats together</button>
          </div>}
        </div>
        <Stadium seats={seats} selected={ids} disabled={!!pass||held} onPick={toggle}/>
        <div className="text-xs flex flex-wrap gap-5 mt-5 text-white/60"><span>● Available</span><span className="text-[#d7f3f6]">● Selected</span><span className="text-[#ffbb79]">● Held</span><span>× Sold</span></div>
      </div>
      {!!ids.length&&!pass&&showShortcut&&<button type="button" aria-controls="order-summary" onClick={()=>{
        const summary=document.getElementById('order-summary');
        summary?.focus({preventScroll:true});
        summary?.scrollIntoView({block:'start',behavior:'instant'});
      }}
        className="fixed bottom-4 left-4 right-4 z-30 flex lg:hidden items-center justify-between rounded-full bg-[#d7f3f6] text-black text-sm px-5 py-4 shadow-xl font-semibold">
        <span>{ids.length} {ids.length===1?'seat':'seats'} · {rupees(amount)}</span>
        <span className="flex items-center gap-2">Review order <ArrowRight size={16}/></span>
      </button>}
      <section id="order-summary" tabIndex={-1} className="tfPanel space-y-5 scroll-mt-4" aria-label="Demo checkout">
        <p className="tfKicker">{pass?(admitted?'Checked in':'Booking confirmed'):held?'Held for you':'Order summary'}</p>
        {pass&&<div className="rounded-2xl bg-white text-black text-center p-5">
          {!admitted&&<QRCodeSVG value={pass} title="Sample entry pass" className="mx-auto mb-3" size={156}/>}
          <strong className="font-mono">{pass}</strong><p className="text-xs mt-2">Demo only · No venue entry</p>
        </div>}
        {held&&<p className="flex gap-3 text-xl items-center text-[#ffcc9d] tabular-nums"><Timer size={20}/>{Math.floor(left/60)}:{String(left%60).padStart(2,'0')} remaining</p>}
        {expired&&<p role="alert">Your hold expired. Please choose seats again.</p>}
        {notice&&<p role="alert">{notice}</p>}
        {!ids.length&&<p className="text-white/70 leading-relaxed">Pick seats on the map or find the cheapest adjacent group for your party.</p>}
        {chosen.map(s=><div key={s.id} className="flex items-center justify-between text-sm">
          <span><b className="inline-block w-12">{s.row}{s.number}</b><span className="text-white/60">{s.category}</span></span>{rupees(s.price)}
        </div>)}
        <div className="border-t border-white/15 pt-5 flex items-center justify-between">Total <b className="text-2xl">{rupees(amount)}</b></div>
        {pass?<Link href="/demo/organizer" className="tfAction w-full">View organizer dashboard <ArrowRight size={15}/></Link>:
          held?<><button className="tfAction w-full" onClick={pay}>Simulate payment · {rupees(amount)}</button>
          <button className="w-full text-sm" onClick={()=>save({...fresh,ids})}>Release hold</button></>:
          <button className="tfAction w-full" disabled={!ids.length} onClick={()=>save({...session,ids,expiry:Date.now()+300000})}>Reserve for 5 minutes <ArrowRight size={16}/></button>}
        <p className="text-xs text-white/55 leading-relaxed">Private to this tab. No card details, real charges or changes to public inventory.</p>
      </section>
    </div>}
  </>;
}
