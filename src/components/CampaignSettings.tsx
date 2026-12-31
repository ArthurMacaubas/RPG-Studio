'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { CoverPicker } from '@/components/CoverPicker';
import { Panel } from '@/components/ui/Panel';
import { useAction } from '@/hooks/useAction';
import { campaignsApi } from '@/lib/api';
import type { Campaign } from '@/types';
import fieldStyles from './formFields.module.css';
import styles from './CampaignSettings.module.css';

export function CampaignDetailsForm({ campaign, onSaved }: { campaign: Campaign; onSaved: (campaign: Campaign) => void }) {
  const router = useRouter();
  const run = useAction();
  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description ?? '');
  const [busy, setBusy] = useState(false);
  const changed = name.trim() !== campaign.name || description.trim() !== (campaign.description ?? '');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    await run(async () => {
      onSaved(await campaignsApi.update(campaign.id, { name, description }));
      router.refresh();
    }, 'Não foi possível salvar a campanha', 'Campanha salva');
    setBusy(false);
  }

  return (
    <Panel title="Campanha">
      <form onSubmit={submit}>
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor="campaign-name">Nome</label>
          <input id="campaign-name" className={fieldStyles.input} value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} disabled={campaign.isArchived} />
        </div>
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor="campaign-description">Descrição (os jogadores também veem)</label>
          <textarea id="campaign-description" className={fieldStyles.textarea} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} disabled={campaign.isArchived} />
        </div>
        <Button type="submit" size="sm" loading={busy} disabled={campaign.isArchived || !changed || !name.trim()}>Salvar</Button>
      </form>
    </Panel>
  );
}

/** Capa e cor valem para a tela inicial, o menu e o que os jogadores veem. Cada escolha é gravada na hora. */
export function CampaignCoverPanel({ campaign, onSaved }: { campaign: Campaign; onSaved: (campaign: Campaign) => void }) {
  const router = useRouter();
  const run = useAction();
  const [draft, setDraft] = useState<string | null>(null);

  async function save(coverImage: string) {
    setDraft(coverImage);
    await run(async () => {
      onSaved(await campaignsApi.update(campaign.id, { coverImage }));
      router.refresh();
    }, 'Não foi possível trocar a capa');
    setDraft(null);
  }

  return <Panel title="Capa e cor"><CoverPicker value={draft ?? campaign.coverImage} seed={campaign.id} disabled={campaign.isArchived || draft !== null} onChange={(value) => void save(value)} /></Panel>;
}

export function CampaignLifecycle({ campaign, onChanged }: { campaign: Campaign; onChanged: (campaign: Campaign) => void }) {
  const router = useRouter();
  const run = useAction();
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [busy, setBusy] = useState(false);

  async function setArchived(isArchived: boolean) {
    if (isArchived && !(await confirm({ title: 'Arquivar campanha?', message: 'Ela sai da lista de campanhas e os jogadores perdem o acesso até você restaurar. Nada é apagado.', confirmLabel: 'Arquivar', danger: false }))) return;
    setBusy(true);
    await run(async () => {
      onChanged(await campaignsApi.update(campaign.id, { isArchived }));
      router.refresh();
    }, isArchived ? 'Não foi possível arquivar' : 'Não foi possível restaurar', isArchived ? 'Campanha arquivada' : 'Campanha restaurada');
    setBusy(false);
  }

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (typedName.trim() !== campaign.name) return;
    setBusy(true);
    if (await run(() => campaignsApi.remove(campaign.id), 'Não foi possível excluir a campanha', 'Campanha excluída')) {
      router.replace('/');
      router.refresh();
      return;
    }
    setBusy(false);
  }

  return (
    <Panel title={campaign.isArchived ? 'Campanha arquivada' : 'Arquivar ou excluir'}>
      <p className={styles.hint}>
        {campaign.isArchived
          ? 'Ela está fora da lista de campanhas e os jogadores não têm acesso.'
          : 'Arquivar guarda a campanha e pode ser desfeito. Excluir apaga tudo, para sempre.'}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void setArchived(!campaign.isArchived)}>{campaign.isArchived ? 'Restaurar campanha' : 'Arquivar campanha'}</Button>
        <Button variant="danger" size="sm" disabled={busy} onClick={() => { setTypedName(''); setDeleting(true); }}>Excluir campanha</Button>
      </div>

      {deleting && (
        <Modal title="Excluir campanha para sempre?" description="Arquivos, anexos, quadro, sessões e fichas dos jogadores serão apagados. Não dá para desfazer." onClose={() => setDeleting(false)}>
          <form onSubmit={remove}>
            <p className={styles.hint}>Quer guardar uma cópia? <Link href={`/campaigns/${campaign.id}/importar-exportar` as never}>Exporte a campanha</Link> antes.</p>
            <div className={fieldStyles.field}>
              <label className={fieldStyles.label} htmlFor="delete-name">Para confirmar, digite “{campaign.name}”</label>
              <input id="delete-name" className={fieldStyles.input} value={typedName} onChange={(event) => setTypedName(event.target.value)} autoComplete="off" autoFocus />
            </div>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => setDeleting(false)}>Cancelar</Button>
              <Button type="submit" variant="danger" loading={busy} disabled={typedName.trim() !== campaign.name}>Excluir para sempre</Button>
            </div>
          </form>
        </Modal>
      )}
    </Panel>
  );
}
