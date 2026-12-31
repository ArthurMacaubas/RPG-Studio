'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { customSystemApi } from '@/lib/api';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import type { CampaignAttributeDef, CampaignSkillDef, CampaignClassDef, CampaignRaceDef } from '@/types';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
import { Tabs } from '@/components/ui/Tabs';
import styles from './CustomSystemBuilder.module.css';

type Tab = 'attributes' | 'skills' | 'classes' | 'races';

const TABS: { id: Tab; label: string }[] = [
  { id: 'attributes', label: 'Atributos' },
  { id: 'skills', label: 'Perícias' },
  { id: 'classes', label: 'Classes' },
  { id: 'races', label: 'Raças' }
];

export function CustomSystemBuilder({ campaignId }: { campaignId: string }) {
  const [attributes, setAttributes] = useState<CampaignAttributeDef[]>([]);
  const [skills, setSkills] = useState<CampaignSkillDef[]>([]);
  const [classes, setClasses] = useState<CampaignClassDef[]>([]);
  const [races, setRaces] = useState<CampaignRaceDef[]>([]);

  const [attrName, setAttrName] = useState('');
  const [attrShort, setAttrShort] = useState('');
  const [attrMax, setAttrMax] = useState(100);
  const [skillName, setSkillName] = useState('');
  const [className, setClassName] = useState('');
  const [raceName, setRaceName] = useState('');

  const run = useAction();
  const confirm = useConfirm();

  async function refresh() {
    await run(async () => {
      const [a, s, c, r] = await Promise.all([
        customSystemApi.listAttributes(campaignId),
        customSystemApi.listSkills(campaignId),
        customSystemApi.listClasses(campaignId),
        customSystemApi.listRaces(campaignId)
      ]);
      setAttributes(a);
      setSkills(s);
      setClasses(c);
      setRaces(r);
    }, 'Não foi possível carregar o sistema');
  }

  async function remove(name: string, work: () => Promise<unknown>) {
    if (!(await confirm({ title: `Excluir “${name}”?`, message: 'Sai das fichas que usam este item. Não dá para desfazer.', confirmLabel: 'Excluir' }))) return;
    if (await run(work, 'Não foi possível excluir', 'Item excluído')) await refresh();
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function addAttribute() {
    if (!attrName.trim()) return;
    if (!(await run(() => customSystemApi.createAttribute(campaignId, {
      name: attrName.trim(),
      shortLabel: attrShort.trim() || undefined,
      max: attrMax
    }), 'Não foi possível adicionar'))) return;
    setAttrName('');
    setAttrShort('');
    setAttrMax(100);
    refresh();
  }

  async function addSkill() {
    if (!skillName.trim()) return;
    if (!(await run(() => customSystemApi.createSkill(campaignId, { name: skillName.trim() }), 'Não foi possível adicionar'))) return;
    setSkillName('');
    refresh();
  }

  async function addClass() {
    if (!className.trim()) return;
    if (!(await run(() => customSystemApi.createClass(campaignId, { name: className.trim() }), 'Não foi possível adicionar'))) return;
    setClassName('');
    refresh();
  }

  async function addRace() {
    if (!raceName.trim()) return;
    if (!(await run(() => customSystemApi.createRace(campaignId, { name: raceName.trim() }), 'Não foi possível adicionar'))) return;
    setRaceName('');
    refresh();
  }

  const lists = {
    attributes: { items: attributes.map((item) => ({ ...item, meta: `${item.shortLabel ? `${item.shortLabel}, ` : ''}${item.min} a ${item.max}` })), remove: customSystemApi.removeAttribute, empty: 'Nenhum atributo ainda.' },
    skills: { items: skills.map((item) => ({ ...item, meta: '' })), remove: customSystemApi.removeSkill, empty: 'Nenhuma perícia ainda.' },
    classes: { items: classes.map((item) => ({ ...item, meta: '' })), remove: customSystemApi.removeClass, empty: 'Nenhuma classe ainda.' },
    races: { items: races.map((item) => ({ ...item, meta: '' })), remove: customSystemApi.removeRace, empty: 'Nenhuma raça ainda.' }
  };
  const forms = {
    skills: { label: 'Nome da perícia', value: skillName, set: setSkillName, add: addSkill },
    classes: { label: 'Nome da classe', value: className, set: setClassName, add: addClass },
    races: { label: 'Nome da raça', value: raceName, set: setRaceName, add: addRace }
  };

  return (
    <Panel title="Sistema próprio">
      <p className={styles.hint}>O que aparece nas fichas de personagens, NPCs e ameaças desta campanha.</p>
      <Tabs label="Partes do sistema" tabs={TABS.map(({ id, label }) => {
        const list = lists[id];
        const form = id === 'attributes' ? null : forms[id];
        return { id, label, content: (
          <div className={styles.list}>
            {list.items.length === 0 && <p className={styles.hint}>{list.empty}</p>}
            {list.items.map((item) => (
              <div key={item.id} className={rows.row}>
                <span className={rows.main}><strong>{item.name}</strong></span>
                <span className={styles.meta}>{item.meta}</span>
                <button type="button" className={rows.icon} onClick={() => void remove(item.name, () => list.remove(campaignId, item.id))} aria-label={`Excluir ${item.name}`}><Trash2 size={14} /></button>
              </div>
            ))}
            {form ? (
              <form className={styles.add} onSubmit={(event) => { event.preventDefault(); void form.add(); }}>
                <input className={rows.input} placeholder={form.label} aria-label={form.label} value={form.value} onChange={(event) => form.set(event.target.value)} />
                <Button type="submit" variant="secondary" size="sm" disabled={!form.value.trim()}>Adicionar</Button>
              </form>
            ) : (
              <form className={styles.add} onSubmit={(event) => { event.preventDefault(); void addAttribute(); }}>
                <input className={rows.input} placeholder="Nome, como Sanidade" aria-label="Nome do atributo" value={attrName} onChange={(event) => setAttrName(event.target.value)} />
                <input className={`${rows.input} ${styles.small}`} placeholder="SAN" aria-label="Sigla" value={attrShort} onChange={(event) => setAttrShort(event.target.value)} />
                <input className={`${rows.input} ${styles.small}`} type="number" aria-label="Valor máximo" value={attrMax} onChange={(event) => setAttrMax(Number(event.target.value))} />
                <Button type="submit" variant="secondary" size="sm" disabled={!attrName.trim()}>Adicionar</Button>
              </form>
            )}
          </div>
        ) };
      })} />
    </Panel>
  );
}
