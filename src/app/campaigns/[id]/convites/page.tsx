'use client';

import { useParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { CampaignInviteItem, CampaignMemberItem, invitesApi, membersApi } from '@/lib/api';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { plural } from '@/lib/plural';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
import fields from '@/components/formFields.module.css';
import styles from './page.module.css';

const STATUS_LABELS: Record<CampaignInviteItem['status'], string> = { PENDING: 'Pendente', ACCEPTED: 'Aceito', EXPIRED: 'Expirado', REVOKED: 'Revogado' };

export default function CampaignInvitesPage() {
  const campaignId = useParams<{ id: string }>()?.id ?? '';
  const [invites, setInvites] = useState<CampaignInviteItem[]>([]);
  const [members, setMembers] = useState<CampaignMemberItem[]>([]);
  const [email, setEmail] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('14');
  const [lastLink, setLastLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const confirm = useConfirm();
  const { toast } = useToast();

  const pendingCount = useMemo(() => invites.filter((invite) => invite.status === 'PENDING').length, [invites]);

  const load = useCallback(async () => {
    try {
      const [inviteList, memberList] = await Promise.all([invitesApi.listForCampaign(campaignId), membersApi.list(campaignId)]);
      setInvites(inviteList);
      setMembers(memberList);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os convites.');
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => { if (campaignId) void load(); }, [campaignId, load]);

  async function createInvite(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await invitesApi.create(campaignId, { inviteeEmail: email, expiresInDays: Number(expiresInDays) });
      const link = `${window.location.origin}/convites/${result.token}`;
      setLastLink(link);
      setEmail('');
      await load();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Não foi possível criar o convite.');
    } finally {
      setSubmitting(false);
    }
  }

  async function revoke(inviteId: string) {
    setError(null);
    try {
      await invitesApi.revoke(campaignId, inviteId);
      await load();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : 'Não foi possível revogar o convite.');
    }
  }

  async function removeMember(userId: string, name: string) {
    if (!(await confirm({ title: `Remover ${name}?`, message: 'O jogador perde o acesso à campanha e aos arquivos liberados só para ele.', confirmLabel: 'Remover jogador' }))) return;
    setError(null);
    try {
      await membersApi.remove(campaignId, userId);
      await load();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Não foi possível remover o jogador.');
    }
  }

  async function setAudience(userId: string, audience: CampaignMemberItem['audience']) {
    setError(null);
    try {
      await membersApi.setAudience(campaignId, userId, audience);
      await load();
    } catch (audienceError) {
      setError(audienceError instanceof Error ? audienceError.message : 'Não foi possível atualizar o grupo do jogador.');
    }
  }

  async function copyLink() {
    if (!lastLink) return;
    await navigator.clipboard.writeText(lastLink);
    toast({ tone: 'success', title: 'Link copiado' });
  }

  const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  return (
    <div>
      <PageHeader title="Convites e membros" />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.columns}>
        <Panel title="Convidar jogador">
          <form onSubmit={createInvite}>
            <div className={fields.field}><label className={fields.label} htmlFor="invite-email">E-mail do jogador</label><input id="invite-email" type="email" className={fields.input} value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
            <div className={fields.field}><label className={fields.label} htmlFor="invite-days">O convite vale por</label><select id="invite-days" className={fields.select} value={expiresInDays} onChange={(event) => setExpiresInDays(event.target.value)}><option value="7">7 dias</option><option value="14">14 dias</option><option value="30">30 dias</option></select></div>
            <Button type="submit" loading={submitting}>Gerar convite</Button>
          </form>
          {lastLink && <div className={rows.foot}><label className={styles.linkLabel} htmlFor="invite-link">Envie este link ao jogador</label><input id="invite-link" className={rows.input} readOnly value={lastLink} /><Button variant="secondary" size="sm" onClick={() => void copyLink()}>Copiar link</Button></div>}
        </Panel>
        <div className={styles.side}>
          <Panel title="Jogadores com acesso" action={<span>{members.length}</span>}>
            {members.length === 0 ? <p className={styles.muted}>{loading ? 'Carregando' : 'Ninguém aceitou um convite ainda.'}</p> : (
              <ul className={rows.rows}>{members.map((member) => (
                <li key={member.id} className={`${rows.row} ${styles.person}`}>
                  <span className={rows.main}><strong>{member.user.name}</strong><small>{member.user.email}, desde {date(member.createdAt)}</small></span>
                  <label className={styles.muted} title="Conexões marcadas como “Somente P1” aparecem só para quem está neste grupo.">Grupo de segredos <select className={rows.input} value={member.audience ?? ''} onChange={(event) => void setAudience(member.userId, event.target.value ? event.target.value as CampaignMemberItem['audience'] : null)}><option value="">Nenhum</option><option value="P1">P1</option><option value="P2">P2</option><option value="P3">P3</option><option value="P4">P4</option></select></label>
                  <Button variant="ghost" size="sm" onClick={() => void removeMember(member.userId, member.user.name)}>Remover</Button>
                </li>
              ))}</ul>
            )}
          </Panel>
          <Panel title="Convites enviados" action={pendingCount > 0 ? <span>{plural(pendingCount, 'sem resposta', 'sem resposta')}</span> : undefined}>
            {invites.length === 0 ? <p className={styles.muted}>{loading ? 'Carregando' : 'Nenhum convite enviado.'}</p> : (
              <ul className={rows.rows}>{invites.map((invite) => (
                <li key={invite.id} className={rows.row}>
                  <span className={rows.main}><strong>{invite.inviteeEmail}</strong><small>Enviado em {date(invite.createdAt)}, vale até {date(invite.expiresAt)}</small></span>
                  <Badge tone={invite.status === 'PENDING' ? 'warning' : invite.status === 'ACCEPTED' ? 'success' : 'neutral'}>{STATUS_LABELS[invite.status]}</Badge>
                  {invite.status === 'PENDING' && <Button variant="ghost" size="sm" onClick={() => void revoke(invite.id)}>Revogar</Button>}
                </li>
              ))}</ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
