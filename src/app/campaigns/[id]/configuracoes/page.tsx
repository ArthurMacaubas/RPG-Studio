'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { tagsApi, campaignsApi } from '@/lib/api';
import { CustomSystemBuilder } from '@/components/CustomSystemBuilder';
import type { Tag } from '@/types';
import styles from './page.module.css';

const DEFAULT_COLOR = '#7B5CFF';

export default function ConfiguracoesPage() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? '';
  const [tags, setTags] = useState<Tag[]>([]);
  const [isCustomSystem, setIsCustomSystem] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [submitting, setSubmitting] = useState(false);

  async function refresh() {
    const [tagList, campaign] = await Promise.all([tagsApi.list(campaignId), campaignsApi.get(campaignId)]);
    setTags(tagList);
    setIsCustomSystem(campaign.system === 'CUSTOM');
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function createTag() {
    if (!newName.trim()) return;
    setSubmitting(true);
    try {
      await tagsApi.create({ campaignId, name: newName.trim(), color: newColor });
      setNewName('');
      setNewColor(DEFAULT_COLOR);
      refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateTag(id: string, patch: Partial<Pick<Tag, 'name' | 'color' | 'description'>>) {
    setTags((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    await tagsApi.update(id, patch);
  }

  async function removeTag(id: string) {
    await tagsApi.remove(id);
    refresh();
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Configurações</h1>
      <p className={styles.subtitle}>Tags e regras desta campanha.</p>

      <div className={styles.panel}>
        <div className={styles.panelTitle}>Tags</div>
        <div className={styles.panelHint}>
          Crie, edite a cor e a descrição, ou exclua as tags usadas nos arquivos desta campanha.
        </div>

        <div className={styles.accessNote}><ShieldCheck size={16} /><span><strong>Visibilidade por acesso</strong> Tags só aparecem para jogadores quando estão vinculadas a pelo menos um arquivo que eles podem visualizar. O catálogo completo continua disponível para o Mestre.</span></div>

        <div className={styles.tagList}>
          {tags.length === 0 && <div className={styles.emptyRow}>Nenhuma tag criada ainda.</div>}
          {tags.map((tag) => (
            <div key={tag.id} className={styles.tagRow}>
              <input
                type="color"
                className={styles.colorDot}
                value={tag.color}
                onChange={(e) => updateTag(tag.id, { color: e.target.value })}
                aria-label={`Cor da tag ${tag.name}`}
              />
              <input
                className={styles.tagNameInput}
                value={tag.name}
                onChange={(e) => setTags((prev) => prev.map((t) => (t.id === tag.id ? { ...t, name: e.target.value } : t)))}
                onBlur={(e) => updateTag(tag.id, { name: e.target.value })}
              />
              <input
                className={styles.tagDescInput}
                placeholder="Descrição opcional"
                value={tag.description ?? ''}
                onChange={(e) =>
                  setTags((prev) => prev.map((t) => (t.id === tag.id ? { ...t, description: e.target.value } : t)))
                }
                onBlur={(e) => updateTag(tag.id, { description: e.target.value })}
              />
              <button className={styles.tagDelete} onClick={() => removeTag(tag.id)} aria-label={`Excluir tag ${tag.name}`}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className={styles.newTagRow}>
          <input
            type="color"
            className={styles.colorInput}
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            aria-label="Cor da nova tag"
          />
          <input
            className={styles.nameInput}
            placeholder="Nome da nova tag"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createTag()}
          />
          <button className={styles.addButton} onClick={createTag} disabled={submitting || !newName.trim()}>
            <Plus size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
            Criar tag
          </button>
        </div>
      </div>

      {isCustomSystem && <CustomSystemBuilder campaignId={campaignId} />}
    </main>
  );
}
