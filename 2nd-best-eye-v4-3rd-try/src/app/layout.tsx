import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'UNCANNY EYE v4.1 — Unified Rust/WASM Studio & Audit',
  description:
    'Глубокий аудит репозитория zorander08/eyesimulation, матрица отбора лучших компонентов и объединённая сборка на Rust/WASM с целью 180 FPS.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${inter.variable} ${jetbrains.variable} dark`}>
      <body className="font-sans bg-[#060709] text-[#ece8e1] antialiased selection:bg-[#d8b87c]/30 selection:text-[#f8f3ea]">
        {children}
      </body>
    </html>
  );
}
