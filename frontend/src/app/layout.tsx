import type { Metadata } from 'next';
import { Outfit } from 'next/font/google';

import './globals.css';
import { AuthProvider } from '@/context/AuthContext';

import SmoothScroll from '@/components/SmoothScroll';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-outfit',
});

export const metadata: Metadata = {
  title: 'TickrFlow | Live events and tickets',
  description: 'Discover upcoming shows, reserve seats together and access your tickets at the door.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${outfit.variable} font-sans bg-black text-white antialiased selection:bg-[#d7f3f6] selection:text-black`}>
        <AuthProvider>

            <SmoothScroll>
              {children}
            </SmoothScroll>

        </AuthProvider>
      </body>
    </html>
  );
}
