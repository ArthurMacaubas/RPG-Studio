'use client';

import { useState } from 'react';
import { DiceText, RollButton, RollMode } from '@/components/Rolls';
import { Button } from '@/components/ui/Button';
import { criticalExpression, parseDice, signed } from '@/lib/dice';
import { attackRoll, attributeRoll, damageVitals, defenseOf, hitPointPatch, hitPointsOf, initiativeRoll, modifierOf, passivePerception, proficiencyOf, REST_LABELS, restSheet, saveRoll, skillBonus, skillRoll, trainingOf, useAbility as spendUse, usesMaxOf } from '@/lib/sheetRules';
import type { SheetAttribute, SheetSkill } from '@/lib/systemPresets';
import type { SheetData, SystemType, TableRoll } from '@/types';
import styles from './SheetPlay.module.css';

type Props = { system: SystemType; data: SheetData; attributes: SheetAttribute[]; skills: SheetSkill[]; isThreat: boolean; onPatch: (patch: Partial<SheetData>) => void; onEdit: () => void };

/** A ficha durante a sessão: tudo o que se rola ou se gasta, sem campos de cadastro no caminho. */
export function SheetPlay({ system, data, attributes, skills, isThreat, onPatch, onEdit }: Props) {
  const [amount, setAmount] = useState('');
  const isDnd = system === 'DND_5E';
  const isOrdem = system === 'ORDEM_PARANORMAL';
  const life = hitPointsOf(data);
  const points = Math.max(0, Math.trunc(Number(amount)) || 0);
  const defense = defenseOf(data);
  const known = skills.filter((skill) => trainingOf(system, data, skill.id) > 0 || data.skills?.[skill.id]);
  const attacks = data.attacks ?? [];
  const abilities = data.abilities ?? [];
  const spendable = (data.inventory ?? []).filter((item) => item.uses);
  const slots = Object.entries(data.slots ?? {}).filter(([, slot]) => slot.max > 0);
  const saves = data.deathSaves ?? { success: 0, failure: 0 };
  const dying = isDnd && !isThreat && life.current === 0;

  function changeLife(delta: number) {
    if (!points) return;
    onPatch(hitPointPatch(data, damageVitals(life, delta)));
    setAmount('');
  }

  function deathSave({ total, natural }: TableRoll) {
    if (natural === 20) { onPatch(hitPointPatch(data, { ...life, current: 1 })); return; }
    onPatch({ deathSaves: total >= 10 ? { ...saves, success: Math.min(3, saves.success + 1) } : { ...saves, failure: Math.min(3, saves.failure + (natural === 1 ? 2 : 1)) } });
  }

  const pool = (label: string, key: 'secondaryCurrent' | 'secondaryMax', max: number | undefined) => {
    const value = data.vitals?.[key] ?? data.attributes?.[key === 'secondaryCurrent' ? 'pe' : 'sanidade'] ?? 0;
    const set = (next: number) => onPatch({ vitals: { ...data.vitals, [key]: Math.max(0, Math.min(max ?? Number.POSITIVE_INFINITY, next)) } });
    return <div className={styles.pool} role="group" aria-label={label}><span>{label}</span><button type="button" onClick={() => set(value - 1)} disabled={value <= 0} aria-label={`${label}: gastar um`}>−</button><b>{value}{max ? `/${max}` : ''}</b><button type="button" onClick={() => set(value + 1)} disabled={max !== undefined && value >= max} aria-label={`${label}: recuperar um`}>+</button></div>;
  };

  return (
    <div className={styles.play}>
      <section className={styles.life} aria-label="Vida">
        {life.current === null
          ? <p className={styles.muted}>Sem pontos de vida definidos. <button type="button" className={styles.link} onClick={onEdit}>Preencher na aba Dados</button></p>
          : <>
            <div className={styles.meter}>
              <strong>{life.current}<small>{life.max !== null && ` de ${life.max}`} de vida{life.temp > 0 && `, mais ${life.temp} temporária`}</small></strong>
              <i aria-hidden="true"><b className={life.max && life.current / life.max <= .5 ? styles.low : ''} style={{ width: `${life.max ? Math.min(100, (life.current / life.max) * 100) : 100}%` }} /></i>
            </div>
            {!isThreat && <form onSubmit={(event) => { event.preventDefault(); changeLife(-points); }}>
              <input type="number" min={1} inputMode="numeric" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} aria-label="Pontos de vida para mudar" />
              <Button type="submit" variant="secondary" disabled={!points}>Dano</Button>
              <Button variant="secondary" disabled={!points} onClick={() => changeLife(points)}>Cura</Button>
              <Button variant="ghost" disabled={!points} title="Vida temporária não soma: vale a maior" onClick={() => { onPatch({ vitals: { ...data.vitals, temp: Math.max(life.temp, points) } }); setAmount(''); }}>Temporária</Button>
            </form>}
          </>}
        {isOrdem && <div className={styles.pools}>{pool('Esforço', 'secondaryCurrent', data.vitals?.peMax)}{pool('Sanidade', 'secondaryMax', data.vitals?.sanMax)}</div>}
        {dying && <div className={styles.dying} role="group" aria-label="Testes contra a morte">
          <span><b>{saves.failure >= 3 ? 'Morto' : saves.success >= 3 ? 'Estável' : 'Inconsciente'}</b> {saves.success} {saves.success === 1 ? 'sucesso' : 'sucessos'}, {saves.failure} {saves.failure === 1 ? 'falha' : 'falhas'}</span>
          {saves.success < 3 && saves.failure < 3 && <RollButton expression="1d20" label="Teste contra a morte" onRolled={deathSave}>Teste contra a morte</RollButton>}
          {saves.success + saves.failure > 0 && <Button variant="ghost" size="sm" onClick={() => onPatch({ deathSaves: { success: 0, failure: 0 } })}>Zerar</Button>}
        </div>}
      </section>

      <div className={styles.facts}>
        <RollButton expression={initiativeRoll(system, data)} label="Iniciativa">Iniciativa</RollButton>
        {defense !== null && <span>Defesa <b>{defense}</b></span>}
        {isDnd && !isThreat && <span>Percepção passiva <b>{passivePerception(data)}</b></span>}
        {isDnd && <span>Proficiência <b>{signed(proficiencyOf(data))}</b></span>}
        {data.combat?.movement ? <span>Deslocamento <b>{data.combat.movement} m</b></span> : null}
        <RollMode />
      </div>

      {attributes.length > 0 && <section aria-label="Atributos">
        <h3>Testes de atributo{isDnd && ' e resistência'}</h3>
        <div className={styles.attributes}>{attributes.map((attribute) => {
          const value = data.attributes?.[attribute.id] ?? attribute.defaultVal;
          return <div key={attribute.id}>
            <RollButton expression={attributeRoll(system, data, attribute.id, attributes)} label={attribute.name}><span>{attribute.name}</span><b>{isDnd ? signed(modifierOf(value)) : value}</b></RollButton>
            {isDnd && <RollButton className={data.saves?.[attribute.id] ? styles.proficient : ''} expression={saveRoll(data, attribute.id)} label={`Resistência de ${attribute.name}`}>Resistir {signed(modifierOf(value) + (data.saves?.[attribute.id] ? proficiencyOf(data) : 0))}</RollButton>}
          </div>;
        })}</div>
      </section>}

      {known.length > 0 && <section aria-label="Perícias treinadas">
        <h3>Perícias treinadas</h3>
        <div className={styles.chips}>{known.map((skill) => <RollButton key={skill.id} expression={skillRoll(system, data, skill, attributes)} label={skill.name}>{skill.name} <b>{signed(skillBonus(system, data, skill, attributes))}</b></RollButton>)}</div>
      </section>}

      {attacks.length > 0 && <section aria-label="Ataques">
        <h3>Ataques</h3>
        <ul>{attacks.map((attack) => <li key={attack.id}>
          <div><strong>{attack.name}</strong>{attack.notes && <small>{attack.notes}</small>}</div>
          <RollButton expression={attackRoll(system, data, attack)} label={`Ataque: ${attack.name}`}>Atacar</RollButton>
          {attack.damage && (parseDice(attack.damage)
            ? <><RollButton expression={attack.damage} label={`Dano: ${attack.name}`}>Dano {attack.damage}</RollButton><RollButton expression={criticalExpression(attack.damage)} label={`Dano crítico: ${attack.name}`}>Crítico</RollButton></>
            : <span>Dano <DiceText text={attack.damage} label={`Dano: ${attack.name}`} /></span>)}
        </li>)}</ul>
      </section>}

      {abilities.length > 0 && <section aria-label="Habilidades">
        <h3>Habilidades</h3>
        <ul>{abilities.map((ability) => {
          const max = usesMaxOf(ability);
          return <li key={ability.id}>
            <div><strong>{ability.name}</strong>{ability.description && <small><DiceText text={ability.description} label={ability.name} /></small>}</div>
            {max > 0 && !isThreat && <><Button size="sm" variant="secondary" disabled={!ability.uses} aria-label={`Usar ${ability.name}`} onClick={() => onPatch({ abilities: abilities.map((item) => item.id === ability.id ? spendUse(item, -1) : item) })}>Usar</Button><span>{ability.uses ?? 0} de {max}</span></>}
          </li>;
        })}</ul>
      </section>}

      {slots.length > 0 && <section aria-label="Espaços de magia">
        <h3>Espaços de magia</h3>
        <ul>{slots.map(([level, slot]) => {
          const set = (used: number) => onPatch({ slots: { ...data.slots, [level]: { ...slot, used } } });
          return <li key={level}><div><strong>{level}º círculo</strong></div><span>{slot.max - slot.used} de {slot.max}</span><Button size="sm" variant="secondary" disabled={slot.used >= slot.max} aria-label={`Gastar espaço de ${level}º círculo`} onClick={() => set(slot.used + 1)}>Gastar</Button><Button size="sm" variant="ghost" disabled={slot.used <= 0} aria-label={`Devolver espaço de ${level}º círculo`} onClick={() => set(slot.used - 1)}>Devolver</Button></li>;
        })}</ul>
      </section>}

      {spendable.length > 0 && !isThreat && <section aria-label="Itens com usos">
        <h3>Itens com usos</h3>
        <ul>{spendable.map((item) => <li key={item.id}><div><strong>{item.name}</strong>{item.description && <small><DiceText text={item.description} label={item.name} /></small>}</div><span>{item.uses} restantes</span><Button size="sm" variant="secondary" aria-label={`Usar ${item.name}`} onClick={() => onPatch({ inventory: data.inventory!.map((other) => other.id === item.id ? { ...other, uses: item.uses! - 1 } : other) })}>Usar</Button></li>)}</ul>
      </section>}

      {!isThreat && <div className={styles.rest}>{(['short', 'long'] as const).map((kind) => <Button key={kind} variant="ghost" onClick={() => onPatch(restSheet(system, data, kind))}>{REST_LABELS[system][kind]}</Button>)}</div>}
    </div>
  );
}
