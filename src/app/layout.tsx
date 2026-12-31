import type { Metadata } from 'next';
import localFont from 'next/font/local';
import '@/styles/globals.css';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmProvider';
import { CommandPalette } from '@/components/ui/CommandPalette';

const shoulders = localFont({ src: '../fonts/big-shoulders-display-latin-800-normal.woff2', weight: '800', variable: '--font-shoulders', display: 'swap' });
const figtree = localFont({
  src: [
    { path: '../fonts/figtree-latin-500-normal.woff2', weight: '500' },
    { path: '../fonts/figtree-latin-600-normal.woff2', weight: '600' }
  ],
  variable: '--font-figtree',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'RPG Studio',
  description: 'Criação, organização e execução de campanhas de RPG.',
  icons: { icon: '/icon.svg' }
};

// Roda antes da primeira pintura: quem usa o tema claro não vê a tela escura piscar.
const APPLY_SAVED_THEME = "try{if(localStorage.getItem('rpg-studio-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${shoulders.variable} ${figtree.variable}`} data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: APPLY_SAVED_THEME }} /></head>
      <body><ToastProvider><ConfirmProvider>{children}<CommandPalette /></ConfirmProvider></ToastProvider></body>
    </html>
  );
}
