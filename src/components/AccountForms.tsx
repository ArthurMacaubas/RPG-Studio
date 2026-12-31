'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { useAction } from '@/hooks/useAction';
import { authApi } from '@/lib/api';
import fieldStyles from './formFields.module.css';

export function AccountForms({ name: savedName, email }: { name: string; email: string }) {
  const router = useRouter();
  const run = useAction();
  const [name, setName] = useState(savedName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState<'name' | 'password' | null>(null);

  async function saveName(event: FormEvent) {
    event.preventDefault();
    setBusy('name');
    if (await run(() => authApi.updateName(name), 'Não foi possível salvar o nome', 'Nome salvo')) router.refresh();
    setBusy(null);
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setBusy('password');
    if (await run(() => authApi.changePassword({ currentPassword, newPassword }), 'Não foi possível trocar a senha', 'Senha trocada')) {
      setCurrentPassword('');
      setNewPassword('');
    }
    setBusy(null);
  }

  return <>
    <Panel title="Nome">
      <form onSubmit={saveName}>
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor="account-name">Como você aparece nas mesas</label>
          <input id="account-name" className={fieldStyles.input} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required minLength={2} maxLength={80} />
        </div>
        <Button type="submit" size="sm" loading={busy === 'name'} disabled={name.trim() === savedName || name.trim().length < 2}>Salvar nome</Button>
      </form>
    </Panel>
    <Panel title="Senha">
      <form onSubmit={savePassword}>
        <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor="current-password">Senha atual</label>
          <input id="current-password" type="password" className={fieldStyles.input} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required maxLength={128} />
        </div>
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor="new-password">Nova senha (8 caracteres ou mais)</label>
          <input id="new-password" type="password" className={fieldStyles.input} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} />
        </div>
        <p className={fieldStyles.label}>Ao trocar, os outros aparelhos conectados precisam entrar de novo.</p>
        <Button type="submit" size="sm" loading={busy === 'password'}>Trocar senha</Button>
      </form>
    </Panel>
  </>;
}
