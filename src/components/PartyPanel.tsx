'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTable } from '@/components/TableProvider';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import { tableApi } from '@/lib/api';
import { plural } from '@/lib/plural';
import { defenseOf, hitPointsOf, passivePerception, REST_LABELS, type RestKind } from '@/lib/sheetRules';
import type { PartyMember } from '@/types';
import styles from './PartyPanel.module.css';

/** O grupo de relance: vida, defesa e o que o Mestre consulta sem pedir ao jogador. */
export function PartyPanel({ campaignId, className }: { campaignId: string; className: string }) {
  const { system, pulse } = useTable();
  const [party, setParty] = useState<PartyMember[] | null>(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const run = useAction();
  const confirm = useConfirm();
  const points = Math.max(0, Math.trunc(Number(amount)) || 0);

  const load = useCallback(() => tableApi.party(campaignId).then(setParty), [campaignId]);
  const stamp = pulse?.sheetStamp;
  useEffect(() => { load().catch(() => undefined); }, [load, stamp]);

  async function act(work: () => Promise<unknown>, error: string, done?: string) {
    setBusy(true);
    const ok = await run(async () => { await work(); await load(); }, error, done);
    setBusy(false);
    return ok;
  }

  async function change(member: PartyMember, sign: 1 | -1) {
    if (points && await act(() => tableApi.changeHitPoints(campaignId, member.id, sign * points), 'A vida não mudou')) setAmount('');
  }

  async function rest(kind: RestKind) {
    const label = REST_LABELS[system][kind];
    if (await confirm({ title: `${label} para o grupo?`, message: kind === 'long' ? 'Recupera vida e recursos na ficha de todos os personagens.' : 'Devolve só os usos que voltam nesse descanso.', confirmLabel: label, danger: false })) await act(() => tableApi.rest(campaignId, kind), 'O grupo não descansou', label);
  }

  return (
    <section className={className} aria-labelledby="party-title">
      <h2 id="party-title">Grupo <span>{party && plural(party.length, 'personagem', 'personagens')}</span></h2>
      {party?.length === 0 && <p className={styles.empty}>Nenhuma ficha de personagem. Cada jogador cria a sua, ou você cria na Biblioteca.</p>}
      {party?.map((member) => {
        const life = hitPointsOf(member.data ?? {});
        const defense = defenseOf(member.data ?? {});
        return <div key={member.id} className={styles.member}>
          <div><Link href={`/campaigns/${campaignId}/arquivos/${member.id}` as never}>{member.name}</Link><b className={life.current === 0 ? styles.down : ''}>{life.current === null ? 'vida não definida' : `${life.current}${life.max === null ? '' : `/${life.max}`}${life.temp ? ` +${life.temp}` : ''}`}</b></div>
          {life.current !== null && <i aria-hidden="true"><b className={life.max && life.current / life.max <= .5 ? styles.low : ''} style={{ width: `${life.max ? Math.min(100, (life.current / life.max) * 100) : 100}%` }} /></i>}
          <div><small>{[defense !== null && `Defesa ${defense}`, system === 'DND_5E' && `Percepção passiva ${passivePerception(member.data ?? {})}`].filter(Boolean).join(', ')}</small>
            {life.current !== null && points > 0 && <span><button type="button" disabled={busy} onClick={() => void change(member, -1)} aria-label={`Dano de ${points} em ${member.name}`}>−{points}</button><button type="button" disabled={busy} onClick={() => void change(member, 1)} aria-label={`Cura de ${points} em ${member.name}`}>+{points}</button></span>}
          </div>
        </div>;
      })}
      {party !== null && party.length > 0 && <div className={styles.foot}>
        <input type="number" min={1} inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Vida" aria-label="Pontos de dano ou cura para o grupo" title="Digite e escolha dano ou cura em cada personagem" />
        {(['short', 'long'] as const).map((kind) => <Button key={kind} size="sm" variant="ghost" disabled={busy} onClick={() => void rest(kind)}>{REST_LABELS[system][kind]}</Button>)}
      </div>}
    </section>
  );
}
