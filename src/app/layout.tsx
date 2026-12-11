import { AppResilienceGuard } from '@/components/portal/AppResilienceGuard';
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NalarPlay — Portal Game Simulasi & Strategi',
  description: 'Platform game simulasi bisnis dan strategi instan.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NalarPlay',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#07191C',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-dvh bg-[#07191C] text-zinc-100 antialiased selection:bg-[#64F7B8] selection:text-[#0A353B]">
        <AppResilienceGuard />
        <div className="mx-auto min-h-dvh max-w-[480px] bg-[#07191C] shadow-2xl shadow-black/80">
          {children}
        </div>
      </body>
    </html>
  );
}
