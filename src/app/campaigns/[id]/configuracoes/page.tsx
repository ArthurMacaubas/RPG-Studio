'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { tagsApi, campaignsApi } from '@/lib/api';
import { CampaignDetailsForm, CampaignLifecycle } from '@/components/CampaignSettings';
import { CustomSystemBuilder } from '@/components/CustomSystemBuilder';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAction } from '@/hooks/useAction';
import type { CampaignDetail, Tag } from '@/types';
import styles from './page.module.css';

const DEFAULT_COLOR = '#7B5CFF';

export default function ConfiguracoesPage() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? '';
  const [tags, setTags] = useState<Tag[]>([]);
  const [campaign, setCampaign] = useState<CampaignDetail | null>(null);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [submitting, setSubmitting] = useState(false);
  const run = useAction();
  const confirm = useConfirm();

  async function refresh() {
    await run(async () => {
      const [tagList, detail] = await Promise.all([tagsApi.list(campaignId), campaignsApi.get(campaignId)]);
      setTags(tagList);
      setCampaign(detail);
    }, 'Não foi possível carregar as configurações');
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function createTag() {
    if (!newName.trim()) return;
    setSubmitting(true);
    if (await run(() => tagsApi.create({ campaignId, name: newName.trim(), color: newColor }), 'Não foi possível criar a tag', 'Tag criada')) {
      setNewName('');
      setNewColor(DEFAULT_COLOR);
      await refresh();
    }
    setSubmitting(false);
  }

  async function updateTag(id: string, patch: Partial<Pick<Tag, 'name' | 'color' | 'description'>>) {
    setTags((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    // O nome vazio não é gravado; recarregar devolve o anterior.
    if (patch.name !== undefined && !patch.name.trim()) return refresh();
    if (!(await run(() => tagsApi.update(id, patch), 'Não foi possível salvar a tag'))) await refresh();
  }

  async function removeTag(tag: Tag) {
    if (!(await confirm({ title: 'Excluir tag?', message: `“${tag.name}” sai de todos os arquivos que a usam. Os arquivos continuam.`, confirmLabel: 'Excluir tag' }))) return;
    if (await run(() => tagsApi.remove(tag.id), 'Não foi possível excluir a tag', 'Tag excluída')) await refresh();
  }

  return (
    <main className={styles.page}>
      <PageHeader title="Configurações" description="Nome, tags e regras desta campanha." />

      {campaign && <CampaignDetailsForm campaign={campaign} onSaved={(saved) => setCampaign({ ...campaign, ...saved })} />}

      <div className={styles.panel}>
        <div className={styles.panelTitle}>Tags</div>
        <div className={styles.panelHint}>
          Crie, edite a cor e a descrição, ou exclua as tags usadas nos arquivos desta campanha.
        </div>

        <div className={styles.accessNote}><ShieldCheck size={16} /><span>Os jogadores só veem uma tag quando ela está em um arquivo liberado para eles.</span></div>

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
                aria-label="Nome da tag"
                value={tag.name}
                onChange={(e) => setTags((prev) => prev.map((t) => (t.id === tag.id ? { ...t, name: e.target.value } : t)))}
                onBlur={(e) => updateTag(tag.id, { name: e.target.value })}
              />
              <input
                className={styles.tagDescInput}
                aria-label={`Descrição da tag ${tag.name}`}
                placeholder="Descrição opcional"
                value={tag.description ?? ''}
                onChange={(e) =>
                  setTags((prev) => prev.map((t) => (t.id === tag.id ? { ...t, description: e.target.value } : t)))
                }
                onBlur={(e) => updateTag(tag.id, { description: e.target.value })}
              />
              <button className={styles.tagDelete} onClick={() => removeTag(tag)} aria-label={`Excluir tag ${tag.name}`}>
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

      {campaign?.system === 'CUSTOM' && <CustomSystemBuilder campaignId={campaignId} />}

      {campaign && <CampaignLifecycle campaign={campaign} onChanged={(saved) => setCampaign({ ...campaign, ...saved })} />}
    </main>
  );
}
