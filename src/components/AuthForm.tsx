'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { authApi } from '@/lib/api';
import { COVER_ARTS } from '@/lib/cover';
import { withNext } from '@/lib/safeNextPath';
import { Brand } from '@/components/Brand';
import styles from './AuthForm.module.css';

type Mode = 'login' | 'register';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Entrada: seis mundos no escuro e uma lanterna que segue o cursor. */
export function AuthForm({ mode: initialMode, next }: { mode: Mode; next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  // Quem chega de um convite ou do cadastro já sabe o que quer: o formulário vem aberto.
  const [open, setOpen] = useState(initialMode === 'register' || next !== '/');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [entering, setEntering] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const isRegister = mode === 'register';

  function show(nextMode: Mode) {
    setMode(nextMode);
    setOpen(true);
    setError(null);
    window.history.replaceState(null, '', withNext(nextMode === 'login' ? '/login' : '/registro', next));
    requestAnimationFrame(() => firstField.current?.focus({ preventScroll: true }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) await authApi.register({ name, email, password });
      else await authApi.login({ email, password });
      setEntering(true);
      router.push(next as never);
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : 'Não foi possível entrar. Tente de novo.');
      setSubmitting(false);
    }
  }

  return (
    <main className={`cinema ${styles.page} ${open ? styles.open : ''}`}>
      <Worlds />
      <div className={styles.top}>
        <Brand signed />
        {!open && <button type="button" onClick={() => show('register')}>Criar conta</button>}
      </div>
      <div className={styles.hero}>
        <h1>Toda campanha começa no escuro.</h1>
        <p>Crie mundos, esconda segredos e acenda cada pista na hora certa.</p>
        {!open && <button ref={openButton} type="button" className="cinema-button" onClick={() => show('login')}>Entrar na minha mesa</button>}
      </div>
      {open && (
        <form className={styles.form} onSubmit={submit} aria-labelledby="form-title">
          <h2 id="form-title">{isRegister ? 'Criar conta' : 'Entrar'}</h2>
          {isRegister && <label>Nome<input ref={isRegister ? firstField : undefined} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required minLength={2} maxLength={80} /></label>}
          <label>E-mail<input ref={isRegister ? undefined : firstField} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
          <label>Senha<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 8 : 1} aria-describedby={isRegister ? 'password-hint' : undefined} /></label>
          {isRegister && <small id="password-hint">Pelo menos 8 caracteres.</small>}
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button type="submit" className="cinema-button" disabled={submitting}>{submitting ? 'Abrindo' : isRegister ? 'Criar conta' : 'Entrar'}</button>
          <p className={styles.switcher}>
            {isRegister ? 'Já tem conta?' : 'Primeira vez aqui?'}{' '}
            <Link href={withNext(isRegister ? '/login' : '/registro', next) as never} onClick={(event) => { event.preventDefault(); show(isRegister ? 'login' : 'register'); }}>{isRegister ? 'Entrar' : 'Criar conta'}</Link>
          </p>
          <button type="button" className={styles.back} onClick={() => { setOpen(false); requestAnimationFrame(() => openButton.current?.focus()); }}>Voltar</button>
        </form>
      )}
      <div className={`${styles.curtain} ${entering ? styles.curtainDown : ''}`} aria-hidden="true" />
    </main>
  );
}

function Worlds() {
  const light = useRef<HTMLDivElement>(null);

  // A luz persegue o cursor. Sem cursor por perto, passeia devagar.
  useEffect(() => {
    const layer = light.current;
    if (!layer || reducedMotion()) return;
    let x = 0.68, y = 0.36, targetX = x, targetY = y, movedAt = 0, frame = 0;
    const start = performance.now();
    const onMove = (event: PointerEvent) => {
      movedAt = performance.now();
      targetX = event.clientX / window.innerWidth;
      targetY = event.clientY / window.innerHeight;
    };
    const step = (now: number) => {
      if (!movedAt || now - movedAt > 2500) {
        const seconds = (now - start) / 1000;
        targetX = 0.6 + 0.3 * Math.sin(seconds * 0.42);
        targetY = 0.36 + 0.16 * Math.sin(seconds * 0.67);
      }
      x += (targetX - x) * 0.09;
      y += (targetY - y) * 0.09;
      layer.style.setProperty('--x', `${x * 100}%`);
      layer.style.setProperty('--y', `${y * 100}%`);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    window.addEventListener('pointermove', onMove);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', onMove); };
  }, []);

  const slices = COVER_ARTS.map((art, index) => <i key={art.slug} style={{ '--i': index, '--f': art.focus / 100, backgroundImage: `url(/capas/${art.slug}.webp)` } as CSSProperties} />);
  return <div aria-hidden="true"><div className={`${styles.worlds} ${styles.dark}`}>{slices}</div><div ref={light} className={`${styles.worlds} ${styles.light}`}>{slices}</div></div>;
}
