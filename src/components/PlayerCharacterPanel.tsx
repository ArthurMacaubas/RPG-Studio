'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { playerCharacterApi } from '@/lib/api';
import { CharacterSheet } from '@/components/CharacterSheet';
import { Button } from '@/components/ui/Button';
import { useAutosave } from '@/hooks/useAutosave';
import type { CampaignFile, SheetData, SystemType } from '@/types';
import { useTable } from '@/components/TableProvider';
import { StatusItems } from '@/components/StatusBar';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
import { Skeleton } from '@/components/ui/Skeleton';
import styles from './PlayerCharacterPanel.module.css';

type Props = { campaignId: string; system: SystemType };

function readSheet(file: CampaignFile): SheetData {
  return (file.data ?? {}) as SheetData;
}

export function PlayerCharacterPanel({ campaignId, system }: Props) {
  const [character, setCharacter] = useState<CampaignFile | null>(null);
  const [sheet, setSheet] = useState<SheetData | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Só vai o que mudou; o que falhou continua na tela e segue na próxima tentativa.
  const { saver, status: saveState } = useAutosave<Partial<SheetData>>((patch) => playerCharacterApi.update(character!.id, patch as Record<string, unknown>));
  const live = useTable().pulse?.sheet;

  // O Mestre deu dano ou o grupo descansou: a ficha aberta acompanha, sem desfazer o que está sendo digitado.
  useEffect(() => {
    if (!live) return;
    const waiting = saver.pending() ?? {};
    if (saver.isDirty() && Object.keys(waiting).length === 0) return;
    setSheet((current) => current && { ...current, ...Object.fromEntries(Object.entries(live).filter(([key, value]) => value !== null && !(key in waiting))) });
  }, [live, saver]);

  const load = useCallback(async () => {
    try {
      const response = await playerCharacterApi.get(campaignId);
      setCharacter(response.character);
      setSheet(response.character ? readSheet(response.character) : null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar sua ficha.');
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => { void load(); }, [load]);

  async function createCharacter(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const response = await playerCharacterApi.create(campaignId, name.trim());
      setCharacter(response.character);
      setSheet(readSheet(response.character));
      setName('');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Não foi possível criar sua ficha.');
    } finally {
      setCreating(false);
    }
  }

  function changeSheet(patch: Partial<SheetData>) {
    setSheet((current) => ({ ...current, ...patch }));
    saver.queue(patch);
  }

  const saveLabel = { idle: 'Tudo salvo', saving: 'Salvando', saved: 'Tudo salvo', error: 'Não salvo' }[saveState];

  if (loading) return <Skeleton height={320} radius="lg" />;
  if (!character || !sheet) {
    return (
      <Panel title="Crie sua ficha">
        <p className={styles.hint}>Comece pelo nome. Atributos, perícias, inventário e notas vêm depois.</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <form className={styles.form} onSubmit={createCharacter}>
          <input className={rows.input} value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome do personagem" aria-label="Nome do personagem" maxLength={120} />
          <Button type="submit" disabled={creating || !name.trim()}>Criar minha ficha</Button>
        </form>
      </Panel>
    );
  }
  return (
    <>
      {saveState === 'error' && <p className={styles.error} role="alert">Suas últimas mudanças ainda não foram salvas. <button type="button" onClick={() => void saver.flush()}>Tentar de novo</button></p>}
      <CharacterSheet campaignId={campaignId} system={system} data={sheet} onChange={changeSheet} />
      <StatusItems><span aria-live="polite">{saveLabel}</span><span>O Mestre também vê sua ficha</span></StatusItems>
    </>
  );
}
