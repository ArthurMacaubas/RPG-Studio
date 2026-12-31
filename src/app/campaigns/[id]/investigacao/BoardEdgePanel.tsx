'use client';

import { useState } from 'react';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import { useAutosave } from '@/hooks/useAutosave';
import { boardApi } from '@/lib/api';
import type { BoardEdgeItem } from '@/types';
import styles from './page.module.css';

export const EDGE_COLORS = ['#de7d78', '#e5ac68', '#88c799', '#c8a66a', '#86aaa2', '#edf3ee'];
const COLOR_NAMES = ['Vermelho', 'Laranja', 'Verde', 'Dourado', 'Azul-acinzentado', 'Claro'];

type EdgePatch = Partial<Pick<BoardEdgeItem, 'label' | 'color' | 'description' | 'curve'>>;
const STATUS_LABELS = { idle: '', saving: 'Salvando...', saved: 'Salvo', error: 'Não foi salvo' };

/** Edição de um fio. Use `key={edge.id}`: trocar de fio grava o anterior antes de abrir o novo. */
export function BoardEdgePanel({ edge: initial, onChange, onRemoved, onClose }: { edge: BoardEdgeItem; onChange: (edge: BoardEdgeItem) => void; onRemoved: (id: string) => void; onClose: () => void }) {
  const [edge, setEdge] = useState(initial);
  const run = useAction();
  const confirm = useConfirm();
  const { saver, status } = useAutosave<EdgePatch>((patch) => boardApi.updateEdge(edge.id, patch));

  function update(patch: EdgePatch) {
    const updated = { ...edge, ...patch };
    setEdge(updated);
    onChange(updated);
    saver.queue(patch);
  }

  async function remove() {
    if (!(await confirm({ title: 'Excluir conexão?', message: 'O fio sai do quadro. As fichas continuam.', confirmLabel: 'Excluir conexão' }))) return;
    if (await run(() => boardApi.removeEdge(edge.id), 'Não foi possível excluir a conexão')) onRemoved(edge.id);
  }

  return (
    <aside className={styles.edgePanel} aria-label="Editar conexão" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <div className={styles.edgePanelTitle}>Conexão <span className={styles.edgeKeyboardHint} role="status">{STATUS_LABELS[status]}</span></div>
      {status === 'error' && <button type="button" className={styles.emptyAction} onClick={() => void saver.flush()}>Tentar salvar de novo</button>}
      <div className={styles.edgePanelField}>
        <label className={styles.edgePanelLabel} htmlFor="edge-label">Nome</label>
        <input id="edge-label" className={styles.edgeInput} maxLength={80} value={edge.label ?? ''} onChange={(event) => update({ label: event.target.value })} />
      </div>
      <div className={styles.edgePanelField}>
        <span className={styles.edgePanelLabel}>Cor</span>
        <div className={styles.edgeColorRow}>
          {EDGE_COLORS.map((color, index) => (
            <button key={color} type="button" className={`${styles.edgeColorSwatch} ${edge.color === color ? styles.edgeColorSwatchActive : ''}`} style={{ background: color }} onClick={() => update({ color })} aria-label={COLOR_NAMES[index]} aria-pressed={edge.color === color} />
          ))}
        </div>
      </div>
      <div className={styles.edgePanelField}>
        <label className={styles.edgePanelLabel} htmlFor="edge-curve">Curvatura <output>{edge.curve ?? 0}</output></label>
        <input id="edge-curve" className={styles.edgeRange} type="range" min={-180} max={180} step={5} value={edge.curve ?? 0} onChange={(event) => update({ curve: Number(event.target.value) })} />
      </div>
      <div className={styles.edgePanelField}>
        <label className={styles.edgePanelLabel} htmlFor="edge-description">Descrição</label>
        <textarea id="edge-description" className={styles.edgeTextarea} maxLength={400} value={edge.description ?? ''} onChange={(event) => update({ description: event.target.value })} />
      </div>
      <div className={styles.edgePanelActions}>
        <button type="button" className={styles.edgeDeleteButton} onClick={() => void remove()}>Excluir conexão</button>
        <button type="button" className={styles.edgeCloseButton} onClick={onClose}>Fechar</button>
      </div>
    </aside>
  );
}
