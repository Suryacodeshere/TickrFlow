'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Maximize2 } from 'lucide-react';

export type Place = {
  id:number; row:string; number:number; category:string; price:number;
  status:'AVAILABLE'|'BOOKED'; isLocked:boolean; mine:boolean;
};

export function grouped<T extends Place>(seats:T[]) {
  const result = new Map<string,T[]>();
  for (const seat of seats) {
    if (!result.has(seat.row)) result.set(seat.row,[]);
    result.get(seat.row)!.push(seat);
  }
  return [...result.values()];
}

export function cheapestGroup(seats:Place[], count:number) {
  let lowest = Infinity;
  let choice:number[] = [];
  for (const row of grouped(seats)) {
    for (let i=0; i<=row.length-count; i++) {
      const group = row.slice(i,i+count);
      if (group.some((s,j)=>s.isLocked || s.status==='BOOKED' || s.number!==group[0].number+j)) continue;
      const price = group.reduce((sum,s)=>sum+Math.round(s.price*100),0);
      if (price < lowest) { lowest=price; choice=group.map(s=>s.id); }
    }
  }
  return choice;
}

const palette=['#e2b995','#b6aaf7','#91dede','#fde68a','#a7f3d0'];
function Stadium<T extends Place>({seats,selected,disabled,onPick}:{
  seats:T[];selected:number[];disabled:boolean;onPick:(seat:T)=>void
}) {
  const [scale,zoom]=useState(1);
  const [section,filter]=useState('');
  const pane=useRef<HTMLDivElement>(null);
  const drag=useRef<{x:number;y:number;left:number;top:number;moved:boolean}|null>(null);
  const categories=useMemo(()=>Array.from(new Set(seats.map(s=>s.category))),[seats]);
  const rows=useMemo(()=>grouped(seats),[seats]);
  const pitch=44*scale;
  const cols=Math.max(1,...rows.map(r=>r.length));
  const width=Math.max(340,(cols+1.7)*pitch);
  const height=116+rows.length*pitch;
  const [box,setBox]=useState({x:0,y:0,w:1,h:1});
  useEffect(()=>{
    const el=pane.current;
    if (!el) return;
    let frame=0;
    const read=()=>setBox({x:el.scrollLeft/el.scrollWidth,y:el.scrollTop/el.scrollHeight,w:el.clientWidth/el.scrollWidth,h:el.clientHeight/el.scrollHeight});
    const observer=new ResizeObserver(read);
    observer.observe(el);
    const onScroll=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;read();});};
    el.addEventListener('scroll',onScroll,{passive:true});
    el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;
    read();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);el.removeEventListener('scroll',onScroll);};
  },[width,height]);
  const color=(s:Place)=>palette[categories.indexOf(s.category)%palette.length];
  const selectedKey=selected.join(',');
  useEffect(()=>{
    const id=selectedKey.split(',').at(-1);
    if (!id) return;
    const el=pane.current;
    const seat=el?.querySelector<HTMLButtonElement>('[data-seat="'+id+'"]');
    if (seat && el) {
      const a=el.getBoundingClientRect(), b=seat.getBoundingClientRect();
      if (b.left<a.left || b.right>a.right || b.top<a.top || b.bottom>a.bottom)
        el.scrollBy({left:b.left-a.left-a.width/2+20,top:b.top-a.top-a.height/2+20});
    }
  },[selectedKey]);
  function jump(category:string){
    filter(category);
    const index=rows.findIndex(r=>r[0].category===category);
    pane.current?.scrollTo({top:Math.max(0,index*pitch),behavior:'smooth'});
  }
  return <div className="w-full min-w-0 text-sm">
    <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
      <button className="mapChip" aria-pressed={!section} onClick={()=>jump('')}>All tiers</button>
      {categories.map((category,i)=><button key={category} className="mapChip" aria-pressed={section===category} onClick={()=>jump(section===category?'':category)}>
        <span style={{color:palette[i%palette.length]}}>●</span> {category} ₹{seats.find(s=>s.category===category)?.price}
      </button>)}
    </div>
    <div ref={pane} className="arenaPane" tabIndex={0} role="region" aria-label="Seat map. Drag or scroll to pan"
      onPointerDown={e=>{
        drag.current=null;
        if(e.pointerType==='mouse' && e.button===0) drag.current={x:e.clientX,y:e.clientY,left:e.currentTarget.scrollLeft,top:e.currentTarget.scrollTop,moved:false};
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if(!d || e.buttons!==1) return;
        if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>6) {
          d.moved=true;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.scrollTo(d.left+d.x-e.clientX,d.top+d.y-e.clientY);
        }
      }}
      onClickCapture={e=>{if(e.detail && drag.current?.moved){e.stopPropagation();drag.current=null;}}}>
      <div className="relative mx-auto" style={{width,height}}>
        <svg aria-hidden="true" viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute left-[12%] top-4 w-[76%] h-14">
          <defs><linearGradient id="stageTint" x2="0" y2="1"><stop stopColor="#b9e6ff" stopOpacity=".24"/><stop offset="1" stopColor="#b9e6ff" stopOpacity="0"/></linearGradient></defs>
          <path d="M4 8 Q200 46 396 8 L370 48 Q200 76 30 48Z" fill="url(#stageTint)"/>
          <path d="M4 8 Q200 46 396 8" stroke="#caecff" strokeWidth="2" fill="none"/>
        </svg>
        <div className="absolute top-12 text-[10px] tracking-[.45em] text-center w-full text-sky-100">STAGE</div>
        {rows.map((row,r)=><div key={row[0].row} style={{position:'absolute',top:76+r*pitch,width:'100%',height:pitch}}>
          <span className="absolute left-2 text-xs text-white/55">{row[0].row}</span>
          {row.map((s,i)=>{
            const offset=(i-(row.length-1)/2)/Math.max(1,(row.length-1)/2);
            const booked=s.status==='BOOKED', held=s.isLocked&&!s.mine, chosen=selected.includes(s.id);
            const active=!section||s.category===section;
            const ink=color(s);
            const label=s.row+s.number+' '+s.category+' ₹'+s.price;
            return <button key={s.id} data-seat={s.id} aria-pressed={chosen} aria-label={label+(booked?' booked':held?' held':'')} title={label}
              disabled={disabled||booked||held||(!active&&!chosen)} onClick={()=>onPick(s)}
              className="arenaSeat" style={{
                left:width/2+(i-row.length/2+.1)*pitch,top:30*(1-offset*offset),width:pitch*.8,height:pitch*.8,
                transform:'rotate('+(-offset*10)+'deg)',opacity:active||chosen?1:.2,
                color:chosen||held?'#111':booked?'#73737f':ink,background:chosen?'#e1fbff':held?'#ffbb79':booked?'#202028':ink+'1b',
                borderColor:chosen?'white':booked?'transparent':ink+'66',
              }}>{booked?'×':s.number}</button>;
          })}
        </div>)}
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
      <div className="flex gap-2 items-center">
        <button aria-label="Zoom out" className="mapChip" disabled={scale<=.75} onClick={()=>zoom(scale-.25)}><Minus size={14}/></button>
        <button aria-label="Reset zoom" className="mapChip" onClick={()=>zoom(1)}><Maximize2 size={13}/>{Math.round(scale*100)}%</button>
        <button aria-label="Zoom in" className="mapChip" disabled={scale>=1.75} onClick={()=>zoom(scale+.25)}><Plus size={14}/></button>
      </div>
      {(box.w<1||box.h<1) && <button className="relative w-24 h-11 bg-white/5 rounded-md overflow-hidden" aria-label="Map overview. Click to pan" onClick={e=>{
        const rect=e.currentTarget.getBoundingClientRect(),el=pane.current!;
        el.scrollTo({left:e.detail?((e.clientX-rect.left)/rect.width-box.w/2)*el.scrollWidth:0,top:e.detail?((e.clientY-rect.top)/rect.height-box.h/2)*el.scrollHeight:0});
      }}>
        <svg aria-hidden="true" viewBox="0 0 100 44" className="w-full h-full">{rows.slice(0,60).map(([s],i)=><path key={s.id} stroke={color(s)} fill="none" d={'M5 '+(4+i*34/Math.min(rows.length,60))+' q45 8 90 0'}/>)}</svg>
        <span className="absolute border border-white bg-white/15" style={{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'}}/>
      </button>}
    </div>
  </div>
}

export default memo(Stadium) as typeof Stadium;
