'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAction } from '@/hooks/useAction';
import { fileAccessApi } from '@/lib/api';
import { canSee, toggleAudience, type FileAudience } from '@/lib/fileAccess';
import type { CampaignPlayer } from '@/types';
import styles from './PlayerAccess.module.css';

const Players = createContext<CampaignPlayer[]>([]);
export const PlayersProvider = Players.Provider;
export const usePlayers = () => useContext(Players);

/** Estado e gravação do acesso a um arquivo. A tela muda na hora e volta atrás se a gravação falhar. */
export function useFileAudience(fileId: string, initial: FileAudience, onChanged?: (audience: FileAudience) => void) {
  const [audience, setAudience] = useState(initial);
  const [saving, setSaving] = useState(false);
  const run = useAction();
  const signature = String(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setAudience(initial), [fileId, signature]);

  async function change(next: FileAudience) {
    const previous = audience;
    setAudience(next);
    setSaving(true);
    const saved = await run(() => fileAccessApi.update(fileId, next), 'Não foi possível mudar o acesso');
    setSaving(false);
    if (saved) onChanged?.(next);
    else setAudience(previous);
  }
  return { audience, saving, change };
}

/** Um botão por jogador: P1, P2... Aceso quer dizer que ele vê o arquivo. */
export function PlayerChips({ audience, onChange, disabled }: { audience: FileAudience; onChange?: (next: FileAudience) => void; disabled?: boolean }) {
  const players = usePlayers();
  const ids = players.map((player) => player.id);
  return (
    <span className={styles.chips}>
      {players.map((player) => {
        const visible = canSee(audience, player.id);
        const props = { className: visible ? styles.on : '', title: player.name };
        return onChange
          ? <button key={player.id} type="button" {...props} disabled={disabled} aria-pressed={visible} aria-label={`${player.tag}, ${player.name}`} onClick={() => onChange(toggleAudience(audience, player.id, ids))}>{player.tag}</button>
          : <i key={player.id} {...props} aria-label={`${player.name} ${visible ? 'vê' : 'não vê'}`} role="img">{player.tag}</i>;
      })}
    </span>
  );
}

/** Lista de chaves da ficha: uma para todos e uma por jogador. */
export function PlayerSwitches({ campaignId, audience, saving, onChange }: { campaignId: string; audience: FileAudience; saving: boolean; onChange: (next: FileAudience) => void }) {
  const players = usePlayers();
  const ids = players.map((player) => player.id);
  return (
    <div>
      <label className={styles.row}><span>Todos, também pelo link público</span><input type="checkbox" role="switch" checked={audience === 'ALL'} disabled={saving} onChange={() => onChange(audience === 'ALL' ? [] : 'ALL')} /></label>
      {players.map((player) => (
        <label key={player.id} className={styles.row}><span><b>{player.tag}</b> {player.name}</span><input type="checkbox" role="switch" checked={canSee(audience, player.id)} disabled={saving} onChange={() => onChange(toggleAudience(audience, player.id, ids))} /></label>
      ))}
      {players.length === 0 && <p className={styles.empty}>Nenhum jogador ainda. <Link href={`/campaigns/${campaignId}/convites` as never}>Convidar</Link></p>}
    </div>
  );
}
