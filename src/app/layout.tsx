import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NalarPlay — Portal Game Simulasi & Strategi',
  description: 'Kumpulan game simulasi bisnis dan strategi ringan langsung dari browser HP tanpa instalasi.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#0A353B',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="bg-[#030D0F] text-zinc-100 antialiased selection:bg-[#64F7B8]/30">
        <div className="mx-auto min-h-dvh max-w-[480px] bg-[#07191C] shadow-2xl shadow-black ring-1 ring-[#13464E]/60">
          {children}
        </div>
      </body>
    </html>
  );
}
