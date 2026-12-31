'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type TouchEvent } from 'react';
import { Brand } from '@/components/Brand';
import { LogoutButton } from '@/components/LogoutButton';
import { openCommandPalette } from '@/components/ui/CommandPalette';
import { cssUrl, isWarm, resolveCover, type Hues } from '@/lib/cover';
import { SYSTEM_LABELS, type SystemType } from '@/types';
import styles from './CampaignSelector.module.css';

export type HomeCampaign = { id: string; name: string; description: string | null; system: SystemType; coverImage: string | null; role: 'OWNER' | 'PLAYER'; master: string | null; players: string[]; session: { id: string; name: string; date: string | null } | null };

/** Muda o matiz pelo caminho mais curto do círculo de cores. */
function nearest(from: number, to: number) {
  let hue = to;
  while (hue - from > 180) hue -= 360;
  while (hue - from < -180) hue += 360;
  return hue;
}

function sessionDate(value: string | null) {
  if (!value) return 'Sem data marcada';
  const date = new Date(value);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const day = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${day[0]!.toUpperCase()}${day.slice(1)}, ${time}`;
}

/** Escolha de campanha em tela cheia: a capa escolhida toma conta do lugar. */
export function CampaignSelector({ userName, campaigns, archived }: { userName: string; campaigns: HomeCampaign[]; archived: { id: string; name: string }[] }) {
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const [previous, setPrevious] = useState<{ index: number; back: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  // O horário da sessão depende do fuso de quem lê, que o servidor não conhece.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const rail = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const covers = campaigns.map((campaign) => resolveCover(campaign.coverImage, campaign.id));
  const hues = useRef<Hues>(covers[0]?.hues ?? [338, 27]);
  const campaign = campaigns[current];
  const cover = covers[current] ?? resolveCover('arte:farol', '');
  hues.current = [nearest(hues.current[0], cover.hues[0]), nearest(hues.current[1], cover.hues[1])];

  function pick(index: number) {
    const next = (index + campaigns.length) % campaigns.length;
    if (next === current || leaving) return;
    setPrevious({ index: current, back: next < current });
    setCurrent(next);
  }
  const pickLatest = useRef(pick);
  pickLatest.current = pick;

  useEffect(() => {
    const strip = rail.current;
    const button = strip?.querySelector<HTMLElement>(`[data-index="${current}"]`);
    if (strip && button) strip.scrollTo({ left: button.offsetLeft - strip.clientWidth * 0.3, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [current]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      const target = event.target as HTMLElement;
      if (!step || event.ctrlKey || event.metaKey || event.altKey || target.closest('input, textarea, select, [role="dialog"], details')) return;
      event.preventDefault();
      const index = current + step;
      pickLatest.current(index);
      if (target.dataset.index) rail.current?.querySelector<HTMLElement>(`[data-index="${(index + campaigns.length) % campaigns.length}"]`)?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, campaigns.length]);

  function open(href: string) {
    setLeaving(true);
    router.push(href as never);
  }
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    event.preventDefault();
    open(event.currentTarget.getAttribute('href')!);
  }
  function onTouchEnd(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || campaigns.length < 2) return;
    const x = event.changedTouches[0]!.clientX - start.x;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(event.changedTouches[0]!.clientY - start.y)) pick(current + (x < 0 ? 1 : -1));
  }

  const facts: { label: string; value: ReactNode }[] = campaign ? [
    ...(campaign.session ? [{ label: mounted ? sessionDate(campaign.session.date) : 'Próxima sessão', value: campaign.session.name }] : []),
    { label: 'Você é', value: campaign.role === 'OWNER' ? 'Mestre' : 'Jogador' },
    ...(campaign.role === 'PLAYER' && campaign.master ? [{ label: 'Quem mestra', value: campaign.master }] : []),
    { label: 'Sistema', value: SYSTEM_LABELS[campaign.system] },
    ...(campaign.players.length ? [{ label: campaign.players.length === 1 ? '1 jogador' : `${campaign.players.length} jogadores`, value: campaign.players.slice(0, 5).join(', ') + (campaign.players.length > 5 ? ` e mais ${campaign.players.length - 5}` : '') }] : [])
  ] : [];
  const layer = (index: number) => ({ backgroundImage: cssUrl(covers[index]!.src), '--focus': `${covers[index]!.focus}%` }) as CSSProperties;

  return (
    <div
      className={`cinema ${styles.page} ${leaving ? styles.leaving : ''}`}
      style={{ '--hb': hues.current[0], '--ha': hues.current[1] } as CSSProperties}
      data-warm={isWarm(cover.hues[0])}
      onTouchStart={(event) => { touch.current = (event.target as HTMLElement).closest('nav, header') ? null : { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY }; }}
      onTouchEnd={onTouchEnd}
    >
      <div className={styles.backdrop} aria-hidden="true">
        {previous && covers[previous.index] && <i style={layer(previous.index)} />}
        {campaign ? <i key={current} className={previous ? previous.back ? styles.wipeBack : styles.wipe : ''} style={layer(current)} onAnimationEnd={() => setPrevious(null)} /> : <i style={{ backgroundImage: cssUrl(cover.src), '--focus': `${cover.focus}%` } as CSSProperties} />}
      </div>
      {previous && <div key={`beam-${current}`} className={`${styles.beam} ${previous.back ? styles.beamBack : ''}`} aria-hidden="true" />}

      <header className={styles.top}>
        <Brand signed />
        <button type="button" className={styles.wide} onClick={openCommandPalette}>Buscar</button>
        <Link href="/convites" className={styles.wide}>Convites</Link>
        <details className={styles.menu} onKeyDown={(event) => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); } }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
          <summary aria-label={`Conta de ${userName}`}>{userName.trim()[0]?.toUpperCase()}</summary>
          <div>
            <b>{userName}</b>
            <Link href="/convites">Convites</Link>
            <Link href="/conta">Nome e senha</Link>
            {archived.length > 0 && <><span>Campanhas arquivadas</span>{archived.map((item) => <Link key={item.id} href={`/campaigns/${item.id}/configuracoes` as never}>{item.name}</Link>)}</>}
            <LogoutButton />
          </div>
        </details>
      </header>

      <main className={styles.main} aria-live="polite">
        {campaign ? (
          <div key={campaign.id} className={styles.current}>
            <h1 style={{ '--size': campaign.name.length > 34 ? '6vw' : campaign.name.length > 19 ? '8.6vw' : '10.6vw' } as CSSProperties}>{campaign.name}</h1>
            {campaign.description && <p>{campaign.description}</p>}
            <dl>{facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
            <div className={styles.actions}>
              {campaign.session && <Link href={`/campaigns/${campaign.id}/sala?plano=${campaign.session.id}` as never} className="cinema-button" onClick={follow}>Abrir a mesa</Link>}
              <Link href={`/campaigns/${campaign.id}` as never} className={`cinema-button ${campaign.session ? 'quiet' : ''}`} onClick={follow}>Abrir campanha</Link>
            </div>
          </div>
        ) : (
          <div className={styles.current}>
            <h1 style={{ '--size': '9vw' } as CSSProperties}>Nenhum mundo aceso ainda.</h1>
            <p>Crie uma campanha para mestrar, ou aceite um convite para entrar na mesa de alguém.</p>
            <div className={styles.actions}><Link href="/campaigns/new" className="cinema-button">Criar campanha</Link><Link href="/convites" className="cinema-button quiet">Ver convites</Link></div>
          </div>
        )}
      </main>

      {campaigns.length > 0 && (
        <nav className={styles.rail} aria-label="Suas campanhas">
          <div ref={rail}>
            {campaigns.map((item, index) => (
              <button key={item.id} type="button" data-index={index} aria-current={index === current ? 'true' : undefined} style={{ backgroundImage: cssUrl(covers[index]!.thumb), '--focus': `${covers[index]!.focus}%` } as CSSProperties} onClick={() => index === current ? open(`/campaigns/${item.id}`) : pick(index)}><span>{item.name}</span></button>
            ))}
            <Link href="/campaigns/new" className={styles.create}><b aria-hidden="true">+</b>Nova campanha</Link>
          </div>
        </nav>
      )}
    </div>
  );
}
