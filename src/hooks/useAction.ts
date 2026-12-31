'use client';

import { useCallback } from 'react';
import { useToast } from '@/components/ui/ToastProvider';

/** Executa uma ação do usuário e avisa quando ela falha. Devolve se deu certo. */
export function useAction() {
  const { toast } = useToast();
  return useCallback(async (work: () => Promise<unknown>, errorTitle: string, successTitle?: string) => {
    try {
      await work();
      if (successTitle) toast({ tone: 'success', title: successTitle });
      return true;
    } catch (error) {
      toast({ tone: 'error', title: errorTitle, message: error instanceof Error ? error.message : 'Tente novamente.' });
      return false;
    }
  }, [toast]);
}
