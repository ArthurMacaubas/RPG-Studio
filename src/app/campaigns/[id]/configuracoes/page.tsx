'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { tagsApi, campaignsApi } from '@/lib/api';
import { CampaignCoverPanel, CampaignDetailsForm, CampaignLifecycle } from '@/components/CampaignSettings';
import { CustomSystemBuilder } from '@/components/CustomSystemBuilder';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAction } from '@/hooks/useAction';
import type { Campaign, CampaignDetail, Tag } from '@/types';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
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
    if (await run(() => tagsApi.create({ campaignId, name: newName.trim(), color: newColor }), 'Não foi possível criar a etiqueta', 'Etiqueta criada')) {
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
    if (!(await run(() => tagsApi.update(id, patch), 'Não foi possível salvar a etiqueta'))) await refresh();
  }

  async function removeTag(tag: Tag) {
    if (!(await confirm({ title: 'Excluir etiqueta?', message: `“${tag.name}” sai de todos os arquivos que a usam. Os arquivos continuam.`, confirmLabel: 'Excluir etiqueta' }))) return;
    if (await run(() => tagsApi.remove(tag.id), 'Não foi possível excluir a etiqueta', 'Etiqueta excluída')) await refresh();
  }

  const saved = (next: Campaign) => setCampaign((current) => current && { ...current, ...next });
  if (!campaign) return <PageSkeleton />;
  return (
    <div>
      <PageHeader title="Configurações" />
      <div className={styles.columns}>
        <div className={styles.column}>
          <CampaignDetailsForm campaign={campaign} onSaved={saved} />
          <CampaignCoverPanel campaign={campaign} onSaved={saved} />
        </div>
        <div className={styles.column}>
          <Panel title="Etiquetas" action={<span>{tags.length}</span>}>
            {tags.length === 0 && <p className={styles.muted}>Nenhuma ainda. O jogador só vê uma etiqueta quando ela está em um arquivo liberado para ele.</p>}
            <ul className={rows.rows}>
              {tags.map((tag) => (
                <li key={tag.id} className={rows.row}>
                  <input type="color" className={rows.color} value={tag.color} onChange={(event) => updateTag(tag.id, { color: event.target.value })} aria-label={`Cor da etiqueta ${tag.name}`} />
                  <input className={rows.quiet} aria-label="Nome da etiqueta" value={tag.name} onChange={(event) => setTags((prev) => prev.map((item) => (item.id === tag.id ? { ...item, name: event.target.value } : item)))} onBlur={(event) => updateTag(tag.id, { name: event.target.value })} />
                  <input className={rows.quiet} aria-label={`Descrição da etiqueta ${tag.name}`} placeholder="Descrição" value={tag.description ?? ''} onChange={(event) => setTags((prev) => prev.map((item) => (item.id === tag.id ? { ...item, description: event.target.value } : item)))} onBlur={(event) => updateTag(tag.id, { description: event.target.value })} />
                  <button type="button" className={rows.icon} onClick={() => removeTag(tag)} aria-label={`Excluir etiqueta ${tag.name}`}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
            <form className={rows.foot} onSubmit={(event) => { event.preventDefault(); void createTag(); }}>
              <input type="color" className={rows.color} value={newColor} onChange={(event) => setNewColor(event.target.value)} aria-label="Cor da nova etiqueta" />
              <input className={rows.input} placeholder="Nova etiqueta" aria-label="Nome da nova etiqueta" value={newName} onChange={(event) => setNewName(event.target.value)} />
              <Button type="submit" variant="secondary" size="sm" disabled={submitting || !newName.trim()}>Criar etiqueta</Button>
            </form>
          </Panel>
          {campaign.system === 'CUSTOM' && <CustomSystemBuilder campaignId={campaignId} />}
          <CampaignLifecycle campaign={campaign} onChanged={saved} />
        </div>
      </div>
    </div>
  );
}
