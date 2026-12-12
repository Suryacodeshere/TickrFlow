'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import Story from '@/components/Story';
import {cleanEvent} from '@/context/calendar';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  Calendar, MapPin, Ticket, LogOut, ArrowRight, ClipboardList,
  Eye, X, ShieldCheck, Menu
} from 'lucide-react';

const SampleQR=dynamic(()=>import('qrcode.react').then(module=>module.QRCodeCanvas),{ssr:false});

interface Event {
  id: number;
  title: string;
  description: string;
  date: string;
  location: string;
  totalSeats: number; remaining:number;
}

interface Booking {
  id: number;
  bookingRef: string;
  totalAmount: number;
  status: string;
  checkedInAt:string|null;
  qrCode: string | null;
  createdAt: string;
  event: {
    title: string;
    date: string;
    location: string;
  };
  seats: Array<{
    seat: {
      row: string;
      number: number;
      category: string;
    };
  }>;
}


export default function LandingPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [showBookingsModal, setShowBookingsModal] = useState(false);
  const [selectedQR, setSelectedQR] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { api, loading, user, logout, getAuthHeaders } = useAuth();
  const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');


  const [search,setSearch] = useState('');
  const [day,setDay] = useState('');
  const [failed,setFailed] = useState(false);
  const [more,setMore] = useState(false);
  const [ticketError,setTicketError] = useState('');
  const filtered = events.filter(event=>{
    const date = new Date(event.date);
    const local = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    return (!day || day === local) && (event.title+' '+event.location).toLowerCase().includes(search.trim().toLowerCase());
  });

  useEffect(() => {
    if(loading)return;
    let current=true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),60000);
    api(backendUrl+'/api/events',{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error();
      const data=await response.json();
      if(current){
        setFailed(false);
        setEvents(data.map(cleanEvent));
      }
    }).catch(()=>{if(current)setFailed(true);}).finally(()=>{
      clearTimeout(timer);
      if(current)setLoadingEvents(false);
    });
    return ()=>{current=false;clearTimeout(timer);controller.abort();};
  }, [api,backendUrl,loading]);

  const fetchMyBookings = async (before?:number) => {
    if (!user) return;
    setTicketError('');
    if (!before) setBookings([]);
    setLoadingBookings(true);
    try {
      const response = await api(`${backendUrl}/api/bookings/my-bookings${before ? "?before="+before : ""}`, {
        headers: getAuthHeaders(),
      });
      if (response.status === 401) {
        logout();
        return;
      }
      if (response.ok) {
        const data = await response.json();
        setBookings(prev=>before ? [...prev,...data] : data);
        setMore(data.length===20);
      } else setTicketError('Could not load tickets. Please try again.');
    } catch (err) {
      setTicketError('Could not load tickets. Please try again.');
      console.error(err);
    } finally {
      setLoadingBookings(false);
    }
  };

  const formatDate = (dateString: string) => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  return (
    <div className="min-h-screen bg-black text-white relative overflow-x-clip selection:bg-[#d7f3f6] selection:text-black">


      <header className="sticky top-0 z-50 w-full bg-black/95 border-b border-white/[0.04]"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-12 h-20 flex items-center justify-between">

          <Link href="/" className="flex items-center gap-1 group">
            <span className="font-medium text-2xl tracking-tighter text-white lowercase">
              tickr<span className="font-bold text-white">flow</span>
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-6 xl:gap-10 text-sm font-normal text-white">
            <a href="#events" className="hover:text-[#d7f3f6]">Events</a>
            <a href="#organizers" className="hover:text-[#d7f3f6]">Organizers</a>
            <a href="#fans" className="hover:text-[#d7f3f6]">Fans</a>

            {/* User authentication & controls */}
            {user ? (
              <div className="flex items-center gap-3 pl-4 border-l border-white/20">
                {user.role === 'ORGANIZER' && (
                  <Link
                    href="/dashboard"
                    className="text-xs font-semibold px-4 py-2 rounded-full border border-white/20 hover:bg-white/10 text-white transition-all"
                  >
                    Dashboard
                  </Link>
                )}

                {user && (
                  <button
                    onClick={() => { setShowBookingsModal(true); fetchMyBookings(); }}
                    className="text-xs font-semibold px-4 py-2 rounded-full border border-white/20 hover:bg-white/10 text-white flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <ClipboardList className="h-3.5 w-3.5 text-[#d7f3f6]" />
                    <span>My Tickets</span>
                  </button>
                )}

                <button
                  onClick={logout}
                  className="text-xs text-white/60 hover:text-white transition-colors cursor-pointer"
                  aria-label="Sign Out" title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="text-xs font-semibold px-5 py-2 rounded-full bg-white text-black hover:bg-[#d7f3f6] transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex items-center gap-3 lg:hidden">
            {!user&&!loading&&<Link className="mapChip" href="/login">Sign In</Link>}
            {user && (
              <button
                onClick={() => { setShowBookingsModal(true); fetchMyBookings(); }}
                className="text-xs font-semibold px-3 py-1.5 rounded-full border border-white/20 bg-white/5 text-white flex items-center gap-1 cursor-pointer"
              >
                <ClipboardList className="h-3.5 w-3.5 text-[#d7f3f6]" />
                <span>Tickets</span>
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-full border border-white/15 bg-white/5 text-white/80 hover:text-white focus:outline-none cursor-pointer"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Menu Drawer */}
          {mobileMenuOpen && (
            <div
              className="panelIn lg:hidden absolute top-full w-full border-t border-white/10 bg-black/95  overflow-hidden px-6 py-6 space-y-4"
            >
              <nav className="flex flex-col space-y-3 text-sm font-medium text-white/80">
                <a href="#organizers" onClick={()=>setMobileMenuOpen(false)}>Organizers</a>
                <a href="#fans" onClick={()=>setMobileMenuOpen(false)}>Fans</a>
                <a
                  href="#events"
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-white py-1 transition-colors"
                >
                  Live Events
                </a>
              </nav>

              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                {user ? (
                  <div className="flex items-center justify-between w-full">
                    <div className="text-xs">
                      <p className="font-semibold text-white">{user.name}</p>
                      <p className="text-white/40 text-[10px]">{user.role}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {user.role === 'ORGANIZER' && (
                        <Link
                          href="/dashboard"
                          onClick={() => setMobileMenuOpen(false)}
                          className="text-xs font-semibold px-4 py-2 rounded-full border border-white/20 bg-white/10 text-white"
                        >
                          Dashboard
                        </Link>
                      )}
                      <button
                        onClick={() => { logout(); setMobileMenuOpen(false); }}
                        className="text-xs text-white/60 hover:text-white flex items-center gap-1 py-1"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full text-center text-xs font-semibold py-3 rounded-full border border-white/25 bg-white text-black"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          )}
      </header>


      <section className="homeHero">
        <div className="relative max-w-[1440px] mx-auto px-6 sm:px-12 grid lg:grid-cols-[1.25fr_1fr] items-center gap-6">
          <div className="heroCopy space-y-6">
            <p className="tfKicker flex items-center gap-3"><span className="w-2 h-2 bg-[#71e7c9] rounded-full"/>Live events · Reserved seating</p>
            <h1 className="text-[clamp(3rem,6vw,5.8rem)] leading-[1.02] tracking-[-.055em] font-light">
              Find your next <br/><strong className="text-gradient-lilac-aqua">live show.</strong>
            </h1>
            <p className="text-lg sm:text-xl text-white/75 max-w-md font-light">Discover shows near you, choose seats together and get one QR ticket for your group.</p>
            <a href="#events" className="tfAction">Explore events <ArrowRight size={17}/></a>
          </div>
          <Image width={2664} height={3563} preload sizes="(max-width: 1023px) 280px, 480px"
            src="/realticket/handWithIphone.png" alt="A concert ticket on a phone"
            className="w-full h-auto max-w-[280px] lg:max-w-[480px] justify-self-center"/>
        </div>
      </section>

      <section id="events" aria-busy={loadingEvents} className="py-14 px-6 sm:px-12 max-w-[1440px] mx-auto scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-white/10 pb-6"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#d7f3f6] mb-2 inline-block">
              Upcoming shows
            </span>
            <h2 className="text-4xl sm:text-5xl font-light text-white tracking-tight">
              Featured Events & <span className="text-[#fed0ab] font-bold">Concerts</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-white/50 max-w-md font-light">
            Explore the venue map or let us find the lowest-priced seats together for your group.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-8">
          <input type="search" aria-label="Search events" className="flex-1 min-w-48 rounded-2xl border border-white/20 bg-white/5 px-5 py-4" placeholder="Search artists, venues or cities" value={search} onChange={e=>setSearch(e.target.value)}/>
          <input type="date" aria-label="Event date" className="rounded-2xl border border-white/20 bg-white/5 px-5 py-4 [color-scheme:dark]" value={day} onChange={e=>setDay(e.target.value)}/>
          {(search || day) && <button className="px-4 text-sm text-[#d7f3f6]" onClick={()=>{setSearch('');setDay('');}}>Clear filters</button>}
        </div>
        {failed ? <p role="alert">The live calendar is unavailable. <button className="underline" onClick={()=>window.location.reload()}>Try again</button>.</p> : loadingEvents ? (
          <div role="status" className="h-96 flex items-center justify-center gap-3 text-sm text-white/70">
            <span aria-hidden="true" className="size-5 border-2 border-[#d7f3f6] border-t-transparent rounded-full animate-spin"/>
            Loading shows…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 rounded-[36px] border border-white/10 bg-white/[0.01]">
            <Ticket className="h-12 w-12 text-white/30 mx-auto mb-4" />
            <p className="text-white/60 text-lg font-light">{events.length ? 'No matching events. Try a different city or date.' : 'No upcoming events yet.'}</p>
            {user?.role === 'ORGANIZER' && (
              <Link href="/dashboard" className="text-[#d7f3f6] hover:underline text-xs font-semibold mt-3 inline-block">
                Create an event in Organizer Dashboard &rarr;
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {filtered.map((event) => (
              <div
                key={event.id}
                className="group rounded-[36px] p-8 sm:p-10 border border-white/10 bg-white/[0.02] hover:bg-white/[0.04] transition-colors duration-200 flex flex-col justify-between relative overflow-hidden shadow-2xl"
              >
                {/* Event glow accent */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(ellipse_at_top_right,#d7f3f614,transparent_70%)] pointer-events-none"></div>

                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className="px-3.5 py-1.5 rounded-full text-xs font-mono font-medium border border-[#3fe5a4]/30 bg-[#3fe5a4]/10 text-[#3fe5a4] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#3fe5a4]"></span>
                      {event.remaining ? 'ON SALE' : 'SOLD OUT'}
                    </span>
                    <span className="text-xs text-white/40 font-mono">
                      {event.remaining} LEFT
                    </span>
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-normal text-white group-hover:text-[#d7f3f6] transition-colors leading-tight mb-4">
                    {event.title}
                  </h3>

                  <p className="text-sm text-white/60 font-light leading-relaxed mb-6">
                    {event.description}
                  </p>

                  <div className="space-y-2.5 pt-2 text-xs text-white/70 border-t border-white/5">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#fed0ab]" />
                      <span>{formatDate(event.date)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#68c6f5]" />
                      <span>{event.location}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-white/10 flex items-center justify-between">
                  <div className="text-xs text-white/50">
                    <span className="text-[#3fe5a4] font-medium">Reserved seating</span>
                  </div>

                  <div>
                    <Link
                      href={`/events/${event.id}`}
                      className="px-6 py-3 rounded-full bg-white text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all flex items-center gap-2 shadow-lg"
                    >
                      <span>{event.remaining ? 'Select seats' : 'View map'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>


      <Story organizer={user?.role==='ORGANIZER'} signedIn={!!user}/>
      <footer className="border-t border-white/10 py-16 px-6 sm:px-12 max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2">
          <span className="font-medium text-2xl tracking-tighter text-white lowercase">
            tickr<span className="font-bold text-white">flow</span>
          </span>
          <span className="text-xs text-white/40 ml-2">&copy; {new Date().getFullYear()}</span>
        </div>

        <div className="flex flex-wrap justify-center items-center gap-4 sm:gap-8 text-xs text-white/60">
            <a href="#events" className="hover:text-[#d7f3f6]">Events</a>
            <a href="#organizers" className="hover:text-[#d7f3f6]">Organizers</a>
            <a href="#fans" className="hover:text-[#d7f3f6]">Fans</a>
        </div>
      </footer>

      {/* Attendee My Tickets Modal */}
        {user && showBookingsModal && (
          <div
            className="fixed inset-0 z-50 bg-black/85  flex items-center justify-center p-4"
          >
            <div
              className="panelIn bg-[#0c0c0e] border border-white/10 rounded-[36px] max-w-2xl w-full p-8 relative max-h-[85vh] flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between pb-6 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#d7f3f6]/10 flex items-center justify-center">
                    <ClipboardList className="h-5 w-5 text-[#d7f3f6]" />
                  </div>
                  <div>
                    <h3 className="text-xl font-medium text-white">My Tickets</h3>
                    <p className="text-xs text-white/50">Your scannable entry passes & booking history</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowBookingsModal(false);
                    setSelectedQR(null);
                  }}
                  className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-all cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto py-6 space-y-4 flex-1">
                {ticketError && <p role="alert" className="text-red-300">{ticketError}</p>}
                {loadingBookings ? (
                  <div className="text-center py-12">
                    <div className="w-8 h-8 border-2 border-[#d7f3f6] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-xs text-white/50">Retrieving tickets...</p>
                  </div>
                ) : ticketError ? null : bookings.length === 0 ? (
                  <div className="text-center py-16">
                    <Ticket className="h-10 w-10 text-white/20 mx-auto mb-3" />
                    <p className="text-white/60 text-sm font-light">You have no bookings yet.</p>
                    <a
                      href="#events"
                      onClick={() => setShowBookingsModal(false)}
                      className="mt-4 inline-block text-xs font-semibold text-[#d7f3f6] hover:underline"
                    >
                      Browse events and book seats &rarr;
                    </a>
                  </div>
                ) : (
                  bookings.map((booking) => (
                    <div
                      key={booking.id}
                      className="p-5 rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-xs font-semibold ${
                            booking.status === 'CONFIRMED' ? 'text-[#3fe5a4]' :
                            booking.status === 'PENDING' ? 'text-amber-400' : 'text-red-400'
                          }`}>
                            <span className="break-all">{booking.bookingRef}</span>
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold ${
                            booking.status === 'CONFIRMED' ? 'bg-[#3fe5a4]/10 text-[#3fe5a4] border border-[#3fe5a4]/20' :
                            booking.status === 'PENDING' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                            'bg-red-500/10 text-red-400 border border-red-500/20'
                          }`}>
                            {booking.checkedInAt ? 'ADMITTED' : booking.status}
                          </span>
                        </div>
                        <h4 className="text-base font-normal text-white">{booking.event&&cleanEvent(booking.event).title}</h4>
                        <p className="text-xs text-white/70">{formatDate(booking.event.date)} · {booking.event.location}</p>
                        <p className="text-xs text-white/50">
                          {booking.seats?.map(s => s.seat ? `${s.seat.row}${s.seat.number}` : '').filter(Boolean).join(', ') || 'General Admission'} &bull; ₹{booking.totalAmount}
                        </p>
                      </div>

                      {booking.qrCode && (
                        <button
                          onClick={() => setSelectedQR(booking.qrCode)}
                          className="px-4 py-2 rounded-full border border-white/20 hover:bg-white/10 text-xs font-medium text-white flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#d7f3f6]" />
                          <span>View QR</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
                {more && !loadingBookings && bookings.length>0 && <button className="text-sm p-3" onClick={()=>fetchMyBookings(bookings.at(-1)?.id)}>Load older bookings</button>}
              </div>
            </div>
          </div>
        )}

      {/* QR Code Presentation Modal */}
        {user && selectedQR && (
          <div
            className="fixed inset-0 z-50 bg-black/90  flex items-center justify-center p-4"
          >
            <div
              className="panelIn bg-[#0e0e11] border border-white/15 rounded-[36px] max-w-sm w-full p-8 text-center relative shadow-2xl"
            >
              <button
                aria-label="Close QR" onClick={() => setSelectedQR(null)}
                className="absolute top-6 right-6 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="text-xl font-normal text-white mb-1">Scannable Entry Pass</h3>
              <p className="text-xs text-white/50 mb-6">{user.sample?'Demo pass · No venue entry':'Present this pass at the venue gate'}</p>

              <div className="bg-white p-4 rounded-3xl inline-block shadow-2xl mb-6">
                {user.sample?<div>
                  <SampleQR value={selectedQR} size={224} marginSize={4} title="Sample ticket QR"/>
                  <button className="text-black underline mt-3" onClick={event=>{
                    const canvas=event.currentTarget.parentElement?.querySelector('canvas');
                    if(!canvas)return;
                    const link=document.createElement('a');
                    link.download='TickrFlow-sample.png';
                    link.href=canvas.toDataURL();
                    link.click();
                  }}>Download QR ticket</button>
                </div>:<>
                <Image unoptimized width={224} height={224} src={selectedQR} alt="Ticket QR Pass" className="w-56 h-56 mx-auto" />
                <a download="TickrFlow-ticket.png" className="inline-block text-black underline mt-3" href={selectedQR}>Download QR ticket</a>
                </>}
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-[#3fe5a4]">
                <ShieldCheck className="h-4 w-4" />
                <span>Single entry for your group</span>
              </div>
            </div>
          </div>
        )}

    </div>
  );
}
