'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

function guest(role:User['role']):User {
  return {id:-1,email:'',name:role==='ATTENDEE'?'Sample attendee':'Sample organizer',role,sample:true};
}

interface User {
  sample?:boolean;
  id: number;
  email: string;
  name: string;
  role: 'ORGANIZER' | 'ATTENDEE';
}

interface AuthContextType {
  user: User | null;
  tryRole:(role:User['role'])=>void;
  api:(url:string,init?:RequestInit)=>Promise<Response>;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithData: (token: string, user: User) => void;
  signup: (name: string, email: string, password: string, role: string) => Promise<void>;
  logout: () => void;
  getAuthHeaders: () => Record<string, string>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  tryRole:()=>{},
  api:async()=>{throw Error('Session unavailable');},
  token: null,
  loading: true,
  login: async () => {},
  loginWithData: () => {},
  signup: async () => {},
  logout: () => {},
  getAuthHeaders: () => ({}),
});

export const useAuth = () => useContext(AuthContext);

function isTokenExpired(tokenString: string): boolean {
  try {
    const parts = tokenString.split('.');
    if (parts.length !== 3) return true;
    const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    let jsonStr: string;
    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      jsonStr = decodeURIComponent(
        atob(base64Url)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } else {
      jsonStr = Buffer.from(base64Url, 'base64').toString('utf8');
    }
    const payload = JSON.parse(jsonStr);
    if (payload.exp && typeof payload.exp === 'number') {
      return Date.now() >= payload.exp * 1000 - 5000;
    }
    return false;
  } catch {
    return true;
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const hydrate = () => {
    let role;
    try {role=sessionStorage.getItem('tf-role');}catch{/* Storage is unavailable. */}
    if(role==='ATTENDEE'||role==='ORGANIZER'){
      setUser(guest(role));
      setToken(null);
      setLoading(false);
      return;
    }
    const savedToken = localStorage.getItem('tf_token');
    const savedUser = localStorage.getItem('tf_user');

    setToken(null);
    setUser(null);
    if (savedToken && savedUser) {
      if (isTokenExpired(savedToken)) {
        localStorage.removeItem('tf_token');
        localStorage.removeItem('tf_user');
      } else {
        try {
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
        } catch (err) {
          console.error('Failed to parse saved user credentials:', err);
          localStorage.removeItem('tf_token');
          localStorage.removeItem('tf_user');
        }
      }
    }
    setLoading(false);
    };
    const initial = window.setTimeout(hydrate, 0);
    window.addEventListener("storage", hydrate);
    return () => { clearTimeout(initial); window.removeEventListener("storage", hydrate); };
  }, []);

  const login = async (email: string, password: string) => {
    const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');
    const response = await fetch(`${backendUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Login failed');
    }

    localStorage.setItem('tf_token', data.token);
    localStorage.setItem('tf_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);


  };

  const signup = async (name: string, email: string, password: string, role: string) => {
    const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');
    const response = await fetch(`${backendUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Signup failed');
    }

    localStorage.setItem('tf_token', data.token);
    localStorage.setItem('tf_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);

  };

  const loginWithData = (jwtToken: string, userData: User) => {
    localStorage.setItem('tf_token', jwtToken);
    localStorage.setItem('tf_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
  };

  const role=user?.sample?user.role:null;
  const api=React.useCallback(async (url:string,init?:RequestInit)=>{
    if(role){
      const {sampleRequest}=await import('./sample');
      return sampleRequest(role,url,init);
    }
    return fetch(url,init);
  },[role]);

  function tryRole(role:User['role']){
    sessionStorage.setItem('tf-role',role);
    setToken(null);
    setUser(guest(role));
  }

  const logout = () => {
    if(user?.sample){
      sessionStorage.removeItem('tf-role');
      window.location.replace('/login');
      return;
    }
    localStorage.removeItem('tf_token');
    localStorage.removeItem('tf_user');
    setToken(null);
    setUser(null);
    router.push('/login');
  };

  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (token) {
      if (isTokenExpired(token)) {
        logout();
        return headers;
      }
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  return (
    <AuthContext.Provider value={{ api, tryRole, user, token, loading, login, loginWithData, signup, logout, getAuthHeaders }}>
      {role&&<div className="text-center text-xs py-2 text-[#bdeddf] bg-[#112522]">Demo mode · Payments simulated</div>}
      {children}
    </AuthContext.Provider>
  );
};
