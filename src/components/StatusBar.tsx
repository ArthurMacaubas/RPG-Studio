'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const StatusTarget = createContext<HTMLElement | null>(null);
export const StatusProvider = StatusTarget.Provider;

/** O que a tela aberta mostra na barra de status, no lugar dos totais da campanha. */
export function StatusItems({ children }: { children: ReactNode }) {
  const target = useContext(StatusTarget);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready && target ? createPortal(children, target) : null;
}
