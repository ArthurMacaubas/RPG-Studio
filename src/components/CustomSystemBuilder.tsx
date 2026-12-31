'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { customSystemApi } from '@/lib/api';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import type { CampaignAttributeDef, CampaignSkillDef, CampaignClassDef, CampaignRaceDef } from '@/types';
import styles from './CustomSystemBuilder.module.css';

type Tab = 'attributes' | 'skills' | 'classes' | 'races';

const TABS: { id: Tab; label: string }[] = [
  { id: 'attributes', label: 'Atributos' },
  { id: 'skills', label: 'Perícias' },
  { id: 'classes', label: 'Classes' },
  { id: 'races', label: 'Raças' }
];

export function CustomSystemBuilder({ campaignId }: { campaignId: string }) {
  const [tab, setTab] = useState<Tab>('attributes');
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

  return (
    <div className={styles.panel}>
      <div className={styles.panelTitle}>Sistema personalizado</div>
      <div className={styles.panelHint}>
        Defina os atributos, perícias, classes e raças usados nas fichas de NPCs e Personagens desta campanha.
      </div>

      <div className={styles.tabs}>
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`${styles.tab} ${tab === t.id ? styles.tabActive : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'attributes' && (
        <>
          <div className={styles.list}>
            {attributes.length === 0 && <div className={styles.emptyRow}>Nenhum atributo criado ainda.</div>}
            {attributes.map((a) => (
              <div key={a.id} className={styles.row}>
                <span className={styles.rowName}>{a.name}</span>
                <span className={styles.rowMeta}>
                  {a.shortLabel ?? '—'} · {a.min}–{a.max}
                </span>
                <span className={styles.rowSpacer} />
                <button
                  className={styles.deleteButton}
                  onClick={() => void remove(a.name, () => customSystemApi.removeAttribute(campaignId, a.id))}
                  aria-label={`Excluir atributo ${a.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <div className={styles.newRow}>
            <input className={styles.input} placeholder="Nome (ex: Sanidade)" aria-label="Nome do atributo" value={attrName} onChange={(e) => setAttrName(e.target.value)} />
            <input className={styles.smallInput} placeholder="SAN" aria-label="Sigla" value={attrShort} onChange={(e) => setAttrShort(e.target.value)} />
            <input
              className={styles.smallInput}
              type="number"
              placeholder="Máx." aria-label="Valor máximo"
              value={attrMax}
              onChange={(e) => setAttrMax(Number(e.target.value))}
            />
            <button className={styles.addButton} onClick={addAttribute} disabled={!attrName.trim()}>
              Adicionar
            </button>
          </div>
        </>
      )}

      {tab === 'skills' && (
        <>
          <div className={styles.list}>
            {skills.length === 0 && <div className={styles.emptyRow}>Nenhuma perícia criada ainda.</div>}
            {skills.map((s) => (
              <div key={s.id} className={styles.row}>
                <span className={styles.rowName}>{s.name}</span>
                <span className={styles.rowSpacer} />
                <button
                  className={styles.deleteButton}
                  onClick={() => void remove(s.name, () => customSystemApi.removeSkill(campaignId, s.id))}
                  aria-label={`Excluir perícia ${s.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <div className={styles.newRow}>
            <input className={styles.input} placeholder="Nome da perícia" aria-label="Nome da perícia" value={skillName} onChange={(e) => setSkillName(e.target.value)} />
            <button className={styles.addButton} onClick={addSkill} disabled={!skillName.trim()}>
              Adicionar
            </button>
          </div>
        </>
      )}

      {tab === 'classes' && (
        <>
          <div className={styles.list}>
            {classes.length === 0 && <div className={styles.emptyRow}>Nenhuma classe criada ainda.</div>}
            {classes.map((c) => (
              <div key={c.id} className={styles.row}>
                <span className={styles.rowName}>{c.name}</span>
                <span className={styles.rowSpacer} />
                <button
                  className={styles.deleteButton}
                  onClick={() => void remove(c.name, () => customSystemApi.removeClass(campaignId, c.id))}
                  aria-label={`Excluir classe ${c.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <div className={styles.newRow}>
            <input className={styles.input} placeholder="Nome da classe" aria-label="Nome da classe" value={className} onChange={(e) => setClassName(e.target.value)} />
            <button className={styles.addButton} onClick={addClass} disabled={!className.trim()}>
              Adicionar
            </button>
          </div>
        </>
      )}

      {tab === 'races' && (
        <>
          <div className={styles.list}>
            {races.length === 0 && <div className={styles.emptyRow}>Nenhuma raça criada ainda.</div>}
            {races.map((r) => (
              <div key={r.id} className={styles.row}>
                <span className={styles.rowName}>{r.name}</span>
                <span className={styles.rowSpacer} />
                <button
                  className={styles.deleteButton}
                  onClick={() => void remove(r.name, () => customSystemApi.removeRace(campaignId, r.id))}
                  aria-label={`Excluir raça ${r.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <div className={styles.newRow}>
            <input className={styles.input} placeholder="Nome da raça" aria-label="Nome da raça" value={raceName} onChange={(e) => setRaceName(e.target.value)} />
            <button className={styles.addButton} onClick={addRace} disabled={!raceName.trim()}>
              Adicionar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
