'use client';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

type Detector = new (options: {formats:string[]}) => {detect(video:HTMLVideoElement):Promise<{rawValue:string}[]>};

export default function Admission({eventId,refresh}:{eventId:number;refresh:()=>void}) {
  const {api,getAuthHeaders} = useAuth();
  const [value,setValue] = useState('');
  const [camera,setCamera] = useState(false);
  const [pending,setPending] = useState(false);
  const [feedback,setFeedback] = useState('');
  const video = useRef<HTMLVideoElement>(null);

  useEffect(()=>{
    if (!camera) return;
    let stopped = false;
    let stream:MediaStream | undefined;
    let timer:number;
    const stop = () => stream?.getTracks().forEach(track=>track.stop());
    async function scan() {
      const Reader = (window as Window & {BarcodeDetector?:Detector}).BarcodeDetector;
      if (!Reader || !video.current) throw new Error();
      const reader = new Reader({formats:['qr_code']});
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
      if (stopped || !video.current) return stop();
      video.current.srcObject = stream;
      await video.current.play();
      async function frame() {
        if (stopped || !video.current) return;
        const [code] = await reader.detect(video.current);
        if (stopped) return;
        if (code) {
          setValue(code.rawValue);
          setCamera(false);
        } else timer=window.setTimeout(()=>frame().catch(unavailable),250);
      }
      await frame();
    }
    function unavailable() {
      if (stopped) return;
      setFeedback('Camera scanning unavailable here. Type the reference or use a USB scanner.');
      setCamera(false);
    }
    const details=video.current?.closest('details');
    const collapse=()=>{ if (!details?.open) setCamera(false); };
    details?.addEventListener('toggle',collapse);
    scan().catch(unavailable);
    return ()=>{details?.removeEventListener('toggle',collapse);stopped=true;clearTimeout(timer);stop();};
  },[camera]);

  return <div className="mt-4 space-y-3 text-sm">
    <form className="flex flex-wrap gap-2" onSubmit={async e=>{
      e.preventDefault();
      if (pending || !value.trim()) return;
      setPending(true);
      setCamera(false);
      setFeedback('');
      try {
        const url=(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/,'');
        const response=await api(url+'/api/bookings/check-in',{method:'POST',
          headers:{'Content-Type':'application/json',...getAuthHeaders()},
          body:JSON.stringify({eventId,bookingRef:value.trim()})});
        const result=await response.json();
        if (!response.ok) throw new Error(result.error);
        setFeedback('Admitted · '+result.admitted+' seat(s)');
        setValue('');
        refresh();
      } catch (err) {setFeedback(err instanceof Error ? err.message : 'Unable to verify ticket');}
      finally {setPending(false);}
    }}>
      <input required aria-label="Booking reference" placeholder="Booking reference" className="bg-white/5 border border-white/20 rounded-xl p-3 min-w-0" value={value} onChange={e=>{setValue(e.target.value);setFeedback('');}}/>
      <button type="button" className="p-3 text-[#d7f3f6]" onClick={()=>{setFeedback('');setCamera(!camera);}}>{camera?'Close':'Scan QR'}</button>
      <button className="rounded-xl bg-[#d7f3f6] text-black p-3 disabled:opacity-40" disabled={pending || !value.trim()}>Admit group</button>
    </form>
    {camera && <video muted playsInline ref={video} className="max-w-60 rounded-xl"/>}
    <p role="status">{feedback}</p>
  </div>;
}
