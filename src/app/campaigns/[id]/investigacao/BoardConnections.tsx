import type { MouseEvent } from 'react';
import type { BoardEdgeItem, BoardNodeItem } from '@/types';
import type { InvestigationPathSegment } from '@/services/investigationBoardPaths';
import { boardGeometry } from './boardGeometry';
import { blocksPath, OFFICIAL_IMPORTANCE_LABELS, OFFICIAL_VISIBILITY_LABELS, officialRelationshipLabel, type OfficialRelationship } from './officialRelationship';
import styles from './page.module.css';

const DEFAULT_WIRE_COLOR = '#c8a66a';

type Props = {
  nodes: BoardNodeItem[];
  /** Todos os fios, inclusive os escondidos por filtro: eles decidem a curva das relações. */
  edges: BoardEdgeItem[];
  visibleEdges: BoardEdgeItem[];
  relationships: OfficialRelationship[];
  pathSegments: (InvestigationPathSegment & { key: string })[];
  selectedRelationshipId: string | null;
  onSelectEdge: (edge: BoardEdgeItem) => void;
  onSelectRelationship: (id: string) => void;
};

/** A cor padrão antiga vira a cor neutra do tema; uma cor escolhida pelo Mestre é respeitada. */
export const wireColor = (color?: string | null) => !color || color === DEFAULT_WIRE_COLOR ? 'var(--color-border-strong)' : color;

/** Camada de linhas do quadro: caminho destacado, fios desenhados e relações criadas nas fichas. */
export default function BoardConnections({ nodes, edges, visibleEdges, relationships, pathSegments, selectedRelationshipId, onSelectEdge, onSelectRelationship }: Props) {
  const geometryOf = boardGeometry(nodes, edges);
  return (
    <svg className={styles.svgLayer} viewBox="-4000 -4000 8000 8000" preserveAspectRatio="none" aria-label="Ligações do quadro de investigação">
      <defs>
        <marker id="board-arrow" viewBox="0 0 8 8" markerWidth="11" markerHeight="11" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L8,4 L0,8 z" fill="context-stroke" />
        </marker>
        <marker id="official-arrow" viewBox="0 0 8 8" markerWidth="11" markerHeight="11" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L8,4 L0,8 z" fill="context-stroke" />
        </marker>
      </defs>
      {pathSegments.map((segment) => {
        const geometry = geometryOf.officialRelationshipGeometry(segment.fromFileId, segment.toFileId);
        const isOfficial = segment.source === 'RELATIONSHIP';
        return <g key={`path-${segment.key}`} className={isOfficial ? styles.pathSegmentOfficial : styles.pathSegmentEvidence} aria-label={`${isOfficial ? 'Caminho por relação oficial' : 'Caminho por evidência de hipótese'}: ${segment.label}`}>
          <title>{isOfficial ? 'Relação oficial no caminho' : 'Evidência de hipótese no caminho — não é relação oficial'}</title>
          <path className={styles.pathHitArea} d={geometry.path} fill="none" stroke="transparent" strokeWidth={22} />
          <path className={styles.pathSegmentLine} d={geometry.path} fill="none" markerEnd={isOfficial ? 'url(#official-arrow)' : undefined} />
          <text className={styles.pathSegmentLabel} x={geometry.labelX} y={geometry.labelY - 12} textAnchor="middle">{isOfficial ? 'oficial' : 'evidência'}</text>
        </g>;
      })}
      {visibleEdges.map((edge) => {
        const geometry = geometryOf.edge(edge);
        const select = (event: MouseEvent) => {
          event.stopPropagation();
          onSelectEdge(edge);
        };
        return (
          <g key={edge.id}>
            <title>{edge.label || 'Conexão do quadro de investigação'}</title>
            <path className={styles.edgeHitArea} d={geometry.path} fill="none" stroke="transparent" strokeWidth={16} onClick={select} />
            <path className={styles.edgeLine} d={geometry.path} fill="none" stroke={wireColor(edge.color)} markerEnd="url(#board-arrow)" strokeLinecap="round" strokeLinejoin="round" onClick={select} />
            {edge.label && <text className={styles.edgeLabel} x={geometry.labelX} y={geometry.labelY + 4} textAnchor="middle">{edge.label}</text>}
          </g>
        );
      })}
      {relationships.map((relationship) => {
        const geometry = geometryOf.officialRelationshipGeometry(relationship.sourceId, relationship.targetId);
        const relationLabel = officialRelationshipLabel(relationship);
        const selected = selectedRelationshipId === relationship.id;
        const blocks = blocksPath(relationship);
        const color = blocks ? 'var(--color-danger)' : 'var(--color-accent)';
        const strong = relationship.importance === 'CRITICAL' || relationship.importance === 'IMPORTANT';
        const sourceNode = geometryOf.nodeOfFile(relationship.sourceId);
        const targetNode = geometryOf.nodeOfFile(relationship.targetId);
        if (!sourceNode || !targetNode) return null;
        return (
          <g
            key={`official-${relationship.id}`}
            className={`${styles.officialRelationship} ${selected ? styles.officialRelationshipSelected : ''}`}
            role="button"
            tabIndex={0}
            aria-label={`Relação oficial ${relationLabel} entre ${sourceNode.file.name} e ${targetNode.file.name}`}
            onClick={(event) => { event.stopPropagation(); onSelectRelationship(relationship.id); }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              onSelectRelationship(relationship.id);
            }}
          >
            <title>Relação oficial: {relationLabel}. Importância {OFFICIAL_IMPORTANCE_LABELS[relationship.importance]}. Visibilidade {OFFICIAL_VISIBILITY_LABELS[relationship.visibility]}.</title>
            <path className={styles.officialRelationshipHitArea} d={geometry.path} fill="none" stroke="transparent" strokeWidth={18} />
            <path className={styles.officialRelationshipLine} d={geometry.path} fill="none" stroke={color} strokeWidth={strong ? 2.4 : 1.5} markerEnd={relationship.type.directional ? 'url(#official-arrow)' : undefined} {...(blocks && { strokeDasharray: '8 5' })} />
            <text className={styles.officialRelationshipLabel} x={geometry.labelX} y={geometry.labelY + 4} textAnchor="middle" fill={color}>{relationLabel}</text>
          </g>
        );
      })}
    </svg>
  );
}
