import type { Metadata } from 'next';
import localFont from 'next/font/local';
import '@/styles/globals.css';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmProvider';
import { CommandPalette } from '@/components/ui/CommandPalette';

const grenze = localFont({ src: '../fonts/grenze-gotisch-latin-wght-normal.woff2', weight: '100 900', variable: '--font-grenze', display: 'swap' });
const atkinson = localFont({ src: '../fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', weight: '200 800', variable: '--font-atkinson', display: 'swap' });

export const metadata: Metadata = {
  title: 'RPG Campaign Studio',
  description: 'Criação, organização e execução de campanhas de RPG.',
  icons: { icon: '/icon.svg' }
};

// Roda antes da primeira pintura: quem usa o tema claro não vê a tela escura piscar.
const APPLY_SAVED_THEME = "try{if(localStorage.getItem('rpg-studio-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${grenze.variable} ${atkinson.variable}`} data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: APPLY_SAVED_THEME }} /></head>
      <body><ToastProvider><ConfirmProvider>{children}<CommandPalette /></ConfirmProvider></ToastProvider></body>
    </html>
  );
}
