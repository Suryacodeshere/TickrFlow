'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import Insights, {indiaDay,type Report} from '@/components/Insights';
import {cleanEvent} from '@/context/calendar';
import Admission from '@/components/Admission';
import Link from 'next/link';
import {
  Ticket, Plus, Calendar, MapPin, IndianRupee, Users,
  ChevronRight, BarChart2, X, ArrowUpRight
} from 'lucide-react';

interface Event extends Report {
  id: number;
  title: string;
  description: string;
  date: string;
  location: string;
  totalSeats: number;
  booked:number; revenue:number; admitted:number;
}

export default function DashboardPage() {
  const { api, user, loading, token, getAuthHeaders, logout } = useAuth();
  const router = useRouter();

  const [today,setToday]=useState('');
  const [events, setEvents] = useState<Event[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [error, setError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [location, setLocation] = useState('');
  const [rows, setRows] = useState('A,B,C,D');
  const [seatsPerRow, setSeatsPerRow] = useState('8');

  const [cat1Name, setCat1Name] = useState('VIP');
  const [cat1Rows, setCat1Rows] = useState('A,B');
  const [cat1Price, setCat1Price] = useState('1500');

  const [cat2Name, setCat2Name] = useState('General');
  const [cat2Rows, setCat2Rows] = useState('C,D');
  const [cat2Price, setCat2Price] = useState('800');

  const [submitting, setSubmitting] = useState(false);
  const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login');
      } else if (user.role !== 'ORGANIZER') {
        router.push('/');
      }
    }
  }, [user, loading, router]);


  const fetchOrganizerData = React.useCallback(async () => {
    if ((!token&&!user?.sample) || user?.role !== 'ORGANIZER') return;
    try {
      const response = await api(backendUrl+'/api/events/dashboard',{headers:token?{Authorization:'Bearer '+token}:{}});
      if (response.status === 401) { localStorage.removeItem('tf_token'); localStorage.removeItem('tf_user'); return window.location.replace('/login'); }
      if (!response.ok) throw new Error();
      setEvents((await response.json()).map(cleanEvent));
      setToday(indiaDay(Date.now()));
    } catch {
      setError('Could not refresh sales. Please try again.');
    } finally {
      setLoadingEvents(false);
    }
  },[api,backendUrl,token,user?.role,user?.sample]);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) void fetchOrganizerData(); };
    const start = window.setTimeout(refresh,0);
    const timer = window.setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{clearTimeout(start);clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  }, [fetchOrganizerData]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    const parsedRows = rows.split(',').map(r => r.trim().toUpperCase()).filter(Boolean);
    const parsedSeatsPerRow = parseInt(seatsPerRow, 10);

    if (parsedRows.length === 0 || isNaN(parsedSeatsPerRow) || parsedSeatsPerRow <= 0) {
      setError('Invalid rows or seats per row configuration');
      setSubmitting(false);
      return;
    }

    if (cat1Name.trim() === cat2Name.trim()) {
      setError('Choose different names for each tier.');
      setSubmitting(false);
      return;
    }
    const seatCategories = {
      [cat1Name]: {
        rows: cat1Rows.split(',').map(r => r.trim().toUpperCase()).filter(Boolean),
        price: parseFloat(cat1Price) || 0
      },
      [cat2Name]: {
        rows: cat2Rows.split(',').map(r => r.trim().toUpperCase()).filter(Boolean),
        price: parseFloat(cat2Price) || 0
      }
    };

    try {
      const response = await api(`${backendUrl}/api/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          title,
          description,
          date:new Date(date).toISOString(),
          location,
          rows: parsedRows,
          seatsPerRow: parsedSeatsPerRow,
          seatCategories
        })
      });

      if (!response.ok) {
        if (response.status === 401) {
          logout();
          return;
        }
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create event');
      }

      setShowCreateModal(false);
      setTitle('');
      setDescription('');
      setDate('');
      setLocation('');

      fetchOrganizerData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !user || user.role !== 'ORGANIZER') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <div className="w-12 h-12 border-3 border-[#d7f3f6] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  let totalRevenue = 0;
  let totalTicketsSold = 0;
  let totalCapacity = 0;

  events.forEach(ev => {
    totalTicketsSold += ev.booked;
    totalRevenue += ev.revenue;
    totalCapacity += ev.totalSeats;
  });

  const overallOccupancy = totalCapacity > 0 ? Math.round((totalTicketsSold / totalCapacity) * 100) : 0;

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between selection:bg-[#d7f3f6] selection:text-black">
      {/* RealTicket Organizer Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-white/[0.08] bg-black/80 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-12 h-20 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-1 group">
            <span className="font-medium text-2xl tracking-tighter text-white lowercase">
              tickr<span className="font-bold text-white">flow</span>
            </span>
            <span className="hidden sm:block text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full border border-[#b0ade9]/30 bg-[#b0ade9]/10 text-[#b0ade9] ml-2">
              Organizer Suite
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <button className="text-xs text-white/75" onClick={logout}>Sign Out</button>
            <Link
              href="/#events"
              className="px-5 py-2 rounded-full border border-white/20 hover:bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              <span>Events</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Dashboard Body */}
      <main className="flex-grow max-w-[1440px] mx-auto px-6 sm:px-12 py-12 w-full">
        {/* Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-white/[0.08] mb-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#d7f3f6] mb-2 inline-block">
              Total Event Control Platform
            </span>
            <h1 className="text-3xl sm:text-5xl font-light tracking-tight text-white">
              Organizer <span className="text-gradient-peach-lilac font-bold">Dashboard</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/50 mt-2 font-light">
              Track ticket sales and check in guests. Sales refresh every 30 seconds.
            </p>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-8 py-3.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.2)]"
          >
            <Plus className="h-4 w-4" />
            <span>Create event</span>
          </button>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs px-5 py-3.5 rounded-2xl mb-8">
            {error}
          </div>
        )}

        {/* RealTicket 4 Analytics Pill Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-14">
          <div className="realticket-card-1 rounded-[36px] p-7 transition-all">
            <div className="flex justify-between items-start text-white/60">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#fed0ab]">Total Revenue</span>
              <IndianRupee className="h-4 w-4 text-[#fed0ab]" />
            </div>
            <p className="text-3xl sm:text-4xl font-light text-white mt-4 tracking-tight">₹{totalRevenue.toLocaleString()}</p>
            <p className="text-[11px] text-white/40 mt-1">Gross ticket sales</p>
          </div>

          <div className="realticket-card-2 rounded-[36px] p-7 transition-all">
            <div className="flex justify-between items-start text-white/60">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#b0ade9]">Tickets sold</span>
              <Ticket className="h-4 w-4 text-[#b0ade9]" />
            </div>
            <p className="text-3xl sm:text-4xl font-light text-white mt-4 tracking-tight">{totalTicketsSold}</p>
            <p className="text-[11px] text-white/40 mt-1">Confirmed attendee passes</p>
          </div>

          <div className="realticket-card-3 rounded-[36px] p-7 transition-all">
            <div className="flex justify-between items-start text-white/60">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#d7f3f6]">Total Capacity</span>
              <Users className="h-4 w-4 text-[#d7f3f6]" />
            </div>
            <p className="text-3xl sm:text-4xl font-light text-white mt-4 tracking-tight">{totalCapacity}</p>
            <p className="text-[11px] text-white/40 mt-1">Interactive seats mapped</p>
          </div>

          <div className="realticket-card-4 rounded-[36px] p-7 transition-all">
            <div className="flex justify-between items-start text-white/60">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#68c6f5]">Overall occupancy</span>
              <BarChart2 className="h-4 w-4 text-[#68c6f5]" />
            </div>
            <p className="text-3xl sm:text-4xl font-light text-white mt-4 tracking-tight">{overallOccupancy}%</p>
            <div className="w-full bg-white/10 rounded-full h-1.5 mt-3 overflow-hidden">
              <div
                className="bg-gradient-to-r from-[#68c6f5] to-[#3fe5a4] h-1.5 rounded-full"
                style={{ width: `${overallOccupancy}%` }}
              ></div>
            </div>
          </div>
        </section>

        {events.length>0 && today && <Insights events={events} today={today}/>}
        {/* Managed Events List */}
        <section className="space-y-6">
          <div className="flex items-center justify-between pb-3">
            <h2 className="text-2xl font-bold text-white tracking-tight">Your events</h2>
            <span className="text-xs text-white/40">{events.length} Events</span>
          </div>

          {loadingEvents ? (
            <div className="space-y-4">
              {[1, 2].map(n => (
                <div key={n} className="h-28 bg-white/[0.02] rounded-[36px] border border-white/5"></div>
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="text-center py-16 rounded-[36px] border border-white/10 bg-white/[0.02]">
              <Ticket className="h-10 w-10 text-white/30 mx-auto mb-3" />
              <p className="text-white/50 text-sm">No events generated yet.</p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="text-[#d7f3f6] hover:underline text-xs mt-2 inline-block cursor-pointer font-semibold"
              >
                + Create your first event layout
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {events.map((event) => {
                const {booked,revenue,totalSeats:total} = event;
                const percent = total > 0 ? Math.round(booked / total * 100) : 0;

                return (
                  <div
                    key={event.id}
                    className="rounded-[36px] border border-white/10 bg-[#0c0c0f] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all hover:border-[#d7f3f6]/40 shadow-xl"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#3fe5a4]"></span>
                        <h3 className="text-xl font-bold text-white">{event.title}</h3>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-white/50 font-light">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#b0ade9]" />
                          {new Date(event.date).toLocaleDateString()}
                        </span>
                        <span className="text-white/30">•</span>
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#fed0ab]" />
                          {event.location}
                        </span>
                      </div>
                      <details className="mt-4"><summary className="cursor-pointer text-[#d7f3f6] text-sm">Check in tickets · {event.admitted} groups admitted</summary>
                        <Admission eventId={event.id} refresh={fetchOrganizerData}/>
                      </details>
                    </div>

                    <div className="flex flex-wrap items-center gap-8 text-sm">
                      <div>
                        <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Occupancy</p>
                        <p className="font-semibold text-white mt-0.5">{booked} / {total} ({percent}%)</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Revenue</p>
                        <p className="font-semibold text-[#3fe5a4] mt-0.5">₹{revenue.toLocaleString()}</p>
                      </div>

                      <Link
                        href={`/events/${event.id}`}
                        className="px-5 py-2.5 rounded-full bg-white text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all flex items-center gap-1.5"
                      >
                        <span>View Live Map</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Creation Modal Overlay */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/90 backdrop-blur-2xl overflow-y-auto">
          <div className="w-full max-w-xl rounded-[40px] bg-[#101015] border border-white/20 p-8 md:p-10 relative my-8 shadow-2xl">
            <button
              onClick={() => setShowCreateModal(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <span className="text-[10px] uppercase font-bold tracking-widest text-[#d7f3f6] bg-[#d7f3f6]/10 px-3 py-1 rounded-full">
              New Inventory
            </span>
            <h3 className="text-2xl font-light text-white mt-2 mb-6">Create Custom Event Layout</h3>

            <form onSubmit={handleCreateEvent} className="space-y-4 text-xs">
              {error && <p role="alert" className="text-red-300">{error}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Event Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Neon Horizon Festival"
                    className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Date & Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white focus:outline-none focus:border-[#d7f3f6]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Venue Location</label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Grand Arena, Mumbai"
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Details of the event, gate opening times, etc."
                  rows={2}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-white/[0.08]">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Rows (Letters)</label>
                  <input
                    type="text"
                    required
                    value={rows}
                    onChange={(e) => setRows(e.target.value)}
                    placeholder="A,B,C,D"
                    className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white focus:outline-none focus:border-[#d7f3f6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Seats per Row</label>
                  <input
                    type="number"
                    required
                    value={seatsPerRow}
                    onChange={(e) => setSeatsPerRow(e.target.value)}
                    placeholder="8"
                    min="1"
                    className="w-full px-3.5 py-2.5 border border-white/10 bg-white/[0.02] rounded-xl text-white focus:outline-none focus:border-[#d7f3f6]"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-white/[0.08]">
                <span className="text-[10px] font-bold uppercase text-[#fed0ab] tracking-widest">Pricing Tiers</span>

                <div className="grid grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Tier 1 Name</label>
                    <input
                      type="text"
                      value={cat1Name}
                      onChange={(e) => setCat1Name(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Rows</label>
                    <input
                      type="text"
                      value={cat1Rows}
                      onChange={(e) => setCat1Rows(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Price (₹)</label>
                    <input
                      type="number"
                      value={cat1Price}
                      onChange={(e) => setCat1Price(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Tier 2 Name</label>
                    <input
                      type="text"
                      value={cat2Name}
                      onChange={(e) => setCat2Name(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Rows</label>
                    <input
                      type="text"
                      value={cat2Rows}
                      onChange={(e) => setCat2Rows(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-white/40 uppercase">Price (₹)</label>
                    <input
                      type="number"
                      value={cat2Price}
                      onChange={(e) => setCat2Price(e.target.value)}
                      className="w-full px-2.5 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all cursor-pointer flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                  {submitting ? (
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    'Publish & Generate Grid'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-black py-8 text-center text-xs text-white/40 mt-12">
        <p>&copy; {new Date().getFullYear()} TickrFlow Total Event Control Platform.</p>
      </footer>
    </div>
  );
}
