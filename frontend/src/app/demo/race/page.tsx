'use client';

import {useState} from 'react';
import {Activity,ArrowRight,LoaderCircle} from 'lucide-react';

type Attempt={id:number;won?:boolean;ms:number;error?:boolean};
type Result={engine:string;attempts:Attempt[]};
const url=(process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000').trim().replace(/\/+$/,'');

// A fully local alternative when the API is asleep. Each buyer gets a distinct transaction.
async function browserRace(count:number):Promise<Result>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open('tickrflow-lab',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('claims');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
  try{
    const key=crypto.randomUUID();
    const start=performance.now();
    const attempts=await Promise.all(Array.from({length:count},(_,i)=>new Promise<Attempt>(resolve=>{
      const tx=db.transaction('claims','readwrite');
      const id=i+1;
      const request=tx.objectStore('claims').add(id,key);
      tx.oncomplete=()=>resolve({id,ms:performance.now()-start,won:true});
      tx.onabort=()=>resolve({id,ms:performance.now()-start,won:false,error:request.error?.name!=='ConstraintError'});
    })));
    db.transaction('claims','readwrite').objectStore('claims').delete(key);
    return {engine:'IndexedDB',attempts};
  }finally{db.close();}
}

export default function Race(){
  const [count,choose]=useState(50);
  const [busy,setBusy]=useState(false);
  const [error,report]=useState('');
  const [result,show]=useState<Result|null>(null);
  const [picked,pick]=useState(0);
  async function run(local:boolean){
    setBusy(true);show(null);report('');pick(0);
    try{
      if(local) return show(await browserRace(count));
      const response=await fetch(url+'/api/demo/race',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count}),signal:AbortSignal.timeout(20000)
      });
      if(!response.ok)throw new Error(response.status===429?'Too many runs. Try again in a minute or run locally.':'Redis unavailable. Try the browser race.');
      show(await response.json());
    }catch(err){
      report(local?'Local database unavailable. Enable site storage to try again.':err instanceof Error && err.name==='Error'?err.message:'The API may be waking up. Run locally now or retry in a minute.');
    }finally{setBusy(false);}
  }
  const attempts=result?.attempts??[];
  const sorted=[...attempts].sort((a,b)=>a.ms-b.ms);
  const wins=attempts.filter(a=>a.won);
  const errors=attempts.filter(a=>a.error).length;
  const selected=attempts.find(a=>a.id===picked)??wins[0];
  const p95=sorted[Math.ceil(count*.95)-1]?.ms;
  const max=sorted.at(-1)?.ms||1;
  return <>
    <p className="tfKicker">Concurrency lab · A1</p>
    <h1 className="mt-3 text-4xl sm:text-6xl font-light tracking-tight">One seat. <strong>{count} buyers.</strong></h1>
    <p className="text-white/65 my-5 max-w-2xl">Race simultaneous claims for one temporary key. Inspect each result and see how long it took. No tickets are reserved.</p>
    <div className="grid lg:grid-cols-[1.65fr_1fr] items-start gap-5">
      <div className="tfPanel space-y-6">
        <div className="flex justify-between items-center gap-3 flex-wrap">
          <div className="flex gap-2">{[10,25,50].map(n=><button key={n} className="mapChip" disabled={busy} aria-pressed={count===n} onClick={()=>{choose(n);show(null);report('');}}>{n} buyers</button>)}</div>
          <span className="tfKicker">{busy?'Running…':result?.engine||'Ready'}</span>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {Array.from({length:count},(_,i)=>{
            const a=attempts.find(x=>x.id===i+1);
            return <button key={i} disabled={!a} onFocus={()=>pick(i+1)} onClick={()=>pick(i+1)}
              aria-label={'Buyer '+(i+1)+(a?.error?' error':a?.won?' won':a?' conflict':' waiting')}
              className={'aspect-square rounded-[28%] font-mono text-xs border transition-colors '+(a?.error?'bg-red-500/30':a?.won?'bg-[#a4f2e0] text-black border-transparent':a?'text-[#d0c7ff] bg-[#b6aaf7]/10 border-[#b6aaf7]/40':'border-white/10 text-white/45 '+(busy?'animate-pulse':''))}>
              {String(i+1).padStart(2,'0')}
            </button>;
          })}
        </div>
        <p className="text-sm text-white/70 min-h-5" role="status">{selected?'Buyer '+selected.id+' · '+(selected.error?'Error':selected.won?'Seat claimed':'Conflict')+' · '+selected.ms.toFixed(2)+' ms':'Each square represents one buyer.'}</p>
        <div className="flex gap-3 flex-wrap">
          <button className="tfAction" disabled={busy} onClick={()=>run(false)}>{busy?<LoaderCircle className="animate-spin" size={17}/>:<Activity size={17}/>}Run Redis race</button>
          <button className="tfAction secondary" disabled={busy} onClick={()=>run(true)}>Run in browser</button>
        </div>
        {error&&<p className="text-[#ffc085]" role="alert">{error}</p>}
      </div>
      <div className="tfPanel">
        <h2 className="text-xl font-semibold">Run results</h2>
        <div className="grid grid-cols-2 gap-4 my-6">
          {[['Successful claims',wins.length],['Conflicts',attempts.length-wins.length-errors],['Errors',errors],['p95 latency',p95?.toFixed(2)+' ms']].map(([k,v])=><div key={k} className="border-t border-white/10 pt-4"><p className="text-xs text-white/65">{k}</p><p className="text-2xl mt-1">{result?v:'—'}</p></div>)}
        </div>
        <div className="h-28 border-b border-white/10 flex items-end gap-[2px]" aria-label="Elapsed time by submission order">
          {attempts.map(a=><button key={a.id} aria-label={'Inspect buyer '+a.id} onClick={()=>pick(a.id)} className="flex-1 rounded-t-sm" style={{height:Math.max(2,100*a.ms/max)+'%',background:a.won?'#a4f2e0':a.error?'#f88':'#aa9def'}}/>)}
        </div>
        <p className="text-xs text-white/55 mt-2">Elapsed time by submission order · ms</p>
      </div>
    </div>
    <div className="grid md:grid-cols-2 gap-6 text-sm leading-relaxed text-white/70 mt-8">
      <div><h2 className="text-white font-semibold mb-2">How the experiment works</h2>
        One API request submits shuffled Redis SET NX commands for a fresh key that expires in 30 seconds. Times start at server dispatch. Browser mode uses separate IndexedDB transactions on this device.</div>
      <div><h2 className="text-white font-semibold mb-2">What happens at checkout?</h2>
        Real seat holds use PostgreSQL row locks and a single transaction for the whole group. The separate API test sends 50 authenticated requests for one seat.
        <a className="flex items-center gap-2 text-[#a4f2e0] pt-2" href="https://github.com/Suryacodeshere/TickrFlow#test-results">See booking benchmarks <ArrowRight size={14}/></a>
      </div>
    </div>
  </>;
}
