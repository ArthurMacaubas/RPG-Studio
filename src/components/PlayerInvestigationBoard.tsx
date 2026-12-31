'use client';

import { useCallback, useEffect, useState } from 'react';
import { boardApi } from '@/lib/api';
import { boardGeometry, NODE_HEIGHT, NODE_WIDTH } from '@/app/campaigns/[id]/investigacao/boardGeometry';
import { wireColor } from '@/app/campaigns/[id]/investigacao/BoardConnections';
import { PageSkeleton } from '@/components/PageSkeleton';
import { PlayerFileDialog } from '@/components/PlayerLibrary';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { useBoardCanvas } from '@/hooks/useBoardCanvas';
import { fileTypeColor } from '@/lib/fileTypeColor';
import { plural } from '@/lib/plural';
import { FILE_TYPE_LABELS, type BoardEdgeItem, type BoardNodeItem } from '@/types';
import styles from './PlayerInvestigationBoard.module.css';

/** O quadro como o jogador vê: só os cartões e ligações liberados, sem edição. */
export function PlayerInvestigationBoard({ campaignId }: { campaignId: string }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<BoardNodeItem['file'] | null>(null);
  const [nodes, setNodes] = useState<BoardNodeItem[]>([]);
  const [edges, setEdges] = useState<BoardEdgeItem[]>([]);
  const { attach, worldRef, pan, zoom, zoomBy, fit, onPointerDownCapture, wasDragged } = useBoardCanvas({ panFromCards: true });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const board = await boardApi.get(campaignId);
      setNodes(board.nodes);
      setEdges(board.edges);
    } catch (error) {
      toast({ tone: 'error', title: 'Quadro indisponível', message: error instanceof Error ? error.message : 'Não foi possível carregar o quadro.' });
    } finally {
      setLoading(false);
    }
  }, [campaignId, toast]);

  useEffect(() => { void load(); }, [load]);

  // Abre já enquadrado: o jogador não sabe onde o Mestre deixou os cartões.
  useEffect(() => {
    if (!loading && nodes.length > 0) fit(nodes, { width: NODE_WIDTH, height: NODE_HEIGHT });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura
  }, [loading]);

  if (loading) return <PageSkeleton />;
  const geometry = boardGeometry(nodes, edges);

  return (
    <div>
      <PageHeader title="Investigação" />
      <div ref={attach} className={styles.canvas} onPointerDownCapture={onPointerDownCapture}>
        {nodes.length === 0 && <p className={styles.empty}>O Mestre ainda não liberou pistas no quadro.</p>}
        <div ref={worldRef} className={styles.world} style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
          <svg className={styles.svg} viewBox="-4000 -4000 8000 8000" preserveAspectRatio="none" aria-label="Ligações liberadas do quadro">
            <defs><marker id="player-board-arrow" viewBox="0 0 8 8" markerWidth="11" markerHeight="11" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="context-stroke" /></marker></defs>
            {edges.map((edge) => {
              const line = geometry.edge(edge);
              return <g key={edge.id}><title>{edge.label || 'Ligação'}</title><path d={line.path} fill="none" stroke={wireColor(edge.color)} strokeWidth={1.5} markerEnd="url(#player-board-arrow)" />{edge.label && <text x={line.labelX} y={line.labelY + 4} textAnchor="middle">{edge.label}</text>}</g>;
            })}
          </svg>
          {nodes.map((node) => <button type="button" key={node.id} className={styles.node} style={{ left: node.x, top: node.y, borderTopColor: fileTypeColor(node.file.type) }} onClick={(event) => { if (!wasDragged(event)) setSelected(node.file); }}><strong>{node.file.name}</strong><small>{FILE_TYPE_LABELS[node.file.type]}</small></button>)}
        </div>
        <div className={styles.zoom}>
          <button type="button" onClick={() => zoomBy(-0.1)} aria-label="Diminuir zoom">−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => zoomBy(0.1)} aria-label="Aumentar zoom">+</button>
          <button type="button" onClick={() => fit(nodes, { width: NODE_WIDTH, height: NODE_HEIGHT })}>Ver tudo</button>
        </div>
        <p className={styles.count}>{plural(nodes.length, 'cartão', 'cartões')}, {plural(edges.length, 'ligação', 'ligações')}</p>
      </div>
      {selected && <PlayerFileDialog file={selected as never} onClose={() => setSelected(null)} />}
    </div>
  );
}
