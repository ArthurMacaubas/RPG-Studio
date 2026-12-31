import Link from 'next/link';
import { Brand } from '@/components/Brand';
import { LogoutButton } from '@/components/LogoutButton';
import { SearchButton } from '@/components/SearchButton';
import { ThemeButton } from '@/components/ThemeButton';
import styles from './Bar.module.css';

/** Barra das páginas fora de uma campanha. */
export function AppBar({ userName }: { userName?: string }) {
  return (
    <header className={styles.bar}>
      <Link href="/" className={styles.home} aria-label="RPG Studio, suas campanhas"><Brand /></Link>
      <div className={styles.links}>
        {userName && <SearchButton />}
        <Link href="/convites" className={styles.tool}>Convites</Link>
        {userName && <Link href="/conta" className={`${styles.tool} ${styles.user}`} title="Nome e senha">{userName}</Link>}
        <ThemeButton />
        {userName && <LogoutButton className={styles.tool} />}
      </div>
    </header>
  );
}
