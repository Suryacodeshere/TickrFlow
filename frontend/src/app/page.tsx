'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar, MapPin, Ticket, LogIn, LogOut, ArrowRight, ClipboardList, 
  Eye, Check, ChevronRight, Activity, X, ShieldCheck, Zap, Sparkles, Clock, Menu
} from 'lucide-react';

interface Event {
  id: number;
  title: string;
  description: string;
  date: string;
  location: string;
  totalSeats: number;
}

interface Booking {
  id: number;
  bookingRef: string;
  totalAmount: number;
  status: string;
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

// Smooth cubic bezier easing curve (Apple / Awwwards standard)
const smoothEase = [0.16, 1, 0.3, 1] as const;

export default function LandingPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [showBookingsModal, setShowBookingsModal] = useState(false);
  const [selectedQR, setSelectedQR] = useState<string | null>(null);
  const [activeControlSlide, setActiveControlSlide] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { user, logout, getAuthHeaders } = useAuth();
  const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');

  useEffect(() => {
    if (!user) {
      setShowBookingsModal(false);
      setSelectedQR(null);
    }
  }, [user]);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const response = await fetch(`${backendUrl}/api/events`);
        if (response.ok) {
          const data = await response.json();
          setEvents(Array.isArray(data) ? data : []);
        } else {
          setEvents([]);
        }
      } catch (err) {
        console.error('Failed to fetch events from backend:', err);
        setEvents([]);
      } finally {
        setLoadingEvents(false);
      }
    };
    fetchEvents();
  }, [backendUrl]);

  const fetchMyBookings = async () => {
    if (!user || user.role !== 'ATTENDEE') return;
    setLoadingBookings(true);
    try {
      const response = await fetch(`${backendUrl}/api/bookings/my-bookings`, {
        headers: getAuthHeaders(),
      });
      if (response.status === 401) {
        logout();
        return;
      }
      if (response.ok) {
        const data = await response.json();
        setBookings(data);
      }
    } catch (err) {
      console.error('Failed to fetch bookings:', err);
    } finally {
      setLoadingBookings(false);
    }
  };

  useEffect(() => {
    if (user && user.role === 'ATTENDEE') {
      fetchMyBookings();
    }
  }, [user]);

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

  // Truthful feature breakdown strictly matching the real TickrFlow codebase
  const organizerFeatures = [
    {
      title: "Direct Primary Ticketing",
      highlight: "#FED0AB",
      desc: "Fixed transparent seat pricing with zero predatory markups. Organizers configure exact tier pricing directly."
    },
    {
      title: "Interactive 2D Seating Matrix",
      highlight: "#B0ADE9",
      desc: "Instant seat selection with sub-second latency and live status synchronization across all devices via WebSockets."
    },
    {
      title: "Atomic Redis Distributed Locks",
      highlight: "#68C6F5",
      desc: "High-concurrency 5-minute seat holds with auto-releasing TTL, strictly preventing race conditions and double bookings."
    },
    {
      title: "Dynamic Scannable QR Passes",
      highlight: "#3FE5A4",
      desc: "Cryptographically verifiable base64 QR tickets generated instantly upon payment confirmation for venue check-in."
    },
    {
      title: "Real-time Concurrency & Analytics",
      highlight: "#E6DFF1",
      desc: "Live inventory heatmaps, active hold counters, and instantaneous checkout confirmation funnels."
    }
  ];

  return (
    <div className="min-h-screen bg-black text-white relative overflow-x-hidden selection:bg-[#d7f3f6] selection:text-black">
      
      {/* 1. RealTicket EXACT Top Header Navbar */}
      <motion.header 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: smoothEase }}
        className="sticky top-0 z-50 w-full bg-black/80 backdrop-blur-md border-b border-white/[0.04]"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-12 h-20 flex items-center justify-between">
          {/* Logo matching realticket typographic mark */}
          <Link href="/" className="flex items-center gap-1 group">
            <span className="font-medium text-2xl tracking-tighter text-white lowercase">
              tickr<span className="font-bold text-white">flow</span>
            </span>
          </Link>
          
          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-6 lg:gap-10 text-sm font-normal text-white">
            <a href="#overview" className="hover:opacity-75 transition-opacity">Overview</a>
            <a href="#organizers" className="hover:opacity-75 transition-opacity">Organizers</a>
            <a href="#fans" className="hover:opacity-75 transition-opacity">Fans</a>
            <a href="#events" className="hover:opacity-75 transition-opacity">Events</a>
            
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

                {user.role === 'ATTENDEE' && (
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
                  title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link 
                href="/login" 
                className="text-xs font-semibold px-5 py-2 rounded-full border border-white/25 hover:bg-white hover:text-black transition-all"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex items-center gap-3 md:hidden">
            {user?.role === 'ATTENDEE' && (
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
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: smoothEase }}
              className="md:hidden border-t border-white/10 bg-black/95 backdrop-blur-2xl overflow-hidden px-6 py-6 space-y-4"
            >
              <nav className="flex flex-col space-y-3 text-sm font-medium text-white/80">
                <a 
                  href="#overview" 
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-white py-1 transition-colors"
                >
                  Overview
                </a>
                <a 
                  href="#organizers" 
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-white py-1 transition-colors"
                >
                  Organizers
                </a>
                <a 
                  href="#fans" 
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-white py-1 transition-colors"
                >
                  Fans
                </a>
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
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>"

      {/* 2. RealTicket HERO SECTION with Fluid Motion & Parallax Curves */}
      <section className="relative w-full min-h-[90vh] flex items-center justify-center overflow-hidden py-12 lg:py-20">
        
        {/* Background Curving Ribbon SVGs (Subtle background framing with dark radial mask to prevent text overlap) */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          {/* Top Right Curved Ribbon */}
          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 0.25, x: 0 }}
            transition={{ duration: 1.4, ease: smoothEase }}
            className="absolute -top-32 right-[-80px] mix-blend-screen pointer-events-none"
          >
            <img 
              src="/realticket/desktop-top.svg" 
              alt="" 
              className="w-[780px] max-w-none" 
            />
          </motion.div>

          {/* Left Flowing Ribbon */}
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 0.20, x: 0 }}
            transition={{ duration: 1.4, ease: smoothEase }}
            className="absolute -bottom-28 -left-40 mix-blend-screen pointer-events-none filter blur-[1px]"
          >
            <img 
              src="/realticket/desktop-left.svg" 
              alt="" 
              className="w-[720px] max-w-none" 
            />
          </motion.div>

          {/* Right Flowing Ribbon */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 0.20, scale: 1 }}
            transition={{ duration: 1.4, delay: 0.2, ease: smoothEase }}
            className="absolute top-[32%] -right-24 mix-blend-screen pointer-events-none"
          >
            <img 
              src="/realticket/desktop-right.svg" 
              alt="" 
              className="w-[500px] max-w-none" 
            />
          </motion.div>

          {/* Dark Radial Mask behind text */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_45%,rgba(0,0,0,0.96)_0%,rgba(0,0,0,0.88)_40%,rgba(0,0,0,0.3)_75%,transparent_100%)] z-[1]"></div>
          
          {/* Dark bottom gradient fade */}
          <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-black to-transparent z-[2]"></div>
        </div>

        {/* Hero Content Grid (Left Headline + Right Hand Holding iPhone) */}
        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 sm:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          
          {/* Left Text Block */}
          <div className="lg:col-span-7 xl:col-span-7 text-left space-y-6">
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: smoothEase }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/10 bg-white/[0.04] backdrop-blur-sm text-xs font-mono text-[#d7f3f6]"
            >
              <span className="w-2 h-2 rounded-full bg-[#3fe5a4] animate-pulse"></span>
              <span>ZERO DOUBLE-BOOKING CONCURRENCY ENGINE</span>
            </motion.div>

            <motion.h1 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.1, ease: smoothEase }}
              className="text-5xl sm:text-6xl xl:text-[4.75rem] font-light leading-[1.05] tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]"
            >
              Giving event <br />
              organizers the <br />
              power of <br />
              <span className="text-[#d7f3f6] font-bold">smart ticketing</span>
            </motion.h1>

            {/* Contextual to TickrFlow */}
            <motion.p 
              initial={{ opacity: 0, y: 25 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.2, ease: smoothEase }}
              className="text-base sm:text-lg xl:text-xl text-white/80 font-light leading-relaxed max-w-[560px] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
            >
              TickrFlow provides zero double-bookings with sub-millisecond Redis distributed locks, dynamic 2D seat maps, and instant scannable QR passes.
            </motion.p>

            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.3, ease: smoothEase }}
              className="pt-2 flex items-center"
            >
              <motion.a 
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                href="#events" 
                className="px-9 py-4 rounded-full bg-white text-black font-semibold text-sm hover:bg-[#d7f3f6] transition-all shadow-[0_0_35px_rgba(255,255,255,0.22)] inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Explore Events</span>
                <ArrowRight className="h-4 w-4" />
              </motion.a>
            </motion.div>
          </div>

          {/* Right Image: Exact Hand with iPhone with Floating Entrance */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.94, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 1.1, delay: 0.2, ease: smoothEase }}
            className="lg:col-span-5 xl:col-span-5 flex items-center justify-center lg:justify-end relative"
          >
            <div className="relative w-full max-w-[420px] lg:max-w-[520px] animate-subtle-float">
              {/* Subtle ambient neon glow behind the phone */}
              <div className="absolute inset-0 bg-gradient-to-tr from-[#68c6f5]/25 via-[#3fe5a4]/15 to-transparent blur-3xl -z-10 rounded-full scale-90"></div>
              <img 
                src="/realticket/handWithIphone.png" 
                alt="TickrFlow RealTicket Mobile Interface" 
                className="w-full h-auto object-contain drop-shadow-[0_30px_70px_rgba(0,0,0,0.95)]"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. RealTicket SECTION: "We are eliminating the issues of traditional ticketing" */}
      <section id="overview" className="py-28 px-6 sm:px-12 max-w-[1440px] mx-auto scroll-mt-20">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: smoothEase }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <h2 className="text-4xl sm:text-6xl font-light text-white tracking-tight leading-tight">
            We are eliminating the issues <br />
            <span className="text-gradient-peach-lilac font-bold">of traditional ticketing</span>
          </h2>
        </motion.div>

        {/* RealTicket STACKED CARDS with Images & Hover Micro-Interactions */}
        <div className="space-y-8 max-w-[1280px] mx-auto">
          
          {/* Card 1: Fee Gouging */}
          <motion.div 
            initial={{ opacity: 0, y: 35 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease: smoothEase }}
            whileHover={{ scale: 1.01 }}
            className="realticket-card-1 rounded-[40px] p-8 sm:p-14 transition-all sticky top-24 z-10 shadow-2xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center min-h-[300px]">
              <div className="space-y-4 max-w-[460px]">
                <h3 className="text-3xl sm:text-5xl font-bold text-[#d7f3f6]">Fee Gouging</h3>
                <p className="text-xl sm:text-2xl font-normal text-white leading-snug">
                  90% of tickets are marked up before they ever reach event goers.
                </p>
                <p className="text-sm text-white/70 font-light pt-2">
                  TickrFlow delivers direct primary ticketing between hosts and attendees with zero predatory markup and transparent checkouts.
                </p>
              </div>
              <div className="flex justify-center md:justify-end">
                <img 
                  src="/realticket/feeGouging.png" 
                  alt="Fee Gouging illustration" 
                  className="max-h-[260px] w-auto object-contain drop-shadow-xl"
                />
              </div>
            </div>
          </motion.div>

          {/* Card 2: Snubbed Artists & Bot Scalping */}
          <motion.div 
            initial={{ opacity: 0, y: 35 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease: smoothEase }}
            whileHover={{ scale: 1.01 }}
            className="realticket-card-2 rounded-[40px] p-8 sm:p-14 transition-all sticky top-28 z-20 shadow-2xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center min-h-[300px]">
              <div className="space-y-4 max-w-[460px]">
                <h3 className="text-3xl sm:text-5xl font-bold text-[#fed0ab]">Bot Scalping</h3>
                <p className="text-xl sm:text-2xl font-normal text-white leading-snug">
                  Automated scripts hoard seats while legitimate fans are locked out.
                </p>
                <p className="text-sm text-white/70 font-light pt-2">
                  Atomic Redis distributed locks enforce 5-minute purchase windows per user session, neutralizing scalping scripts automatically.
                </p>
              </div>
              <div className="flex justify-center md:justify-end">
                <img 
                  src="/realticket/snubbedArtists.png" 
                  alt="Snubbed artists illustration" 
                  className="max-h-[260px] w-auto object-contain drop-shadow-xl"
                />
              </div>
            </div>
          </motion.div>

          {/* Card 3: Transfer Risk & Counterfeits */}
          <motion.div 
            initial={{ opacity: 0, y: 35 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease: smoothEase }}
            whileHover={{ scale: 1.01 }}
            className="realticket-card-3 rounded-[40px] p-8 sm:p-14 transition-all sticky top-32 z-30 shadow-2xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center min-h-[300px]">
              <div className="space-y-4 max-w-[460px]">
                <h3 className="text-3xl sm:text-5xl font-bold text-[#b0ade9]">Transfer Risk</h3>
                <p className="text-xl sm:text-2xl font-normal text-white leading-snug">
                  Counterfeits and fraudulent duplicates ruin the entry experience.
                </p>
                <p className="text-sm text-white/70 font-light pt-2">
                  Each confirmed pass is secured with a dynamically generated scannable QR ticket verified against the host database.
                </p>
              </div>
              <div className="flex justify-center md:justify-end">
                <img 
                  src="/realticket/transferRisk.png" 
                  alt="Transfer risk illustration" 
                  className="max-h-[260px] w-auto object-contain drop-shadow-xl"
                />
              </div>
            </div>
          </motion.div>

          {/* Card 4: Concurrency & Clunky Navigation */}
          <motion.div 
            initial={{ opacity: 0, y: 35 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease: smoothEase }}
            whileHover={{ scale: 1.01 }}
            className="realticket-card-4 rounded-[40px] p-8 sm:p-14 transition-all sticky top-36 z-40 shadow-2xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center min-h-[300px]">
              <div className="space-y-4 max-w-[460px]">
                <h3 className="text-3xl sm:text-5xl font-bold text-[#e6dff1]">Race Conditions</h3>
                <p className="text-xl sm:text-2xl font-normal text-white leading-snug">
                  High-traffic on-sales crash legacy queues and trigger double bookings.
                </p>
                <p className="text-sm text-white/70 font-light pt-2">
                  TickrFlow's distributed lock engine guarantees atomic seat acquisition with sub-millisecond execution even under heavy load.
                </p>
              </div>
              <div className="flex justify-center md:justify-end">
                <img 
                  src="/realticket/weakEventNavigation.png" 
                  alt="Concurrency and weak navigation" 
                  className="max-h-[260px] w-auto object-contain drop-shadow-xl"
                />
              </div>
            </div>
          </motion.div>

        </div>
      </section>

      {/* 4. RealTicket SECTION: "We are resetting the playing field" with Rich Visual Image & Atmosphere */}
      <section className="py-24 px-6 sm:px-12 text-center max-w-[1280px] mx-auto relative overflow-hidden">
        
        {/* Background Atmosphere & Decorative Ribbons */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <div className="absolute -top-12 -left-20 opacity-20 pointer-events-none">
            <img src="/realticket/desktop-left-2.svg" alt="" className="w-[450px]" />
          </div>
          <div className="absolute -bottom-10 -right-20 opacity-20 pointer-events-none">
            <img src="/realticket/desktop-right-2.svg" alt="" className="w-[450px]" />
          </div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-r from-[#68c6f5]/10 via-[#3fe5a4]/15 to-[#b0ade9]/10 blur-3xl rounded-full"></div>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: smoothEase }}
          className="max-w-3xl mx-auto mb-12"
        >
          <h2 className="text-4xl sm:text-6xl font-light text-white tracking-tight">
            We are resetting the <span className="text-gradient-blue-mint font-bold">playing field</span>
          </h2>
          <p className="mt-6 text-xl sm:text-3xl font-light text-white/90 leading-relaxed">
            tickrflow shifts the power to the people, where it belongs
          </p>
        </motion.div>

        {/* Visual Element: Audience Festival Group Showcase from RealTicket */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.94, y: 35 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 1, ease: smoothEase }}
          className="relative max-w-[960px] mx-auto rounded-[32px] sm:rounded-[40px] overflow-hidden border border-white/10 shadow-[0_20px_70px_rgba(0,0,0,0.8),0_0_60px_rgba(63,229,164,0.12)] group"
        >
          <img 
            src="/realticket/audienceGroup.png" 
            alt="Crowd enjoying concert festival" 
            className="w-full h-auto object-cover transform transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent flex flex-col justify-end p-6 sm:p-10 text-left">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-xs font-medium text-[#3fe5a4] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#3fe5a4]"></span>
                Live Arena Concurrency
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-xs font-medium text-white/90">
                100% Real-Time Seat Status
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-xs font-medium text-[#d7f3f6]">
                Zero Double-Bookings
              </span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 5. RealTicket SECTION: Total Event Control Platform (Organizers) */}
      <section id="organizers" className="py-24 px-6 sm:px-12 max-w-[1440px] mx-auto scroll-mt-20 relative">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: smoothEase }}
          className="mb-14 max-w-3xl"
        >
          <h2 className="text-4xl sm:text-6xl font-light text-white tracking-tight leading-tight">
            Event organizers enjoy advanced control with the tickrflow <span className="text-gradient-lilac-aqua font-bold">Total Event Control Platform</span>
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left interactive slider / selector */}
          <div className="lg:col-span-5 space-y-4">
            {organizerFeatures.map((feat, idx) => (
              <motion.button
                type="button"
                aria-expanded={activeControlSlide === idx}
                key={idx}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: smoothEase }}
                onClick={() => setActiveControlSlide(idx)}
                className={`w-full text-left p-6 rounded-2xl cursor-pointer transition-all border relative ${
                  activeControlSlide === idx
                    ? 'border-white/20 bg-white/[0.06] shadow-xl'
                    : 'border-transparent bg-transparent hover:bg-white/[0.02] text-white/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 
                    className="text-2xl font-normal text-white"
                    style={{ color: activeControlSlide === idx ? feat.highlight : undefined }}
                  >
                    {feat.title}
                  </h3>
                  {activeControlSlide === idx && (
                    <motion.span 
                      layoutId="activeFeatureDot"
                      className="w-2.5 h-2.5 rounded-full" 
                      style={{ backgroundColor: feat.highlight }}
                    />
                  )}
                </div>
                {activeControlSlide === idx && (
                  <motion.p 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.35, ease: smoothEase }}
                    className="text-sm text-white/70 font-light mt-3 leading-relaxed"
                  >
                    {feat.desc}
                  </motion.p>
                )}
              </motion.button>
            ))}
          </div>

          {/* Right Presentation Image (laptop-fold.png with Glowing Halo & Status Badges) */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 30 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 1, ease: smoothEase }}
            className="lg:col-span-7 flex flex-col items-center justify-center relative"
          >
            <div className="relative w-full max-w-[850px] flex items-center justify-center">
              {/* Ambient radial glow */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#b0ade9]/20 via-[#68c6f5]/15 to-transparent blur-3xl -z-10 rounded-full scale-90"></div>
              
              <img 
                src="/realticket/laptop-fold.png" 
                alt="TickrFlow Event Control Platform" 
                className="w-full h-auto object-contain drop-shadow-2xl"
              />

              {/* Floating Live Architecture Badges */}
              <motion.div 
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.4, ease: smoothEase }}
                className="hidden sm:flex absolute -bottom-4 left-6 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-xs text-[#3fe5a4] items-center gap-2 shadow-xl"
              >
                <Activity className="h-3.5 w-3.5 text-[#3fe5a4]" />
                <span>Socket.IO Live Sync Active</span>
              </motion.div>
              <motion.div 
                initial={{ opacity: 0, y: -15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.5, ease: smoothEase }}
                className="hidden sm:flex absolute -top-4 right-6 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-xs text-[#68c6f5] items-center gap-2 shadow-xl"
              >
                <Clock className="h-3.5 w-3.5 text-[#68c6f5]" />
                <span>Redis Lock TTL: 300s</span>
              </motion.div>
            </div>

            {user?.role === 'ORGANIZER' && (
              <div className="mt-8">
                <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                  <Link 
                    href="/dashboard" 
                    className="px-8 py-3 rounded-full bg-white text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all inline-flex items-center gap-2"
                  >
                    <span>Open Organizer Dashboard</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </motion.div>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* 6. RealTicket SECTION: 4-Pill Bento Highlights + Mobile Interface Showcase (Fans) */}
      <section id="fans" className="py-24 px-6 sm:px-12 max-w-[1440px] mx-auto scroll-mt-20">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: smoothEase }}
          className="text-center max-w-4xl mx-auto mb-16"
        >
          <h2 className="text-4xl sm:text-6xl font-light text-white tracking-tight leading-tight">
            Event goers finally enjoy an <span className="text-gradient-peach-lilac font-bold">epic experience</span> from purchase through performance
          </h2>
        </motion.div>

        {/* 4-Pill Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
          {/* Pill 1 */}
          <motion.div 
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.05, ease: smoothEase }}
            whileHover={{ scale: 1.025, y: -4 }}
            className="pill-bento-1 rounded-[36px] p-8 min-h-[260px] flex flex-col justify-between text-left transition-all"
          >
            <p className="text-xs uppercase font-bold tracking-widest text-[#fed0ab]">Guaranteed Hold</p>
            <p className="text-2xl font-normal text-white leading-snug">
              Zero duplicate bookings with 5-minute atomic Redis lock
            </p>
          </motion.div>

          {/* Pill 2 */}
          <motion.div 
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.15, ease: smoothEase }}
            whileHover={{ scale: 1.025, y: -4 }}
            className="pill-bento-2 rounded-[36px] p-8 min-h-[260px] flex flex-col justify-between text-left transition-all"
          >
            <p className="text-xs uppercase font-bold tracking-widest text-[#68c6f5]">Instant Passes</p>
            <p className="text-2xl font-normal text-white leading-snug">
              Dynamic scannable QR tickets generated automatically on checkout
            </p>
          </motion.div>

          {/* Pill 3 */}
          <motion.div 
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.25, ease: smoothEase }}
            whileHover={{ scale: 1.025, y: -4 }}
            className="pill-bento-3 rounded-[36px] p-8 min-h-[260px] flex flex-col justify-between text-left transition-all"
          >
            <p className="text-xs uppercase font-bold tracking-widest text-[#d7f3f6]">Clear Pricing</p>
            <p className="text-2xl font-normal text-white leading-snug">
              Transparent tier pricing for VIP, General, and Balcony seats
            </p>
          </motion.div>

          {/* Pill 4 */}
          <motion.div 
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.35, ease: smoothEase }}
            whileHover={{ scale: 1.025, y: -4 }}
            className="pill-bento-4 rounded-[36px] p-8 min-h-[260px] flex flex-col justify-between text-left transition-all"
          >
            <p className="text-xs uppercase font-bold tracking-widest text-[#e6dff1]">Live Sync</p>
            <p className="text-2xl font-normal text-white leading-snug">
              Sub-second seat status broadcast across all devices via WebSockets
            </p>
          </motion.div>
        </div>

        {/* Dual Phone Showcase Image */}
        <motion.div 
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.9, delay: 0.2, ease: smoothEase }}
          className="flex justify-center max-w-[850px] mx-auto"
        >
          <img 
            src="/realticket/phonesImage.png" 
            alt="TickrFlow mobile booking flow" 
            className="w-full max-w-[680px] h-auto object-contain drop-shadow-2xl"
          />
        </motion.div>
      </section>

      {/* 7. LIVE CONCERTS & EVENTS SECTION (Always scheduled on future dates!) */}
      <section id="events" className="py-24 px-6 sm:px-12 max-w-[1440px] mx-auto scroll-mt-20">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: smoothEase }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-white/10 pb-6"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#d7f3f6] mb-2 inline-block">
              Live Concurrency Booking
            </span>
            <h2 className="text-4xl sm:text-5xl font-light text-white tracking-tight">
              Featured Events & <span className="text-[#fed0ab] font-bold">Concerts</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-white/50 max-w-md font-light">
            Select any event to view the live 2D seat map. Real-time holds synchronize instantly with all connected users via WebSocket.
          </p>
        </motion.div>

        {loadingEvents ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2].map((n) => (
              <div key={n} className="h-96 rounded-[36px] bg-white/[0.02] border border-white/5 animate-pulse"></div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-20 rounded-[36px] border border-white/10 bg-white/[0.01]">
            <Ticket className="h-12 w-12 text-white/30 mx-auto mb-4" />
            <p className="text-white/60 text-lg font-light">No live events scheduled at this moment.</p>
            {user?.role === 'ORGANIZER' && (
              <Link href="/dashboard" className="text-[#d7f3f6] hover:underline text-xs font-semibold mt-3 inline-block">
                Create an event in Organizer Dashboard &rarr;
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {events.map((event, idx) => (
              <motion.div 
                key={event.id}
                initial={{ opacity: 0, y: 35 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.8, delay: idx * 0.15, ease: smoothEase }}
                whileHover={{ y: -6, borderColor: 'rgba(255,255,255,0.22)' }}
                className="group rounded-[36px] p-8 sm:p-10 border border-white/10 bg-white/[0.02] hover:bg-white/[0.04] transition-all duration-300 flex flex-col justify-between relative overflow-hidden shadow-2xl"
              >
                {/* Event glow accent */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-[#d7f3f6]/10 to-transparent blur-2xl pointer-events-none"></div>

                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className="px-3.5 py-1.5 rounded-full text-xs font-mono font-medium border border-[#3fe5a4]/30 bg-[#3fe5a4]/10 text-[#3fe5a4] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#3fe5a4]"></span>
                      ON SALE NOW
                    </span>
                    <span className="text-xs text-white/40 font-mono">
                      {event.totalSeats} SEATS TOTAL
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
                    <span className="text-[#3fe5a4] font-medium">Live 2D Map</span> &bull; Instant Lock
                  </div>

                  <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                    <Link
                      href={`/events/${event.id}`}
                      className="px-6 py-3 rounded-full bg-white text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all flex items-center gap-2 shadow-lg"
                    >
                      <span>Select Seats</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </motion.div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* 8. TECHNOLOGY & CONCURRENCY SECTION */}
      <section id="technology" className="py-24 px-6 sm:px-12 max-w-[1440px] mx-auto border-t border-white/10 scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <motion.div 
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: smoothEase }}
            className="lg:col-span-5 space-y-6"
          >
            <span className="text-xs font-mono uppercase tracking-widest text-[#3fe5a4]">
              Zero Double-Booking Guarantee
            </span>
            <h2 className="text-3xl sm:text-5xl font-light text-white tracking-tight leading-tight">
              Engineered for extreme <span className="text-[#68c6f5] font-bold">concurrency</span>
            </h2>
            <p className="text-base text-white/70 font-light leading-relaxed">
              When thousands of users hit checkout simultaneously during on-sale drops, standard relational databases face lock contention and deadlock timeouts.
            </p>
            <p className="text-sm text-white/50 font-light leading-relaxed">
              TickrFlow solves this using Redis atomic primitives (<code className="text-[#fed0ab] bg-white/5 px-2 py-0.5 rounded">SET NX EX 300</code>). When a user selects a seat, an atomic distributed lock is acquired in sub-millisecond time. If purchase completes, the seat transitions to BOOKED; if the timer expires, the lock auto-releases.
            </p>
          </motion.div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                metric: "< 1ms",
                title: "Atomic Lock Acquisition",
                desc: "In-memory Redis commands eliminate slow table scans and prevent database deadlocks.",
                color: "#3fe5a4"
              },
              {
                metric: "300s",
                title: "Auto-Release TTL",
                desc: "Abandoned carts automatically release their held seats without server cron overhead.",
                color: "#68c6f5"
              },
              {
                metric: "100%",
                title: "WebSocket Sync",
                desc: "Real-time seat holds and releases broadcast instantly to all connected viewers.",
                color: "#fed0ab"
              },
              {
                metric: "0",
                title: "Double Bookings",
                desc: "Guaranteed zero race condition overlaps even under extreme load test concurrency.",
                color: "#b0ade9"
              }
            ].map((card, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 25 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: idx * 0.1, ease: smoothEase }}
                whileHover={{ scale: 1.02, y: -3 }}
                className="p-8 rounded-3xl border border-white/10 bg-white/[0.02] transition-all"
              >
                <div className="text-3xl font-light mb-2" style={{ color: card.color }}>{card.metric}</div>
                <h4 className="text-lg font-medium text-white mb-2">{card.title}</h4>
                <p className="text-xs text-white/50 font-light leading-relaxed">{card.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. RealTicket Clean Minimalist Footer */}
      <footer className="border-t border-white/10 py-16 px-6 sm:px-12 max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2">
          <span className="font-medium text-2xl tracking-tighter text-white lowercase">
            tickr<span className="font-bold text-white">flow</span>
          </span>
          <span className="text-xs text-white/40 ml-2">&copy; {new Date().getFullYear()}</span>
        </div>

        <div className="flex items-center gap-8 text-xs text-white/60">
          <a href="#overview" className="hover:text-white transition-colors">Overview</a>
          <a href="#organizers" className="hover:text-white transition-colors">Organizers</a>
          <a href="#fans" className="hover:text-white transition-colors">Fans</a>
          <a href="#events" className="hover:text-white transition-colors">Events</a>
          <Link href="/login" className="hover:text-white transition-colors">Sign In</Link>
        </div>
      </footer>

      {/* Attendee My Tickets Modal */}
      <AnimatePresence>
        {showBookingsModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              transition={{ duration: 0.35, ease: smoothEase }}
              className="bg-[#0c0c0e] border border-white/10 rounded-[36px] max-w-2xl w-full p-8 relative max-h-[85vh] flex flex-col shadow-2xl"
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
                {loadingBookings ? (
                  <div className="text-center py-12">
                    <div className="w-8 h-8 border-2 border-[#d7f3f6] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-xs text-white/50">Retrieving tickets...</p>
                  </div>
                ) : bookings.length === 0 ? (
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
                      className="p-5 rounded-2xl border border-white/10 bg-white/[0.03] flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-xs font-semibold ${
                            booking.status === 'CONFIRMED' ? 'text-[#3fe5a4]' :
                            booking.status === 'PENDING' ? 'text-amber-400' : 'text-red-400'
                          }`}>
                            {booking.bookingRef}
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold ${
                            booking.status === 'CONFIRMED' ? 'bg-[#3fe5a4]/10 text-[#3fe5a4] border border-[#3fe5a4]/20' :
                            booking.status === 'PENDING' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                            'bg-red-500/10 text-red-400 border border-red-500/20'
                          }`}>
                            {booking.status}
                          </span>
                        </div>
                        <h4 className="text-base font-normal text-white">{booking.event?.title}</h4>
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
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Code Presentation Modal */}
      <AnimatePresence>
        {selectedQR && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-2xl flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ duration: 0.3, ease: smoothEase }}
              className="bg-[#0e0e11] border border-white/15 rounded-[36px] max-w-sm w-full p-8 text-center relative shadow-2xl"
            >
              <button 
                onClick={() => setSelectedQR(null)}
                className="absolute top-6 right-6 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="text-xl font-normal text-white mb-1">Scannable Entry Pass</h3>
              <p className="text-xs text-white/50 mb-6">Present this dynamic pass at venue gate</p>

              <div className="bg-white p-4 rounded-3xl inline-block shadow-2xl mb-6">
                <img src={selectedQR} alt="Ticket QR Pass" className="w-56 h-56 mx-auto" />
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-[#3fe5a4]">
                <ShieldCheck className="h-4 w-4" />
                <span>Cryptographically Verified Pass</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
