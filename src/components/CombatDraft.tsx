'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useTable } from '@/components/TableProvider';
import { TypeLabel } from '@/components/TypeLabel';
import { Button } from '@/components/ui/Button';
import { plus, rollDice } from '@/lib/dice';
import { hitPointsOf, initiativeBonus, initiativeRoll } from '@/lib/sheetRules';
import type { CampaignFile, CombatParticipantInput, SheetData, SystemType } from '@/types';
import styles from './CombatEncounterPanel.module.css';

export type DraftParticipant = Required<CombatParticipantInput> | (Omit<Required<CombatParticipantInput>, 'sourceFileId'> & { sourceFileId?: undefined });
export type DraftRow = DraftParticipant & { key: string };

const random = (sides: number) => Math.floor(Math.random() * sides) + 1;

function draftFromFile(file: CampaignFile, system: SystemType): DraftParticipant {
  const data = (file.data ?? {}) as SheetData;
  const { current, max } = hitPointsOf(data);
  return { sourceFileId: file.id, name: file.name, kind: file.type === 'THREAT' ? 'THREAT' : 'CHARACTER', initiative: 0, initiativeBonus: initiativeBonus(system, data), currentHp: current, maxHp: max };
}

export function draftInput(rows: DraftRow[]): CombatParticipantInput[] {
  return rows.map(({ key: _key, ...participant }) => participant);
}

/** Monta uma lista de participantes: fichas da Biblioteca, repetidas ou não, e criaturas sem ficha. */
export function CombatDraft({ sources, rows, present = [], onChange }: { sources: CampaignFile[]; rows: DraftRow[]; present?: (string | null)[]; onChange: (update: (rows: DraftRow[]) => DraftRow[]) => void }) {
  const { system } = useTable();
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? '');
  const [count, setCount] = useState('1');
  const threats = sources.filter((file) => file.type === 'THREAT');
  const characters = sources.filter((file) => file.type === 'CHARACTER');
  const npcs = sources.filter((file) => file.type === 'NPC');
  const missing = characters.filter((file) => !present.includes(file.id) && !rows.some((row) => row.sourceFileId === file.id));
  const isCharacter = (row: DraftRow) => characters.some((file) => file.id === row.sourceFileId);

  const add = (participants: DraftParticipant[]) => onChange((current) => [...current, ...participants.map((participant) => ({ ...participant, key: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}` }))]);

  function addPicked() {
    const source = sources.find((file) => file.id === sourceId);
    const participant: DraftParticipant = source ? draftFromFile(source, system) : { name: '', kind: 'THREAT', initiative: 0, initiativeBonus: 0, currentHp: null, maxHp: null };
    const amount = source?.type === 'CHARACTER' ? 1 : Math.max(1, Math.min(20, Math.trunc(Number(count)) || 1));
    add(Array.from({ length: amount }, () => participant));
    setCount('1');
  }

  function edit(key: string, patch: Partial<DraftParticipant>) {
    onChange((current) => current.map((row) => row.key === key ? { ...row, ...patch } as DraftRow : row));
  }

  // Personagens de jogadores ficam de fora: cada um rola a sua, na própria tela.
  function rollInitiative(everyone: boolean) {
    onChange((current) => current.map((row) => {
      if (!everyone && isCharacter(row)) return row;
      const file = sources.find((item) => item.id === row.sourceFileId);
      const expression = system === 'ORDEM_PARANORMAL' && file ? initiativeRoll(system, (file.data ?? {}) as SheetData) : plus('1d20', row.initiativeBonus);
      return { ...row, initiative: rollDice(expression, random)!.total };
    }));
  }

  return <>
    <div className={styles.addRow}>
      <select value={sourceId} onChange={(event) => setSourceId(event.target.value)} aria-label="Quem entra no combate">
        {characters.length > 0 && <optgroup label="Personagens">{characters.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        {npcs.length > 0 && <optgroup label="NPCs">{npcs.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        {threats.length > 0 && <optgroup label="Ameaças">{threats.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}</optgroup>}
        <option value="">Criatura sem ficha</option>
      </select>
      {!characters.some((file) => file.id === sourceId) && <input className={styles.count} type="number" min={1} max={20} value={count} onChange={(event) => setCount(event.target.value)} aria-label="Quantidade" title="Quantidade" />}
      <Button variant="secondary" onClick={addPicked}>Adicionar</Button>
      {missing.length > 1 && <Button variant="ghost" onClick={() => add(missing.map((file) => draftFromFile(file, system)))}>Todos os personagens</Button>}
    </div>
    {rows.length > 0 && <div className={styles.addRow}>
      {rows.some(isCharacter) && rows.some((row) => !isCharacter(row)) && <Button variant="ghost" onClick={() => rollInitiative(false)}>Rolar só dos inimigos e NPCs</Button>}
      <Button variant="ghost" onClick={() => rollInitiative(true)}>Rolar iniciativa de todos</Button>
    </div>}
    {rows.length > 0 && <ul className={styles.draftList}>{rows.map((row) => <li className={styles.draftRow} key={row.key}>
      <input className={styles.draftName} value={row.name} onChange={(event) => edit(row.key, { name: event.target.value })} maxLength={120} placeholder="Nome da criatura" aria-label="Nome do participante" />
      <TypeLabel type={sources.find((file) => file.id === row.sourceFileId)?.type ?? row.kind} />
      <label>Iniciativa <input type="number" value={row.initiative || ''} placeholder="falta" onChange={(event) => edit(row.key, { initiative: Math.trunc(Number(event.target.value)) })} /></label>
      <label>Bônus <input type="number" value={row.initiativeBonus} onChange={(event) => edit(row.key, { initiativeBonus: Math.trunc(Number(event.target.value)) })} /></label>
      <label>Vida <input type="number" min={0} value={row.maxHp ?? ''} onChange={(event) => {
        const value = event.target.value === '' ? null : Math.max(0, Math.trunc(Number(event.target.value)));
        edit(row.key, { maxHp: value, currentHp: value });
      }} /></label>
      <button type="button" onClick={() => onChange((current) => current.filter((item) => item.key !== row.key))} aria-label={`Tirar ${row.name || 'criatura'} da lista`}><X size={14} /></button>
    </li>)}</ul>}
  </>;
}
