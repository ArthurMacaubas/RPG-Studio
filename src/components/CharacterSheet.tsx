'use client';

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { customSystemApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { RollButton } from '@/components/Rolls';
import { SheetPlay } from '@/components/SheetPlay';
import { parseDice, signed } from '@/lib/dice';
import { hitPointsOf, modifierOf, proficiencyOf, REST_LABELS, skillBonus, skillRoll, trainingOf, usesMaxOf } from '@/lib/sheetRules';
import {
  ORDEM_PARANORMAL_ATTRIBUTES,
  ORDEM_PARANORMAL_SKILLS,
  DND5E_ATTRIBUTES,
  DND5E_SKILLS,
  type SheetAttribute,
  type SheetSkill
} from '@/lib/systemPresets';
import type { CampaignClassDef, CampaignRaceDef, SheetAbilityItem, SheetAttackItem, SheetData, SheetInventoryItem, SystemType } from '@/types';
import { SYSTEM_LABELS } from '@/types';
import styles from './CharacterSheet.module.css';

type SheetTab = 'play' | 'overview' | 'skills' | 'abilities' | 'inventory' | 'notes';

interface CharacterSheetProps {
  campaignId: string;
  system: SystemType;
  data: SheetData;
  /** Só as partes que mudaram: outra pessoa pode estar mexendo no resto da ficha. */
  onChange: (patch: Partial<SheetData>) => void;
  variant?: 'CHARACTER' | 'THREAT';
}

const TAB_LABELS: Record<SheetTab, string> = {
  play: 'Em jogo',
  overview: 'Dados',
  skills: 'Perícias',
  abilities: 'Ataques e habilidades',
  inventory: 'Inventário',
  notes: 'Notas'
};

export function CharacterSheet({ campaignId, system, data, onChange, variant = 'CHARACTER' }: CharacterSheetProps) {
  const [attributes, setAttributes] = useState<SheetAttribute[]>([]);
  const [skills, setSkills] = useState<SheetSkill[]>([]);
  const [classes, setClasses] = useState<CampaignClassDef[]>([]);
  const [races, setRaces] = useState<CampaignRaceDef[]>([]);
  const [activeTab, setActiveTab] = useState<SheetTab>(() => data.attributes || data.vitals ? 'play' : 'overview');
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [newAbility, setNewAbility] = useState('');
  const [newAttack, setNewAttack] = useState('');
  const [newItem, setNewItem] = useState('');

  useEffect(() => {
    if (system === 'ORDEM_PARANORMAL') {
      setAttributes(ORDEM_PARANORMAL_ATTRIBUTES);
      setSkills(ORDEM_PARANORMAL_SKILLS);
      setClasses([]);
      setRaces([]);
      return;
    }
    if (system === 'DND_5E') {
      setAttributes(DND5E_ATTRIBUTES);
      setSkills(DND5E_SKILLS);
      setClasses([]);
      setRaces([]);
      return;
    }
    Promise.all([
      customSystemApi.listAttributes(campaignId),
      customSystemApi.listSkills(campaignId),
      customSystemApi.listClasses(campaignId),
      customSystemApi.listRaces(campaignId)
    ]).then(([attrs, sk, cl, rc]) => {
      setAttributes(attrs.map((a) => ({ id: a.id, name: a.name, shortLabel: a.shortLabel ?? a.name.slice(0, 3).toUpperCase(), min: a.min, max: a.max, defaultVal: a.defaultVal })));
      setSkills(sk.map((s) => ({ id: s.id, name: s.name, linkedAttr: s.linkedAttr ?? undefined })));
      setClasses(cl);
      setRaces(rc);
    }).catch(() => {
      setAttributes([]);
      setSkills([]);
      setClasses([]);
      setRaces([]);
    });
  }, [campaignId, system]);

  const isOrdem = system === 'ORDEM_PARANORMAL';
  const isDnd = system === 'DND_5E';
  const isThreat = variant === 'THREAT';
  const visibleSkills = showAllSkills ? skills : skills.slice(0, 12);
  const coreAttributes = useMemo(() => isOrdem ? attributes.filter((attr) => ['forca', 'agilidade', 'intelecto', 'vigor', 'presenca'].includes(attr.id)) : isDnd ? attributes.filter((attr) => ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(attr.id)) : attributes, [attributes, isDnd, isOrdem]);

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const tabs = Object.keys(TAB_LABELS) as SheetTab[];
    const index = (tabs.indexOf(activeTab) + step + tabs.length) % tabs.length;
    setActiveTab(tabs[index]!);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index]?.focus();
  }

  function patch(patchData: Partial<SheetData>) {
    onChange(patchData);
  }

  function setAttrValue(attrId: string, value: number) {
    patch({ attributes: { ...data.attributes, [attrId]: value } });
  }

  function setNumber<Group extends 'vitals' | 'combat'>(group: Group, key: keyof NonNullable<SheetData[Group]>, text: string) {
    const { [key]: _old, ...rest } = (data[group] ?? {}) as Record<string, number>;
    patch({ [group]: text === '' ? rest : { ...rest, [key]: Math.trunc(Number(text)) } });
  }

  function setTraining(skillId: string, value: number) {
    patch({ training: { ...data.training, [skillId]: value }, skills: { ...data.skills, [skillId]: system === 'CUSTOM' ? Boolean(data.skills?.[skillId] || value) : value > 0 } });
  }

  function addAttack() {
    const name = newAttack.trim();
    if (!name) return;
    const attack: SheetAttackItem = { id: `${Date.now()}-attack`, name, ...(isDnd ? { bonus: proficiencyOf(data) + modifierOf(data.attributes?.str ?? 10) } : isOrdem ? { test: 'luta' } : {}) };
    patch({ attacks: [...(data.attacks ?? []), attack] });
    setNewAttack('');
  }

  function updateAttack(id: string, next: Partial<SheetAttackItem>) {
    patch({ attacks: (data.attacks ?? []).map((item) => item.id === id ? { ...item, ...next } : item) });
  }

  function addAbility() {
    const name = newAbility.trim();
    if (!name) return;
    const item: SheetAbilityItem = { id: `${Date.now()}-ability`, name };
    patch({ abilities: [...(data.abilities ?? []), item] });
    setNewAbility('');
  }

  function updateAbility(id: string, next: Partial<SheetAbilityItem>) {
    patch({ abilities: (data.abilities ?? []).map((item) => item.id === id ? { ...item, ...next } : item) });
  }

  function moveAbility(id: string, direction: -1 | 1) {
    const current = [...(data.abilities ?? [])];
    const index = current.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= current.length) return;
    const first = current[index];
    const second = current[target];
    if (!first || !second) return;
    current[index] = second;
    current[target] = first;
    patch({ abilities: current });
  }

  function removeAbility(id: string) {
    patch({ abilities: (data.abilities ?? []).filter((item) => item.id !== id) });
  }

  function addInventoryItem() {
    const name = newItem.trim();
    if (!name) return;
    const item: SheetInventoryItem = { id: `${Date.now()}-item`, name, quantity: 1 };
    patch({ inventory: [...(data.inventory ?? []), item] });
    setNewItem('');
  }

  function updateInventoryItem(id: string, next: Partial<SheetInventoryItem>) {
    patch({ inventory: (data.inventory ?? []).map((item) => item.id === id ? { ...item, ...next } : item) });
  }

  function moveInventoryItem(id: string, direction: -1 | 1) {
    const current = [...(data.inventory ?? [])];
    const index = current.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= current.length) return;
    const first = current[index];
    const second = current[target];
    if (!first || !second) return;
    current[index] = second;
    current[target] = first;
    patch({ inventory: current });
  }

  function removeInventoryItem(id: string) {
    patch({ inventory: (data.inventory ?? []).filter((item) => item.id !== id) });
  }

  const life = hitPointsOf(data);
  const number = <Group extends 'vitals' | 'combat'>(label: string, group: Group, key: keyof NonNullable<SheetData[Group]>, old?: number | null, placeholder?: string) => (
    <input type="number" aria-label={label} placeholder={placeholder} value={(data[group] as Record<string, number> | undefined)?.[key as string] ?? old ?? ''} onChange={(event) => setNumber(group, key, event.target.value)} />
  );
  const levels: [number, string][] = isOrdem ? [[0, 'Destreinado'], [5, 'Treinado +5'], [10, 'Veterano +10'], [15, 'Expert +15']] : [[0, 'Sem proficiência'], [1, 'Proficiente'], [2, 'Especialista']];

  return (
    <section className={styles.panel}>
      <header className={styles.sheetHeader}><h2>{isThreat ? 'Ficha de ameaça' : 'Ficha de personagem'}</h2><span>{SYSTEM_LABELS[system]}</span></header>

      <div className={styles.tabs} role="tablist" aria-label="Abas da ficha" onKeyDown={onTabKey}>
        {(Object.keys(TAB_LABELS) as SheetTab[]).map((tab) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1} className={`${styles.tab} ${activeTab === tab ? styles.tabActive : ''}`} onClick={() => setActiveTab(tab)}>{TAB_LABELS[tab]}</button>)}
      </div>

      {activeTab === 'play' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.play}><SheetPlay system={system} data={data} attributes={coreAttributes} skills={skills} isThreat={isThreat} onPatch={patch} onEdit={() => setActiveTab('overview')} /></div>}

      {activeTab === 'overview' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.overview}>
        <div className={styles.identityGrid}>
          <label className={styles.field}><span>{isThreat ? 'Arquétipo ou subtipo' : 'Nome do personagem'}</span><input value={data.concept ?? ''} onChange={(event) => patch({ concept: event.target.value })} placeholder={isThreat ? 'Ex.: criatura aberrante, cultista veterano' : isOrdem ? 'Nome do agente' : isDnd ? 'Nome do aventureiro' : 'Nome ou conceito'} /></label>
          {!isThreat && <label className={styles.field}><span>Jogador</span><input value={data.playerName ?? ''} onChange={(event) => patch({ playerName: event.target.value })} placeholder="Nome do jogador" /></label>}
          {!isThreat && <label className={styles.field}><span>Pronomes</span><input value={data.pronouns ?? ''} onChange={(event) => patch({ pronouns: event.target.value })} placeholder="Ex.: ela/dela" /></label>}
          <label className={styles.field}><span>{isOrdem ? 'Origem' : isDnd ? 'Antecedente' : 'Contexto'}</span><input value={data.background ?? ''} onChange={(event) => patch({ background: event.target.value })} placeholder={isOrdem ? 'Ex.: Operário, Universitário' : isDnd ? 'Ex.: Criminoso, Herói do povo' : 'Defina o contexto'} /></label>
          <label className={styles.field}><span>{isOrdem ? 'NEX' : 'Nível'}</span><input type="number" min={1} value={data.level ?? (isOrdem ? 5 : 1)} onChange={(event) => patch({ level: Number(event.target.value) })} /></label>
        </div>

        {!isThreat && (classes.length > 0 || races.length > 0) ? <div className={styles.selectRow}>
          {classes.length > 0 && <label className={styles.field}><span>Classe</span><select value={data.classId ?? ''} onChange={(event) => patch({ classId: event.target.value || undefined })}><option value="">Selecione</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
          {races.length > 0 && <label className={styles.field}><span>Raça</span><select value={data.raceId ?? ''} onChange={(event) => patch({ raceId: event.target.value || undefined })}><option value="">Selecione</option>{races.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        </div> : null}

        <div className={styles.sectionHeading}><span>{isThreat ? 'Atributos da ameaça' : isOrdem ? 'Atributos do agente' : isDnd ? 'Atributos base' : 'Atributos definidos pelo Mestre'}</span><small>{coreAttributes.length} campos</small></div>
        {coreAttributes.length === 0 && <p className={styles.hint}>Este sistema ainda não tem atributos. O Mestre cria atributos e perícias nas configurações da campanha; vida, ataques e habilidades já funcionam.</p>}
        <div className={styles.attrGrid}>{coreAttributes.map((attr) => <label key={attr.id} className={styles.attrCell}><span className={styles.attrLabel}>{attr.shortLabel}</span><small>{attr.name}</small><input type="number" min={attr.min} max={attr.max} value={data.attributes?.[attr.id] ?? attr.defaultVal} onChange={(event) => setAttrValue(attr.id, Number(event.target.value))} /></label>)}</div>

        {isDnd && <fieldset className={styles.saves}><legend>Resistências em que tem proficiência</legend>{coreAttributes.map((attr) => <label key={attr.id}><input type="checkbox" checked={data.saves?.[attr.id] ?? false} onChange={(event) => patch({ saves: { ...data.saves, [attr.id]: event.target.checked } })} />{attr.name}</label>)}</fieldset>}

        <div className={styles.sectionHeading}><span>Vida e combate</span></div>
        <div className={styles.vitalsGrid}>
          <div className={styles.vitalCard} role="group" aria-label="Pontos de vida"><span>{isOrdem ? 'Pontos de vida (PV)' : 'Pontos de vida'}</span><div>{number('Vida atual', 'vitals', 'current', life.current)}<b>/</b>{number('Vida máxima', 'vitals', 'max', life.max)}</div></div>
          {isOrdem && <div className={styles.vitalCard} role="group" aria-label="Pontos de esforço"><span>Esforço (PE)</span><div>{number('Esforço atual', 'vitals', 'secondaryCurrent', data.attributes?.pe)}<b>/</b>{number('Esforço máximo', 'vitals', 'peMax')}</div></div>}
          {isOrdem && <div className={styles.vitalCard} role="group" aria-label="Sanidade"><span>Sanidade (SAN)</span><div>{number('Sanidade atual', 'vitals', 'secondaryMax', data.attributes?.sanidade)}<b>/</b>{number('Sanidade máxima', 'vitals', 'sanMax')}</div></div>}
          <label className={styles.vitalCard}><span>{isDnd ? 'Defesa (CA)' : 'Defesa'}</span>{number('Defesa', 'combat', 'defense', data.attributes?.ac)}</label>
          <label className={styles.vitalCard}><span>{isOrdem ? 'Bônus extra de iniciativa' : 'Bônus de iniciativa'}</span>{number('Bônus de iniciativa', 'combat', 'initiative', undefined, isDnd ? `Automático: ${signed(modifierOf(data.attributes?.dex ?? 10))}` : '0')}</label>
          <label className={styles.vitalCard}><span>Deslocamento em metros</span>{number('Deslocamento em metros', 'combat', 'movement')}</label>
          {isDnd && <label className={styles.vitalCard}><span>Bônus de proficiência</span>{number('Bônus de proficiência', 'combat', 'proficiency', undefined, `Automático: ${signed(proficiencyOf({ level: data.level }))}`)}</label>}
        </div>
      </div>}

      {activeTab === 'skills' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.skills}><div className={styles.sectionHeading}><span>{isThreat ? 'Resistências e perícias' : isOrdem ? 'Perícias do agente' : isDnd ? 'Perícias e proficiências' : 'Perícias personalizadas'}</span><small>{Object.values(data.skills ?? {}).filter(Boolean).length} marcadas</small></div>{skills.length === 0 && <p className={styles.hint}>Este sistema ainda não tem perícias.</p>}<div className={styles.skills}>{visibleSkills.map((skill) => {
        const training = trainingOf(system, data, skill.id);
        const marked = training > 0 || Boolean(data.skills?.[skill.id]);
        return <div key={skill.id} className={`${styles.skillRow} ${marked ? styles.skillRowChecked : ''}`}>
          {system === 'CUSTOM' && <input type="checkbox" checked={data.skills?.[skill.id] ?? false} aria-label={`Marcar ${skill.name}`} onChange={(event) => patch({ skills: { ...data.skills, [skill.id]: event.target.checked } })} />}
          <span>{skill.name}{skill.linkedAttr && <small> {attributes.find((attr) => attr.id === skill.linkedAttr)?.shortLabel ?? skill.linkedAttr}</small>}</span>
          {system === 'CUSTOM'
            ? <input type="number" value={data.training?.[skill.id] ?? ''} placeholder="0" aria-label={`Bônus de ${skill.name}`} onChange={(event) => setTraining(skill.id, Math.trunc(Number(event.target.value)))} />
            : <select value={training} aria-label={`Treino em ${skill.name}`} onChange={(event) => setTraining(skill.id, Number(event.target.value))}>{levels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          <RollButton expression={skillRoll(system, data, skill, attributes)} label={skill.name}><span className="sr-only">Rolar {skill.name}</span>{signed(skillBonus(system, data, skill, attributes))}</RollButton>
        </div>;
      })}</div>{skills.length > 12 && <Button variant="ghost" size="sm" onClick={() => setShowAllSkills((value) => !value)}>{showAllSkills ? 'Mostrar menos' : `Mostrar todas (${skills.length})`}</Button>}</div>}

      {activeTab === 'abilities' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.abilities}>
        <div className={styles.sectionHeading}><span>Ataques</span><small>{(data.attacks ?? []).length} itens</small></div>
        <div className={styles.addRow}><input aria-label="Nome do ataque novo" value={newAttack} onChange={(event) => setNewAttack(event.target.value)} placeholder="Ex.: Espada longa" onKeyDown={(event) => event.key === 'Enter' && addAttack()} /><Button icon={<Plus size={14} />} size="sm" onClick={addAttack}>Adicionar</Button></div>
        {(data.attacks ?? []).length > 0 && <div className={styles.itemList}>{data.attacks!.map((attack) => <article key={attack.id} className={styles.itemCard}>
          <div className={styles.attack}>
            <label>Nome<input value={attack.name} onChange={(event) => updateAttack(attack.id, { name: event.target.value })} /></label>
            {isOrdem && <label>Teste<select value={attack.test ?? 'luta'} onChange={(event) => updateAttack(attack.id, { test: event.target.value })}><option value="luta">Luta</option><option value="pontaria">Pontaria</option></select></label>}
            <label>{isDnd ? 'Bônus para acertar' : 'Bônus extra'}<input type="number" value={attack.bonus ?? ''} placeholder="0" onChange={(event) => updateAttack(attack.id, { bonus: event.target.value === '' ? undefined : Math.trunc(Number(event.target.value)) })} /></label>
            <label>Dano<input value={attack.damage ?? ''} placeholder="1d8+3" aria-invalid={Boolean(attack.damage?.trim()) && !parseDice(attack.damage!)} onChange={(event) => updateAttack(attack.id, { damage: event.target.value })} /></label>
            <label>Alcance e detalhes<input value={attack.notes ?? ''} onChange={(event) => updateAttack(attack.id, { notes: event.target.value })} /></label>
          </div>
          <div className={styles.itemActions}><button type="button" onClick={() => patch({ attacks: data.attacks!.filter((item) => item.id !== attack.id) })} aria-label={`Remover ${attack.name}`}><Trash2 size={13} /></button></div>
        </article>)}</div>}
        {isDnd && <details className={styles.slots}><summary>Espaços de magia por dia</summary><div>{Array.from({ length: 9 }, (_, index) => String(index + 1)).map((level) => <label key={level}>{level}º<input type="number" min={0} max={20} value={data.slots?.[level]?.max ?? 0} onChange={(event) => { const max = Math.max(0, Math.trunc(Number(event.target.value))); patch({ slots: { ...data.slots, [level]: { max, used: Math.min(max, data.slots?.[level]?.used ?? 0) } } }); }} /></label>)}</div></details>}
        <div className={styles.sectionHeading}><span>{isThreat ? 'Ações, poderes e ataques' : isOrdem ? 'Poderes e rituais' : isDnd ? 'Características e talentos' : 'Habilidades personalizadas'}</span><small>{(data.abilities ?? []).length} itens</small></div><div className={styles.addRow}><input aria-label="Nome da habilidade nova" value={newAbility} onChange={(event) => setNewAbility(event.target.value)} placeholder={isThreat ? 'Nome da ação ou ataque' : isOrdem ? 'Nome do poder ou ritual' : isDnd ? 'Nome da característica ou talento' : 'Nome da habilidade'} onKeyDown={(event) => event.key === 'Enter' && addAbility()} /><Button icon={<Plus size={14} />} size="sm" onClick={addAbility}>Adicionar</Button></div>{(data.abilities ?? []).length === 0 ? <EmptyState title="Nenhuma habilidade registrada" description="Adicione poderes, talentos, rituais ou capacidades especiais." /> : <div className={styles.itemList}>{data.abilities?.map((item, index) => <article key={item.id} className={styles.itemCard}><div className={styles.itemEditor}><input className={styles.itemInput} value={item.name} onChange={(event) => updateAbility(item.id, { name: event.target.value })} aria-label="Nome da habilidade" /><textarea className={styles.itemTextarea} value={item.description ?? ''} onChange={(event) => updateAbility(item.id, { description: event.target.value })} placeholder="Descrição, efeito e detalhes" aria-label="Descrição da habilidade" /><div className={styles.itemMetaRow}><label>Usos <input type="number" min={0} value={usesMaxOf(item)} onChange={(event) => { const max = Math.max(0, Math.trunc(Number(event.target.value))); updateAbility(item.id, { usesMax: max, uses: max }); }} /></label>{usesMaxOf(item) > 0 && <label>Voltam em <select value={item.recharge ?? 'long'} onChange={(event) => updateAbility(item.id, { recharge: event.target.value === 'short' ? 'short' : 'long' })}><option value="long">{REST_LABELS[system].long}</option><option value="short">{REST_LABELS[system].short}</option></select></label>}</div></div><div className={styles.itemActions}><button type="button" onClick={() => moveAbility(item.id, -1)} disabled={index === 0} aria-label="Mover habilidade para cima"><ArrowUp size={13} /></button><button type="button" onClick={() => moveAbility(item.id, 1)} disabled={index === (data.abilities?.length ?? 1) - 1} aria-label="Mover habilidade para baixo"><ArrowDown size={13} /></button><button type="button" onClick={() => removeAbility(item.id)} aria-label="Remover habilidade"><Trash2 size={13} /></button></div></article>)}</div>}</div>}

      {activeTab === 'inventory' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.inventory}><div className={styles.sectionHeading}><span>{isOrdem ? 'Equipamento e itens' : isDnd ? 'Equipamento' : 'Inventário'}</span><small>{(data.inventory ?? []).length} itens</small></div><div className={styles.addRow}><input value={newItem} onChange={(event) => setNewItem(event.target.value)} placeholder="Nome do item" aria-label="Nome do item novo" onKeyDown={(event) => event.key === 'Enter' && addInventoryItem()} /><Button icon={<Plus size={14} />} size="sm" onClick={addInventoryItem}>Adicionar</Button></div>{(data.inventory ?? []).length === 0 ? <EmptyState title="Inventário vazio" description="Registre armas, equipamentos, artefatos e outros itens importantes." /> : <div className={styles.itemList}>{data.inventory?.map((item, index) => <article key={item.id} className={styles.itemCard}><div className={styles.itemEditor}><input className={styles.itemInput} value={item.name} onChange={(event) => updateInventoryItem(item.id, { name: event.target.value })} aria-label="Nome do item" /><textarea className={styles.itemTextarea} value={item.description ?? ''} onChange={(event) => updateInventoryItem(item.id, { description: event.target.value })} placeholder="Descrição e observações" aria-label="Descrição do item" /><div className={styles.itemMetaRow}><label>Quantidade <input type="number" min={0} value={item.quantity ?? 1} onChange={(event) => updateInventoryItem(item.id, { quantity: Number(event.target.value) })} /></label><label>Usos <input type="number" min={0} value={item.uses ?? 0} onChange={(event) => updateInventoryItem(item.id, { uses: Number(event.target.value) })} /></label></div></div><div className={styles.itemActions}><button type="button" onClick={() => moveInventoryItem(item.id, -1)} disabled={index === 0} aria-label="Mover item para cima"><ArrowUp size={13} /></button><button type="button" onClick={() => moveInventoryItem(item.id, 1)} disabled={index === (data.inventory?.length ?? 1) - 1} aria-label="Mover item para baixo"><ArrowDown size={13} /></button><button type="button" onClick={() => removeInventoryItem(item.id)} aria-label="Remover item"><Trash2 size={13} /></button></div></article>)}</div>}</div>}

      {activeTab === 'notes' && <div className={styles.tabContent} role="tabpanel" aria-label={TAB_LABELS.notes}><div className={styles.sectionHeading}><span>Anotações da ficha</span><small>ficam nesta ficha</small></div><textarea className={styles.notes} value={data.notes ?? ''} onChange={(event) => patch({ notes: event.target.value })} placeholder={isOrdem ? 'Anote pistas, condições, exposição paranormal e observações do agente...' : isDnd ? 'Anote magias, condições, objetivos e detalhes da aventura...' : 'Registre qualquer informação adicional da ficha...'} /></div>}
    </section>
  );
}
