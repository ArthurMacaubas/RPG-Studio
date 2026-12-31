import type { MouseEvent } from 'react';
import type { BoardEdgeItem, BoardNodeItem } from '@/types';
import type { InvestigationPathSegment } from '@/services/investigationBoardPaths';
import { boardGeometry } from './boardGeometry';
import { OFFICIAL_IMPORTANCE_LABELS, OFFICIAL_VISIBILITY_LABELS, officialRelationshipLabel, type OfficialRelationship } from './officialRelationship';
import styles from './page.module.css';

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

/** Camada de linhas do quadro: caminho destacado, fios desenhados e relações criadas nas fichas. */
export default function BoardConnections({ nodes, edges, visibleEdges, relationships, pathSegments, selectedRelationshipId, onSelectEdge, onSelectRelationship }: Props) {
  const geometryOf = boardGeometry(nodes, edges);
  return (
    <svg className={styles.svgLayer} viewBox="-4000 -4000 8000 8000" preserveAspectRatio="none" aria-label="Ligações do quadro de investigação">
      <defs>
        <marker id="board-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
          <path d="M0,0 L8,4 L0,8 z" fill="context-stroke" />
        </marker>
        <marker id="official-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
          <path d="M0,0 L8,4 L0,8" fill="none" stroke="context-stroke" strokeWidth="1.2" />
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
            <path className={styles.edgeLine} d={geometry.path} fill="none" stroke={edge.color || '#c8a66a'} markerEnd="url(#board-arrow)" strokeLinecap="round" strokeLinejoin="round" onClick={select} />
            <text className={styles.edgeLabel} x={geometry.labelX} y={geometry.labelY - 7} textAnchor="middle">
              {edge.label || 'Conexão'}
            </text>
          </g>
        );
      })}
      {relationships.map((relationship) => {
        const geometry = geometryOf.officialRelationshipGeometry(relationship.sourceId, relationship.targetId);
        const relationLabel = officialRelationshipLabel(relationship);
        const selected = selectedRelationshipId === relationship.id;
        const color = relationship.type.color ?? '#86aaa2';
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
            <path className={styles.officialRelationshipLine} d={geometry.path} fill="none" stroke={color} markerEnd={relationship.type.directional ? 'url(#official-arrow)' : undefined} strokeDasharray="8 5" />
            <text className={styles.officialRelationshipLabel} x={geometry.labelX} y={geometry.labelY + 13} textAnchor="middle" fill={color}>{relationLabel}</text>
          </g>
        );
      })}
    </svg>
  );
}
