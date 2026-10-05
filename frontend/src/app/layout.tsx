import type { Metadata } from 'next';
import { Outfit } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import SmoothScroll from '@/components/SmoothScroll';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-outfit',
});

export const metadata: Metadata = {
  title: 'TickrFlow • Giving event organizers the power of smart ticketing',
  description: 'Giving event organizers the power of smart ticketing with real-time seat locking, dynamic QR passes, and zero double-bookings.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${outfit.variable} font-sans bg-black text-white antialiased selection:bg-[#d7f3f6] selection:text-black`}>
        {/* Lazy load Razorpay script for payment flow */}
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
        <AuthProvider>
          <SocketProvider>
            <SmoothScroll>
              {children}
            </SmoothScroll>
          </SocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
