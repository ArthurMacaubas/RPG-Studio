'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Modal } from '@/components/Modal';
import { Button } from './Button';
import styles from './Confirm.module.css';

type ConfirmInput = { title: string; message: string; confirmLabel: string; cancelLabel?: string; danger?: boolean };
type Pending = ConfirmInput & { resolve: (accepted: boolean) => void };

const ConfirmContext = createContext<((input: ConfirmInput) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = useCallback((input: ConfirmInput) => new Promise<boolean>((resolve) => setPending({ ...input, resolve })), []);

  function answer(accepted: boolean) {
    pending?.resolve(accepted);
    setPending(null);
  }

  return <ConfirmContext.Provider value={confirm}>
    {children}
    {pending && <Modal title={pending.title} description={pending.message} size="sm" onClose={() => answer(false)}>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => answer(false)} autoFocus>{pending.cancelLabel ?? 'Cancelar'}</Button>
        <Button variant={pending.danger === false ? 'primary' : 'danger'} onClick={() => answer(true)}>{pending.confirmLabel}</Button>
      </div>
    </Modal>}
  </ConfirmContext.Provider>;
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error('useConfirm precisa estar dentro de ConfirmProvider.');
  return context;
}
