'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, Lock, User, ArrowLeft, ArrowRight } from 'lucide-react';
import Script from 'next/script';

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { tryRole, login, signup, loginWithData, user, loading } = useAuth();
  const router = useRouter();

  const handleGoogleLogin = async (googleToken: string) => {
    setError('');
    setSubmitting(true);
    try {
      const rawBackendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
      const backendUrl = rawBackendUrl.trim().replace(/\/+$/, '');
      const response = await fetch(`${backendUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: googleToken })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Google Sign-In failed');
      }
      loginWithData(data.token, data.user);
    } catch (err) {
      console.error('Google login error:', err);
      setError(err instanceof Error ? err.message : 'Google Login failed. Please try again.');
      setSubmitting(false);
    }
  };

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const initializeGoogle = () => {
    const target = document.getElementById('googleSignInDiv');
    const google = (window as Window & {google?: {accounts:{id:{
      initialize(options:{client_id:string;callback:(r:{credential:string})=>void}):void;
      renderButton(target:HTMLElement,options:Record<string,string>):void;
    }}}}).google;
    if (!clientId || !google || !target) return;
    google.accounts.id.initialize({client_id:clientId,callback:r=>void handleGoogleLogin(r.credential)});
    google.accounts.id.renderButton(target,{theme:'filled_black',size:'large',shape:'pill'});
  };


  useEffect(() => {
    if (!loading && user) {
      if (user.role === 'ORGANIZER') {
        router.replace('/dashboard');
      } else {
        const eventId = new URLSearchParams(window.location.search).get('event');
        router.replace(eventId && /^\d+$/.test(eventId) && (!user.sample||['3','4','5','6'].includes(eventId)) ? '/events/'+eventId : user.sample?'/#events':'/');
      }
    }
  }, [user, loading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(name, email, password, 'ATTENDEE');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <div className="w-12 h-12 border-3 border-[#d7f3f6] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between p-6 sm:p-12 selection:bg-[#d7f3f6] selection:text-black">
      {/* Top Bar */}
      <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between py-2">
        <Link
          href="/"
          className="px-5 py-2 rounded-full border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-medium inline-flex items-center gap-2 group transition-all"
        >
          <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-1 transition-transform" />
          <span>Back to Home</span>
        </Link>

        <Link href="/" className="font-medium text-xl tracking-tighter lowercase text-white">
          tickr<span className="font-bold text-white">flow</span>
        </Link>
      </div>

      {/* Main Login Card */}
      <div className="w-full max-w-md mx-auto my-12 rounded-[40px] border border-white/10 bg-[#0d0d11]/95 backdrop-blur-2xl p-8 sm:p-12 shadow-2xl relative overflow-hidden">
        <div className="text-center">
          <div className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#d7f3f6] mb-2">
            TickrFlow Access
          </div>
          <h2 className="text-3xl sm:text-4xl font-light tracking-tight text-white">
            {isLogin ? 'Welcome back' : 'Create account'}
          </h2>
          <p className="mt-2 text-xs text-white/50 font-light">
            {isLogin ? 'Sign in to access your tickets and reservations' : 'Create an account to book tickets'}
          </p>
        </div>

        {isLogin&&<div className="mt-6 border-y border-white/10 py-5">
          <p className="text-center text-sm mb-3 text-white/70">Try a demo without an account</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {(['ATTENDEE','ORGANIZER'] as const).map(role=><button key={role} type="button" className="mapChip" disabled={submitting} onClick={()=>{
              try {tryRole(role);}catch{setError('Enable session storage to try the demo.');}
            }}>Log in as {role==='ATTENDEE'?'attendee':'organizer'}</button>)}
          </div>
        </div>}
        {error && (
          <div className="mt-6 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs px-4 py-3 rounded-2xl">
            {error}
          </div>
        )}


        {clientId && <div className="flex justify-center my-6" id="googleSignInDiv">
          <Script src="https://accounts.google.com/gsi/client" onReady={initializeGoogle}/>
        </div>}

        <form className="space-y-4" onSubmit={handleSubmit}>
          {!isLogin && (
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5" htmlFor="name">Full Name</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-white/30">
                  <User className="h-4 w-4" />
                </div>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="block w-full pl-10 pr-4 py-3 border border-white/10 bg-white/[0.02] rounded-2xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6] text-xs transition-all"
                  placeholder="e.g. Alex Morgan"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5" htmlFor="email">Email address</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-white/30">
                <Mail className="h-4 w-4" />
              </div>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full pl-10 pr-4 py-3 border border-white/10 bg-white/[0.02] rounded-2xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6] text-xs transition-all"
                placeholder="you@domain.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5" htmlFor="password">Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-white/30">
                <Lock className="h-4 w-4" />
              </div>
              <input
                id="password"
                name="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="block w-full pl-10 pr-4 py-3 border border-white/10 bg-white/[0.02] rounded-2xl text-white placeholder-white/30 focus:outline-none focus:border-[#d7f3f6] text-xs transition-all"
                minLength={isLogin ? 1 : 10} autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder={isLogin ? 'Enter password' : 'At least 10 characters'}
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] transition-all cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,255,255,0.2)]"
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
              ) : isLogin ? (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="text-center mt-6">
          <button
            type="button"
            onClick={() => setIsLogin(!isLogin)}
            className="text-xs text-white/60 hover:text-white transition-colors cursor-pointer"
          >
            {isLogin ? "Don't have an account? Sign up" : 'Already registered? Sign in'}
          </button>
        </div>


      </div>
    </div>
  );
}
