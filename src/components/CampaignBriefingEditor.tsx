'use client';

import { useEffect, useState } from 'react';
import { briefingApi, type CampaignBriefingAdmin } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { useToast } from '@/components/ui/ToastProvider';
import fields from './formFields.module.css';

const MAX_BODY_LENGTH = 20000;

export function CampaignBriefingEditor({ campaignId }: { campaignId: string }) {
  const [briefing, setBriefing] = useState<CampaignBriefingAdmin | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    briefingApi.get(campaignId).then(({ briefing: current }) => {
      if (!active) return;
      setBriefing(current);
      setTitle(current?.title ?? '');
      setBody(current?.body ?? '');
    }).catch((error) => {
      if (active) toast({ tone: 'error', title: 'Briefing indisponível', message: error instanceof Error ? error.message : 'Tente novamente.' });
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [campaignId, toast]);

  async function save() {
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const saved = await briefingApi.save(campaignId, { title, body });
      setBriefing(saved);
      setTitle(saved.title);
      setBody(saved.body);
      toast({ tone: 'success', title: 'Briefing salvo', message: saved.isPublished ? 'A versão publicada foi atualizada.' : 'O briefing continua privado até você publicá-lo.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível salvar o briefing', message: error instanceof Error ? error.message : 'Tente novamente.' });
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished() {
    if (!briefing) return;
    setSaving(true);
    try {
      const updated = await briefingApi.setPublished(campaignId, !briefing.isPublished);
      setBriefing(updated);
      toast({ tone: updated.isPublished ? 'success' : 'info', title: updated.isPublished ? 'Briefing publicado' : 'Briefing retirado', message: updated.isPublished ? 'Jogadores autorizados já podem receber esta mensagem.' : 'O briefing voltou a ser privado.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível alterar a publicação', message: error instanceof Error ? error.message : 'Tente novamente.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Mensagem para os jogadores" action={briefing ? <Badge tone={briefing.isPublished ? 'success' : 'neutral'}>{briefing.isPublished ? 'Publicada' : 'Rascunho'}</Badge> : undefined}>
      {loading ? <p>Carregando</p> : (
        <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className={fields.field}><label className={fields.label} htmlFor="briefing-title">Título</label><input id="briefing-title" className={fields.input} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="Antes da próxima sessão" required /></div>
          <div className={fields.field}><label className={fields.label} htmlFor="briefing-body">Mensagem ({body.length.toLocaleString('pt-BR')} de {MAX_BODY_LENGTH.toLocaleString('pt-BR')} caracteres)</label><textarea id="briefing-body" className={fields.textarea} value={body} onChange={(event) => setBody(event.target.value)} maxLength={MAX_BODY_LENGTH} rows={5} placeholder="O que eles já podem saber. Suas anotações não vão junto." required /></div>
          <div className={fields.actions}>
            {briefing && <Button type="button" variant={briefing.isPublished ? 'ghost' : 'secondary'} size="sm" onClick={() => void togglePublished()} disabled={saving}>{briefing.isPublished ? 'Retirar do ar' : 'Publicar mensagem'}</Button>}
            <Button type="submit" size="sm" disabled={saving || !title.trim() || !body.trim()}>{briefing?.isPublished ? 'Salvar mensagem' : 'Salvar rascunho'}</Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
