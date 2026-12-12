'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useInventory } from '@/context/SocketContext';
import Script from 'next/script';
import Link from 'next/link';
import {
  ArrowLeft, Calendar, MapPin, ShieldAlert, Timer,
  CheckCircle, Zap, ArrowRight, X
} from 'lucide-react';

interface Seat {
  id: number;
  row: string;
  number: number;
  category: string;
  price: number;
  status: 'AVAILABLE' | 'BOOKED';
  isLocked: boolean;
  mine: boolean;
  heldUntil: string | null;
  holdId?: string;
}

interface EventData {
  id: number;
  title: string;
  description: string;
  date: string;
  location: string;
  seats: Seat[];
  serverTime: string;
}

export default function EventBookingPage() {
  const { id } = useParams<{id:string}>();
  const router = useRouter();
  const { user, token, loading:authLoading, getAuthHeaders, logout } = useAuth();


  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selection and locking states
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);

  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(2);
  const [deadline, setDeadline] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [showMockModal, setShowMockModal] = useState(false);
  const [mockOrderDetails, setMockOrderDetails] = useState<{amount:number;bookingRef:string;razorpayOrderId:string} | null>(null);
  const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');
  const request = useRef<symbol | null>(null);
  const [offline,setOffline] = useState(false);
  const fetchEventDetails = React.useCallback(async () => {
    if (authLoading) return;
    const controller = Symbol();
    request.current = controller;
    try {
      const response = await fetch(backendUrl+'/api/events/'+id, {
        headers: token ? {Authorization:'Bearer '+token} : {},signal:AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(response.status === 401 ? 'Please sign in again.' : 'Could not load event.');
      const data: EventData = await response.json();
      if (controller !== request.current) return;
      const own = data.seats.filter(s=>s.mine);
      const remaining = own[0]?.heldUntil ? Date.parse(own[0].heldUntil)-Date.parse(data.serverTime) : 0;
      setDeadline(remaining > 0 ? Date.now()+remaining : 0);
      setTimeLeft(Math.ceil(remaining/1000));
      const available = new Set(data.seats.filter(s=>!s.isLocked && s.status==='AVAILABLE').map(s=>s.id));
      setSelectedSeatIds(prev=>own.length ? own.map(s=>s.id) : prev.filter(seat=>available.has(seat)));
      setEvent(data);
      setOffline(false);
    } catch (err) {
      if (controller !== request.current) return;
      setOffline(true);
      setError(err instanceof Error ? err.message : 'Unable to refresh seats.');
    } finally {
      if (controller === request.current) setLoading(false);
    }
  },[id,token,backendUrl,authLoading]);
  useInventory(backendUrl,id,fetchEventDetails);

  useEffect(()=>{
    const start = window.setTimeout(fetchEventDetails,0);
    return ()=>{clearTimeout(start);request.current = null;};
  },[fetchEventDetails]);

  useEffect(()=>{
    if (!event) return;
    const ends = event.seats.flatMap(s=>s.heldUntil ? [Date.parse(s.heldUntil)] : []);
    if (!ends.length) return;
    const timer = window.setTimeout(fetchEventDetails,Math.max(500,Math.min(...ends)-Date.parse(event.serverTime)+150));
    return ()=>clearTimeout(timer);
  },[event,fetchEventDetails]);

  useEffect(()=>{
    if (!deadline) return;
    const timer = window.setInterval(()=>{
      const seconds = Math.max(0,Math.ceil((deadline-Date.now())/1000));
      setTimeLeft(seconds);
      if (!seconds) {
        clearInterval(timer);
        setShowMockModal(false);
        setError('Your hold expired. Reserve seats again to continue.');
        void fetchEventDetails();
      }
    },500);
    return ()=>clearInterval(timer);
  },[deadline,fetchEventDetails]);

  const own = event?.seats.filter(s=>s.mine) ?? [];
  const holdId = own[0]?.holdId;
  const lockedSeatIds = own.map(s=>s.id);
  const isLocked = !!holdId;
  const timerActive = isLocked;

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const toggleSeatSelection = (seat: Seat) => {
    if (isLocked) return;
    if (seat.status === 'BOOKED' || (seat.isLocked && !seat.mine)) return;

    if (selectedSeatIds.length >= 10 && !selectedSeatIds.includes(seat.id)) {
      setError('Choose up to ten seats per booking.');
      return;
    }
    setSelectedSeatIds(prev =>
      prev.includes(seat.id) ? prev.filter(id => id !== seat.id) : [...prev, seat.id]
    );
  };


  async function updateHold(release:boolean) {
    if (!user) return router.push('/login?event='+id);
    setBusy(true);
    setError('');
    try {
      const response = await fetch(backendUrl+'/api/bookings/'+(release?'unlock':'lock'), {
        method:'POST', headers:{'Content-Type':'application/json',...getAuthHeaders()},
        body:JSON.stringify({eventId:id,holdId,seatIds:release?lockedSeatIds:selectedSeatIds})
      });
      if (response.status===401) return logout();
      if (!response.ok) throw new Error((await response.json()).error);
      if (release) setSelectedSeatIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update hold.');
    } finally {
      await fetchEventDetails();
      setBusy(false);
    }
  }
  const handleAcquireLocks = () => updateHold(false);
  const handleReleaseLocks = () => updateHold(true);

  const handleCheckout = async () => {
    setPaymentLoading(true);
    setError('');

    try {
      const response = await fetch(`${backendUrl}/api/bookings/order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ eventId: id, holdId, seatIds: lockedSeatIds })
      });

      const orderData = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          logout();
          return;
        }
        throw new Error(orderData.error || 'Order creation failed');
      }

      if (orderData.isMock) {
        setMockOrderDetails(orderData);
        setShowMockModal(true);
        setPaymentLoading(false);
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency,
        name: 'TickrFlow Tickets',
        description: `Order Ref: ${orderData.bookingRef}`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: user?.name,
          email: user?.email
        },
        theme: {
          color: '#0f172a'
        },
        handler: async function (res: {razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string}) {
          await verifyPayment(
            res.razorpay_order_id,
            res.razorpay_payment_id,
            res.razorpay_signature
          );
        },
        modal: {
          ondismiss: function () {
            setPaymentLoading(false);
          }
        }
      };

      const Checkout = (window as Window & {Razorpay?:new (opts:typeof options)=>{open():void}}).Razorpay;
      if (!Checkout) throw new Error('Payment service is loading. Please retry in a moment.');
      const rzp = new Checkout(options);
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. The reservation may have expired.');
      setPaymentLoading(false);
    }
  };

  const verifyPayment = async (orderId: string, paymentId: string, signature: string) => {
    setPaymentLoading(true);
    try {
      const response = await fetch(`${backendUrl}/api/bookings/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: signature
        })
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          logout();
          return;
        }
        throw new Error(data.error || 'Payment signature verification failed');
      }

      setPaymentSuccess(true);
      setDeadline(0);
      setSelectedSeatIds([]);

      setTimeout(() => {
        router.push('/');
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Contact support.');
    } finally {
      setPaymentLoading(false);
      setShowMockModal(false);
    }
  };

  const handleMockPaymentSuccess = async () => {
    if (!mockOrderDetails) return;
    const mockPaymentId = `pay_mock_${Date.now()}`;
    const mockSignature = `sig_mock_${Date.now()}`;
    await verifyPayment(mockOrderDetails.razorpayOrderId, mockPaymentId, mockSignature);
  };

  const handleMockPaymentCancel = () => {
    setShowMockModal(false);
    setPaymentLoading(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <div className="w-12 h-12 border-3 border-[#d7f3f6] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error && !event) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-5 px-4 text-center bg-black">
        <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h3 className="text-3xl font-light text-white">Event Unavailable</h3>
        <p className="text-white/60 max-w-sm font-light text-sm">{error}</p>
        <Link href="/" className="px-8 py-3 rounded-full bg-white text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all">
          Back to Events
        </Link>
      </div>
    );
  }

  if (!event) return null;

  const selectedSeats = event.seats.filter(s => selectedSeatIds.includes(s.id));
  const totalPrice = selectedSeats.reduce((sum, s) => sum + Math.round(s.price*100), 0)/100;
  const rows = new Map<string,Seat[]>();
  for (const seat of event.seats) {
    if (!rows.has(seat.row)) rows.set(seat.row,[]);
    rows.get(seat.row)!.push(seat);
  }
  function suggest() {
    let best:Seat[] = [];
    let lowest = Infinity;
    for (const row of rows.values()) {
      for (let i=0;i<=row.length-party;i++) {
        const group = row.slice(i,i+party);
        if (group.some((s,j)=>s.isLocked || s.status==='BOOKED' || s.number!==group[0].number+j)) continue;
        const price = group.reduce((sum,s)=>sum+Math.round(s.price*100),0);
        if (price < lowest) { best=group; lowest=price; }
      }
    }
    setError(best.length ? '' : 'No adjacent seats for this group. Try a smaller group.');
    setSelectedSeatIds(best.map(s=>s.id));
  }
  const closed = Date.parse(event.date) <= Date.parse(event.serverTime);

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between py-6 px-6 sm:px-12 selection:bg-[#d7f3f6] selection:text-black">
      {isLocked && <Script src="https://checkout.razorpay.com/v1/checkout.js" />}
      {/* Top Header / Back Navigation */}
      <div className="max-w-[1440px] mx-auto w-full mb-8">
        <div className="flex items-center justify-between pb-6 border-b border-white/[0.08]">
          <Link
            href="/"
            className="px-5 py-2 rounded-full border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-medium inline-flex items-center gap-2 group transition-all"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-1 transition-transform" />
            <span>All Events</span>
          </Link>

          <Link href="/" className="font-medium text-xl tracking-tighter text-white lowercase">
            tickr<span className="font-bold text-white">flow</span>
          </Link>
        </div>

        {error && (
          <div className="mt-6 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs px-5 py-3.5 rounded-2xl flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-rose-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Event Title Banner */}
        <div className="mt-8 flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6">
          <div>
            <div className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#d7f3f6] mb-2">
              Interactive 2D Seat Matrix
            </div>
            <h1 className="text-3xl sm:text-5xl font-light tracking-tight text-white">
              {event.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 mt-3 text-xs sm:text-sm text-white/60 font-light">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#b0ade9]" />
                {new Date(event.date).toLocaleString()}
              </span>
              <span className="text-white/30">•</span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#fed0ab]" />
                {event.location}
              </span>
            </div>
          </div>

          {/* Seat Status Legend - RealTicket Aesthetic */}
          <div className="flex flex-wrap gap-4 text-xs font-medium bg-white/[0.03] border border-white/10 px-5 py-3 rounded-full backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 bg-[#141418] border border-white/20 rounded-md"></span>
              <span className="text-white/70">Available</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 bg-gradient-to-r from-[#d7f3f6] to-[#b0ade9] rounded-md shadow-sm"></span>
              <span className="text-white font-semibold">Selected</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 bg-[#fed0ab] rounded-md animate-pulse"></span>
              <span className="text-[#fed0ab]">Reserved (Other)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 bg-white/5 border border-white/10 rounded-md flex items-center justify-center text-[9px] text-white/30">x</span>
              <span className="text-white/40">Booked</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Seat Grid Container */}
      <div className="max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 flex-grow">
        {/* Visual Seat Map */}
        <div className="lg:col-span-8 rounded-[40px] border border-white/10 bg-[#0c0c0f]/90 backdrop-blur-xl p-6 sm:p-10 flex flex-col items-center justify-between relative overflow-hidden">
          {closed ? <p>Sales closed</p> : !isLocked && <div className="flex flex-wrap justify-center items-center gap-3 mb-8 text-sm">
            <select aria-label="Party size" className="rounded-full p-3 bg-zinc-800" value={party} onChange={e=>setParty(Number(e.target.value))}>
              {[1,2,3,4,5,6,7,8,9,10].map(n=><option value={n} key={n}>{n} {n===1?'seat':'seats'}</option>)}
            </select>
            <button disabled={busy || offline} onClick={suggest} className="px-5 py-3 rounded-full text-black bg-[#d7f3f6] font-semibold">Find lowest-priced seats together</button>
          </div>}
          {/* Stage Arc Area */}
          <div className="w-full max-w-lg text-center pt-2 pb-6 relative mb-14">
            <div className="stage-arc w-full h-14 flex items-center justify-center">
              <span className="text-xs uppercase font-extrabold tracking-[0.3em] text-[#d7f3f6]/90 pt-1">
                STAGE
              </span>
            </div>
          </div>

          {/* Seat Grid Layout */}
          <div className="space-y-3 sm:space-y-4 w-full flex flex-col items-center-safe overflow-x-auto touch-scroll pb-6">
            {Array.from(rows).map(([rowName,rowSeats]) => {
              return (
                <div key={rowName} className="flex items-center gap-2 sm:gap-4 shrink-0">
                  <span className="w-5 sm:w-6 text-[10px] sm:text-xs font-bold text-white/40 text-center uppercase tracking-wider">{rowName}</span>

                  <div className="flex gap-1.5 sm:gap-2.5">
                    {rowSeats.map((seat) => {
                      const isSelected = selectedSeatIds.includes(seat.id);
                      const isOtherLocked = seat.isLocked && !seat.mine;
                      const isBooked = seat.status === 'BOOKED';

                      let seatColorClass = 'bg-[#141418] hover:bg-[#202026] text-white/70 border border-white/10 hover:border-[#d7f3f6]/50 hover:text-white';

                      if (isBooked) {
                        seatColorClass = 'bg-white/[0.02] border border-white/5 text-white/20 cursor-not-allowed';
                      } else if (isOtherLocked) {
                        seatColorClass = 'bg-[#fed0ab] text-black font-extrabold seat-locked-anim cursor-not-allowed border border-transparent shadow-[0_0_15px_rgba(254,208,171,0.4)]';
                      } else if (isSelected) {
                        seatColorClass = 'bg-gradient-to-r from-[#d7f3f6] to-[#b0ade9] text-black font-extrabold border-transparent shadow-[0_0_20px_rgba(215,243,246,0.6)] scale-105';
                      }

                      return (
                        <button
                          key={seat.id}
                          aria-pressed={isSelected}
                          aria-label={seat.row+seat.number+' '+seat.category+' ₹'+seat.price}
                          disabled={busy || closed || offline || isBooked || isOtherLocked || isLocked}
                          onClick={() => toggleSeatSelection(seat)}
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center cursor-pointer ${seatColorClass}`}
                          title={`${seat.category} Row ${seat.row} Seat ${seat.number} - ₹${seat.price}`}
                        >
                          {isBooked ? 'x' : seat.number}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 text-center text-xs text-white/40 font-light flex items-center gap-2">
            <Zap className="h-3.5 w-3.5 text-[#3fe5a4]" />
            <span>Select up to ten seats. Reserve them for five minutes while you pay.</span>
          </div>
        </div>

        {/* Action Panel Sidebar */}
        <div className="lg:col-span-4 rounded-[40px] border border-white/10 bg-[#0d0d11]/95 backdrop-blur-xl p-7 sm:p-8 flex flex-col justify-between h-fit space-y-6">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <h3 className="text-xl font-bold text-white tracking-tight">Order Summary</h3>
              <span className="text-[10px] uppercase font-bold tracking-widest text-[#d7f3f6] bg-[#d7f3f6]/10 px-2.5 py-1 rounded-full border border-[#d7f3f6]/20">
                Direct
              </span>
            </div>

            {/* Timer Overlay with RealTicket styling */}
            {timerActive && (
              <div className="mt-5 p-4 rounded-2xl bg-[#fed0ab]/10 border border-[#fed0ab]/30 text-[#fed0ab] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Timer className="h-5 w-5 text-[#fed0ab] animate-spin" />
                  <div>
                    <p className="text-xs font-bold leading-none">Hold Window Open</p>
                    <p className="text-[10px] text-white/60 mt-0.5">Complete within 5 mins</p>
                  </div>
                </div>
                <span className="text-xl font-mono font-bold tracking-wider">{formatTimer(timeLeft)}</span>
              </div>
            )}

            {/* Selected Seats Details */}
            <div className="mt-6 space-y-4">
              {selectedSeats.length === 0 ? (
                <div className="text-center py-10 text-white/40 text-sm font-light">
                  No seats selected yet. Choose seats from the interactive map.
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">
                    Selected Seats ({selectedSeats.length})
                  </p>

                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1 touch-scroll">
                    {selectedSeats.map(s => (
                      <div key={s.id} className="flex justify-between items-center bg-white/[0.03] p-3 rounded-2xl border border-white/5 text-sm">
                        <div>
                          <p className="font-bold text-white">Seat {s.row}{s.number}</p>
                          <p className="text-xs text-white/50">{s.category}</p>
                        </div>
                        <span className="font-bold text-[#d7f3f6]">₹{s.price}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center pt-4 border-t border-white/[0.08]">
                    <span className="text-sm text-white/60 font-medium">Total Amount</span>
                    <span className="text-2xl font-bold text-white">₹{totalPrice}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 space-y-3">
            {!isLocked ? (
              <button
                disabled={busy || offline || closed || selectedSeatIds.length === 0}
                onClick={handleAcquireLocks}
                className="w-full py-4 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#d7f3f6] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_25px_rgba(255,255,255,0.2)]"
              >
                <span>Reserve Selected Seats</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="space-y-3">
                <button
                  disabled={busy || paymentLoading || paymentSuccess || timeLeft <= 0 || offline}
                  onClick={handleCheckout}
                  className="w-full py-4 rounded-full bg-gradient-to-r from-[#3fe5a4] via-[#68c6f5] to-[#b0ade9] hover:opacity-95 text-black font-extrabold text-xs uppercase tracking-wider transition-all shadow-[0_0_30px_rgba(63,229,164,0.35)] active:scale-98 cursor-pointer flex items-center justify-center"
                >
                  {paymentLoading ? (
                    <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    'Proceed to Verified Payment'
                  )}
                </button>
                <button
                  disabled={busy || paymentLoading || paymentSuccess || timeLeft <= 0 || offline}
                  onClick={handleReleaseLocks}
                  className="w-full py-3 rounded-full border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs uppercase tracking-wider font-semibold cursor-pointer transition-all"
                >
                  Cancel Hold & Release Seats
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Sticky Floating Dock Bar (shows when seats are selected or locked) */}
        {(selectedSeatIds.length > 0 || isLocked) && (
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 p-4 bg-black/95 border-t border-white/15 backdrop-blur-2xl bottom-dock-shadow pb-safe flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] text-white/50 uppercase font-bold tracking-widest">
                {timerActive ? `Hold Open (${formatTimer(timeLeft)})` : `${selectedSeats.length} Seats Selected`}
              </p>
              <p className="text-xl font-bold text-white">₹{totalPrice}</p>
            </div>

            <div className="flex-1 max-w-[210px]">
              {!isLocked ? (
                <button
                  disabled={busy || closed || offline}
                  onClick={handleAcquireLocks}
                  className="w-full py-3 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <span>Reserve</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  disabled={busy || paymentLoading || paymentSuccess || timeLeft <= 0 || offline}
                  onClick={handleCheckout}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-[#3fe5a4] to-[#68c6f5] text-black font-extrabold text-xs uppercase tracking-wider transition-all flex items-center justify-center cursor-pointer shadow-lg"
                >
                  {paymentLoading ? (
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    'Pay Now'
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Simulated Payment Modal */}
      {showMockModal && mockOrderDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/90 backdrop-blur-2xl">
          <div className="w-full max-w-md rounded-[36px] bg-[#101014] border border-white/20 p-8 text-center space-y-6 relative overflow-hidden shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-[#3fe5a4]/10 border border-[#3fe5a4]/30 text-[#3fe5a4] flex items-center justify-center mx-auto">
              <Timer className="h-7 w-7 animate-pulse" />
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-[#3fe5a4] bg-[#3fe5a4]/10 border border-[#3fe5a4]/20 px-3 py-1 rounded-full">
                Simulator
              </span>
              <h3 className="text-2xl font-bold text-white mt-2">Checkout Simulator</h3>
              <p className="text-xs text-white/50 mt-1">Mock payment gateway for local testing</p>
            </div>

            <div className="bg-white/[0.03] rounded-2xl p-4 border border-white/10 space-y-2.5 text-left text-xs">
              <div className="flex justify-between">
                <span className="text-white/50">Order ID:</span>
                <span className="font-mono text-white truncate max-w-[200px]">{mockOrderDetails.razorpayOrderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Booking Ref:</span>
                <span className="font-semibold text-white">{mockOrderDetails.bookingRef}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Total Amount:</span>
                <span className="font-bold text-[#d7f3f6]">₹{mockOrderDetails.amount}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                disabled={paymentLoading || !timeLeft}
                onClick={handleMockPaymentSuccess}
                className="py-3 px-4 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all cursor-pointer"
              >
                Confirm Mock Pay
              </button>
              <button
                onClick={handleMockPaymentCancel}
                className="py-3 px-4 rounded-full border border-white/20 hover:bg-white/10 text-white font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <p className="text-[10px] text-white/40 leading-relaxed font-light">
              *Verifying this payment tests atomic database commits, ticket generation, and QR code creation locally.
            </p>
          </div>
        </div>
      )}

      {/* Payment Success Overlay */}
      {paymentSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/95 backdrop-blur-2xl">
          <div className="w-full max-w-sm rounded-[36px] bg-[#0e0e12] border border-[#3fe5a4]/30 p-8 text-center space-y-6 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#3fe5a4]/15 border border-[#3fe5a4]/30 text-[#3fe5a4] flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle className="h-9 w-9" />
            </div>

            <div>
              <h3 className="text-2xl font-black text-white">Booking Confirmed!</h3>
              <p className="text-xs text-white/60 mt-2 font-light leading-relaxed">
                Your group ticket is ready in My Tickets.
              </p>
            </div>

            <p className="text-xs text-[#d7f3f6] animate-pulse font-medium">
              Redirecting you to ticket passes...
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
