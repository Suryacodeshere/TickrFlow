'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Ticket, Mail, Lock, User, ShieldCheck, X, ArrowLeft, ArrowRight } from 'lucide-react';
import Script from 'next/script';

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ATTENDEE' | 'ORGANIZER'>('ATTENDEE');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Google Login states
  const [showGoogleMock, setShowGoogleMock] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [customGoogleName, setCustomGoogleName] = useState('');
  const [showCustomGoogleInput, setShowCustomGoogleInput] = useState(false);

  const { login, signup, loginWithData, user, loading } = useAuth();
  const router = useRouter();

  const handleGoogleLogin = async (googleEmail: string, googleName: string, googleToken = 'mock_token', isMock = true) => {
    setError('');
    setSubmitting(true);
    try {
      const rawBackendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
      const backendUrl = rawBackendUrl.trim().replace(/\/+$/, '');
      const response = await fetch(`${backendUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: googleToken, email: googleEmail, name: googleName, isMock })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Google Sign-In failed');
      }
      loginWithData(data.token, data.user);
    } catch (err: any) {
      console.error('Google login error:', err);
      setError(err.message || 'Google Login failed. Please try again.');
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setIsLogin(true);
    setError('');
    setSubmitting(true);
    try {
      await login(demoEmail, demoPassword);
    } catch (err: any) {
      setError(err.message || 'Demo Login failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const initializeGoogle = () => {
      const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      if (clientId && typeof window !== 'undefined' && (window as any).google) {
        try {
          (window as any).google.accounts.id.initialize({
            client_id: clientId,
            callback: (response: any) => {
              if (response && response.credential) {
                handleGoogleLogin('', '', response.credential, false);
              }
            }
          });
          
          (window as any).google.accounts.id.renderButton(
            document.getElementById('googleSignInDiv'),
            { theme: 'filled_black', size: 'large', width: 340, shape: 'pill' }
          );
        } catch (err) {
          console.error('Google Sign-In initialization failed:', err);
        }
      }
    };

    if (typeof window !== 'undefined' && (window as any).google) {
      initializeGoogle();
    } else if (typeof window !== 'undefined') {
      (window as any).initializeGoogle = initializeGoogle;
    }
  }, []);

  useEffect(() => {
    if (!loading && user) {
      if (user.role === 'ORGANIZER') {
        router.push('/dashboard');
      } else {
        router.push('/');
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
        await signup(name, email, password, role);
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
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
            {isLogin ? 'Sign in to access your tickets and reservations' : 'Register to unlock direct primary ticketing access'}
          </p>
        </div>

        {error && (
          <div className="mt-6 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs px-4 py-3 rounded-2xl">
            {error}
          </div>
        )}

        {/* Google Sign-In: Real GSI button (always) + mock button (dev only) */}
        <div className="mt-6 flex flex-col items-center justify-center w-full gap-2">
          <div id="googleSignInDiv" className="w-full flex justify-center"></div>
          {process.env.NODE_ENV !== 'production' && (
            <button
              type="button"
              onClick={() => setShowGoogleMock(true)}
              id="googleFallbackBtn"
              className="w-full flex items-center justify-center gap-3 py-3 border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] rounded-full text-white font-medium text-xs shadow-md transition-all cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              Continue with Google (Demo)
            </button>
          )}
        </div>

        <div className="relative flex items-center justify-center my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/[0.08]"></div>
          </div>
          <span className="relative px-3 bg-[#0d0d11] text-[10px] font-bold text-white/40 uppercase tracking-widest">
            or use credentials
          </span>
        </div>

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
                placeholder="Min 6 characters"
              />
            </div>
          </div>

          {!isLogin && (
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5">Account Role</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('ATTENDEE')}
                  className={`py-3 px-4 rounded-2xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                    role === 'ATTENDEE'
                      ? 'border-[#d7f3f6] bg-[#d7f3f6]/10 text-white'
                      : 'border-white/10 bg-white/[0.02] text-white/50 hover:bg-white/[0.05]'
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  Attendee
                </button>
                <button
                  type="button"
                  onClick={() => setRole('ORGANIZER')}
                  className={`py-3 px-4 rounded-2xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                    role === 'ORGANIZER'
                      ? 'border-[#b0ade9] bg-[#b0ade9]/10 text-white'
                      : 'border-white/10 bg-white/[0.02] text-white/50 hover:bg-white/[0.05]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Organizer
                </button>
              </div>
            </div>
          )}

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

        {/* Demo Fast Login Buttons */}
        <div className="mt-8 pt-6 border-t border-white/[0.08] space-y-2.5">
          <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest text-center">Demo Fast Fill (1-Click Login)</p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleQuickDemoLogin('attendee@tickrflow.com', 'password123')}
              className="py-2.5 px-3 rounded-full border border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08] hover:text-white text-center transition-all cursor-pointer font-medium text-[11px] disabled:opacity-50"
            >
              Sign in as Attendee
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleQuickDemoLogin('organizer@tickrflow.com', 'password123')}
              className="py-2.5 px-3 rounded-full border border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08] hover:text-white text-center transition-all cursor-pointer font-medium text-[11px] disabled:opacity-50"
            >
              Sign in as Organizer
            </button>
          </div>
        </div>

        {/* Google Mock Modal */}
        {showGoogleMock && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/90 backdrop-blur-2xl">
            <div className="w-full max-w-sm rounded-[36px] bg-[#111116] border border-white/20 p-6 space-y-5 text-center shadow-2xl relative">
              <button
                type="button"
                onClick={() => {
                  setShowGoogleMock(false);
                  setShowCustomGoogleInput(false);
                }}
                className="absolute top-4 right-4 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#3fe5a4]">Google Mock</span>
                <h3 className="text-xl font-bold text-white mt-1">Select Account</h3>
              </div>

              {!showCustomGoogleInput ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handleGoogleLogin('surya.user@gmail.com', 'Surya')}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left transition-all cursor-pointer"
                  >
                    <div className="h-8 w-8 rounded-full bg-[#b0ade9] text-black font-bold flex items-center justify-center text-xs shrink-0">
                      S
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Surya</p>
                      <p className="text-[10px] text-white/50">surya.user@gmail.com</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleGoogleLogin('sarah.demo@gmail.com', 'Sarah')}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left transition-all cursor-pointer"
                  >
                    <div className="h-8 w-8 rounded-full bg-[#fed0ab] text-black font-bold flex items-center justify-center text-xs shrink-0">
                      S
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Sarah (Demo)</p>
                      <p className="text-[10px] text-white/50">sarah.demo@gmail.com</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCustomGoogleInput(true)}
                    className="w-full py-2.5 text-center text-xs font-semibold text-[#d7f3f6] hover:underline transition-all cursor-pointer"
                  >
                    Use custom name & email &rarr;
                  </button>
                </div>
              ) : (
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customGoogleEmail) {
                      handleGoogleLogin(customGoogleEmail, customGoogleName);
                      setShowGoogleMock(false);
                      setShowCustomGoogleInput(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <input
                    type="text"
                    value={customGoogleName}
                    onChange={(e) => setCustomGoogleName(e.target.value)}
                    placeholder="Your Name"
                    className="block w-full px-3 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-xs text-white placeholder-white/30 focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={customGoogleEmail}
                    onChange={(e) => setCustomGoogleEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="block w-full px-3 py-2 border border-white/10 bg-white/[0.02] rounded-xl text-xs text-white placeholder-white/30 focus:outline-none"
                  />
                  <div className="flex gap-2 pt-2">
                    <button
                      type="submit"
                      className="py-2.5 px-4 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-[#d7f3f6] flex-grow transition-all cursor-pointer"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCustomGoogleInput(false)}
                      className="py-2.5 px-4 rounded-full border border-white/20 hover:bg-white/10 text-white font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-white/30 pb-4">
        tickrflow • high performance ticket booking platform
      </div>

      <Script 
        src="https://accounts.google.com/gsi/client" 
        strategy="afterInteractive"
        onLoad={() => {
          if (typeof window !== 'undefined' && (window as any).initializeGoogle) {
            (window as any).initializeGoogle();
          }
        }}
      />
    </div>
  );
}
