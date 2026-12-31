import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { SearchButton } from '@/components/SearchButton';
import { SessionControls } from '@/components/SessionControls';
import { ThemeButton } from '@/components/ThemeButton';
import styles from './Bar.module.css';

/** Barra das páginas fora de uma campanha. */
export function AppBar({ userName }: { userName?: string }) {
  return (
    <header className={styles.bar}>
      <Link href="/" className={styles.brand}><BrandMark /><span className={styles.brandName}>RPG Campaign Studio</span></Link>
      <div className={styles.tools}>
        {userName && <SearchButton />}
        <Link href="/convites" className={styles.tool}>Convites</Link>
        <ThemeButton />
        {userName && <SessionControls userName={userName} />}
      </div>
    </header>
  );
}
