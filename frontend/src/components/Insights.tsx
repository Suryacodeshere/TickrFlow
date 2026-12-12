'use client';
import {useState} from 'react';
import {BarChart3, Radio} from 'lucide-react';

type Tier={category:string;capacity:number;sold:number;held:number};
type Day={day:string;revenue:number;orders:number};
export type Report={id:number;title:string;tiers?:Tier[]|null;daily?:Day[]|null;admitted:number};
export const rupees=(value:number)=>'₹'+value.toLocaleString('en-IN',{maximumFractionDigits:2});

export function indiaDay(time:number) {
  return new Date(time+19800000).toISOString().slice(0,10);
}

export default function Insights({events,today}:{events:Report[];today:string}) {
  const [filter,setFilter]=useState(0);
  const [days,setDays]=useState(7);
  const [metric,setMetric]=useState<'revenue'|'orders'>('revenue');
  const [focus,setFocus]=useState('');
  const list=filter?events.filter(e=>e.id===filter):events;
  const tiers=new Map<string,Tier>();
  const history=new Map<string,Day>();
  for(const event of list){
    for(const tier of event.tiers??[]){
      const row=tiers.get(tier.category)??{category:tier.category,capacity:0,sold:0,held:0};
      row.capacity+=tier.capacity; row.sold+=tier.sold; row.held+=tier.held;
      tiers.set(row.category,row);
    }
    for(const day of event.daily??[]){
      const row=history.get(day.day)??{day:day.day,revenue:0,orders:0};
      row.revenue+=day.revenue; row.orders+=day.orders;
      history.set(row.day,row);
    }
  }
  const series=Array.from({length:days},(_,i)=>{
    const day=new Date(Date.parse(today+'T00:00:00Z')-(days-i-1)*86400000).toISOString().slice(0,10);
    return history.get(day)??{day,revenue:0,orders:0};
  });
  const max=Math.max(1,...series.map(d=>d[metric]));
  const total=series.reduce((n,d)=>n+d[metric],0);
  const format=(n:number)=>metric==='revenue'?rupees(n):String(n);
  const active=series.find(d=>d.day===focus)??series[series.length-1];
  const categories=Array.from(tiers.values());
  const dateLabel=(day:string)=>new Date(day).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'});
  return <section className="mb-10" aria-label="Sales analytics">
    <div className="flex gap-3 flex-wrap justify-between mb-5 items-center">
      <h2 className="text-2xl font-medium">Sales insights</h2>
      {events.length>1&&<select className="mapChip max-w-full" aria-label="Filter insights by event" value={filter} onChange={e=>setFilter(Number(e.target.value))}>
        <option value={0}>All events</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}
      </select>}
    </div>
    <div className="grid lg:grid-cols-[1.55fr_1fr] gap-5">
      <div className="tfPanel min-w-0">
        <div className="flex justify-between gap-3 flex-wrap items-center">
          <div className="flex gap-2 items-center text-sm"><BarChart3 size={17} color="#bbaeff"/>Confirmed orders</div>
          <div className="flex gap-2">
            <select className="mapChip" aria-label="Sales metric" value={metric} onChange={e=>setMetric(e.target.value==='orders'?'orders':'revenue')}>
              <option value="revenue">Revenue</option><option value="orders">Orders</option>
            </select>
            <select className="mapChip" aria-label="Date range" value={days} onChange={e=>setDays(Number(e.target.value))}>
              {[7,14,30].map(n=><option key={n} value={n}>{n} days</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-between items-end gap-3 flex-wrap mt-4"><strong className="text-3xl font-medium">{format(total)}</strong>
          <span className="text-sm text-violet-200">{dateLabel(active.day)} · {format(active[metric])}</span>
        </div>
        <div className="relative h-40 mt-4 border-b border-white/10 flex gap-[1%] items-end" style={{background:'repeating-linear-gradient(to top,transparent 0 39px,#ffffff12 39px 40px)'}}>
          {series.map((d,i)=><button key={d.day} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center group" aria-label={dateLabel(d.day)+' '+format(d[metric])}
            onFocus={()=>setFocus(d.day)} onMouseEnter={()=>setFocus(d.day)} onClick={()=>setFocus(d.day)}>
            <span className="block w-[80%] max-w-14 rounded-t-md transition-all duration-300 group-hover:brightness-125" style={{background:d.day===active.day?'#a4f2e0':'linear-gradient(#b6aaf7,#554493)',height:Math.max(2,d[metric]/max*98)+'%'}}/>
            {(days<=7||i===0||i===days-1)&&<span className="absolute -bottom-6 whitespace-nowrap text-[10px] text-white/65">{days===7?d.day.slice(-2):dateLabel(d.day)}</span>}
          </button>)}
        </div>
        <p className="mt-10 text-xs text-white/55">By order date · IST · {dateLabel(series[0].day)} – {dateLabel(today)}</p>
      </div>
      <div className="tfPanel">
        <h3 className="flex items-center gap-2"><Radio size={18} color="#a4f2e0"/> Seat occupancy</h3>
        <div className="my-6 space-y-5 max-h-56 overflow-auto">
          {categories.map(t=><div key={t.category}>
            <div className="flex justify-between gap-2 items-baseline mb-2 text-sm"><span>{t.category}</span>
              <small className="text-white/70">{t.sold} of {t.capacity} sold · {t.held} held</small></div>
            <div className="flex bg-white/10 h-2 rounded-full overflow-hidden">
              <div className="bg-[#a4f2e0]" style={{width:t.sold/t.capacity*100+'%'}}/>
              <div className="bg-[#ffc085]" style={{width:t.held/t.capacity*100+'%'}}/>
            </div>
          </div>)}
        </div>
        <div className="flex flex-wrap gap-6 text-xs text-white/70"><span className="text-[#a4f2e0]">● Sold</span><span className="text-[#ffc085]">● Held</span><span>● Open</span></div>
        <p className="mt-5 pt-4 border-t border-white/10 text-sm">{list.reduce((n,e)=>n+e.admitted,0)} groups admitted</p>
      </div>
    </div>
  </section>;
}
