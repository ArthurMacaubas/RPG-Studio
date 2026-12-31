'use client';

import { useState } from 'react';
import { Dices, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { CampaignFile, CombatParticipantInput } from '@/types';
import styles from './CombatEncounterPanel.module.css';

export type DraftParticipant = Required<CombatParticipantInput> | (Omit<Required<CombatParticipantInput>, 'sourceFileId'> & { sourceFileId?: undefined });
export type DraftRow = DraftParticipant & { key: string };

function asNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null;
}

function draftFromFile(file: CampaignFile): DraftParticipant {
  const data = file.data as { vitals?: { current?: unknown; max?: unknown }; attributes?: Record<string, unknown>; combat?: { initiative?: unknown } };
  const base = asNumber(data.attributes?.hp) ?? asNumber(data.attributes?.pv);
  const maxHp = asNumber(data.vitals?.max) ?? base;
  return {
    sourceFileId: file.id,
    name: file.name,
    kind: file.type === 'THREAT' ? 'THREAT' : 'CHARACTER',
    initiative: 0,
    // Na ficha, "Iniciativa" é o bônus somado ao dado.
    initiativeBonus: asNumber(data.combat?.initiative) ?? 0,
    currentHp: asNumber(data.vitals?.current) ?? maxHp,
    maxHp
  };
}

export function draftInput(rows: DraftRow[]): CombatParticipantInput[] {
  return rows.map(({ key: _key, ...participant }) => participant);
}

/** Monta uma lista de participantes: fichas da Biblioteca, repetidas ou não, e criaturas sem ficha. */
export function CombatDraft({ sources, rows, onChange }: { sources: CampaignFile[]; rows: DraftRow[]; onChange: (update: (rows: DraftRow[]) => DraftRow[]) => void }) {
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? '');
  const threats = sources.filter((file) => file.type === 'THREAT');
  const characters = sources.filter((file) => file.type === 'CHARACTER');

  const npcs = sources.filter((file) => file.type === 'NPC');

  function add() {
    const source = sources.find((file) => file.id === sourceId);
    const participant: DraftParticipant = source ? draftFromFile(source) : { name: '', kind: 'THREAT', initiative: 0, initiativeBonus: 0, currentHp: null, maxHp: null };
    onChange((current) => [...current, { ...participant, key: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}` }]);
  }

  function edit(key: string, patch: Partial<DraftParticipant>) {
    onChange((current) => current.map((row) => row.key === key ? { ...row, ...patch } as DraftRow : row));
  }

  function rollAll() {
    onChange((current) => current.map((row) => ({ ...row, initiative: Math.floor(Math.random() * 20) + 1 + row.initiativeBonus })));
  }

  return <>
    <div className={styles.addRow}>
      <select value={sourceId} onChange={(event) => setSourceId(event.target.value)} aria-label="Quem entra no combate">
        {characters.length > 0 && <optgroup label="Personagens">{characters.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        {npcs.length > 0 && <optgroup label="NPCs">{npcs.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        {threats.length > 0 && <optgroup label="Ameaças">{threats.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        <option value="">Criatura sem ficha</option>
      </select>
      <Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={add}>Adicionar</Button>
      {rows.length > 0 && <Button variant="ghost" size="sm" icon={<Dices size={14} />} onClick={rollAll}>Rolar d20 + bônus</Button>}
    </div>
    {rows.length > 0 && <ul className={styles.draftList}>{rows.map((row) => <li className={styles.draftRow} key={row.key}>
      <input className={styles.draftName} value={row.name} onChange={(event) => edit(row.key, { name: event.target.value })} maxLength={120} placeholder="Nome da criatura" aria-label="Nome do participante" />
      <Badge tone={row.kind === 'THREAT' ? 'warning' : 'accent'}>{row.kind === 'THREAT' ? 'Ameaça' : 'Personagem'}</Badge>
      <label>Iniciativa <input type="number" value={row.initiative} onChange={(event) => edit(row.key, { initiative: Math.trunc(Number(event.target.value)) })} /></label>
      <label>Bônus <input type="number" value={row.initiativeBonus} onChange={(event) => edit(row.key, { initiativeBonus: Math.trunc(Number(event.target.value)) })} /></label>
      <label>Vida <input type="number" min={0} value={row.maxHp ?? ''} placeholder="—" onChange={(event) => {
        const value = event.target.value === '' ? null : Math.max(0, Math.trunc(Number(event.target.value)));
        edit(row.key, { maxHp: value, currentHp: value });
      }} /></label>
      <button type="button" onClick={() => onChange((current) => current.filter((item) => item.key !== row.key))} aria-label={`Tirar ${row.name || 'criatura'} da lista`}><X size={14} /></button>
    </li>)}</ul>}
  </>;
}
