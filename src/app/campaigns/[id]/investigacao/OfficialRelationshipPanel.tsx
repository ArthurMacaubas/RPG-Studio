import Link from 'next/link';
import { ArrowLeftRight, ExternalLink } from 'lucide-react';
import type { BoardNodeItem } from '@/types';
import { OFFICIAL_IMPORTANCE_LABELS, OFFICIAL_VISIBILITY_LABELS, officialRelationshipLabel, type OfficialRelationship } from './officialRelationship';
import styles from './page.module.css';

type Props = { campaignId: string; relationship: OfficialRelationship; nodes: BoardNodeItem[]; onClose: () => void };

/** Só leitura: a relação pertence às fichas e é editada nelas. */
export default function OfficialRelationshipPanel({ campaignId, relationship, nodes, onClose }: Props) {
  const nameOf = (fileId: string) => nodes.find((node) => node.fileId === fileId)?.file.name ?? 'Fora do quadro';
  return (
    <aside className={styles.officialRelationshipPanel} tabIndex={-1} onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }} aria-label="Detalhes da relação oficial">
      <div className={styles.officialRelationshipPanelTitle}><div><span className={styles.officialRelationshipEyebrow}><ArrowLeftRight size={13} /> Relação oficial</span><strong>{officialRelationshipLabel(relationship)}</strong></div><button type="button" className={styles.officialRelationshipClose} onClick={onClose} aria-label="Fechar detalhes da relação oficial">×</button></div>
      <dl className={styles.officialRelationshipDetails}>
        <div><dt>Origem</dt><dd>{nameOf(relationship.sourceId)}</dd></div>
        <div><dt>Destino</dt><dd>{nameOf(relationship.targetId)}</dd></div>
        <div><dt>Tipo</dt><dd>{relationship.type.name}</dd></div>
        <div><dt>Importância</dt><dd>{OFFICIAL_IMPORTANCE_LABELS[relationship.importance]}</dd></div>
        <div><dt>Visibilidade</dt><dd>{OFFICIAL_VISIBILITY_LABELS[relationship.visibility]}</dd></div>
        {relationship.label && <div><dt>Rótulo</dt><dd>{relationship.label}</dd></div>}
        {relationship.description && <div><dt>Descrição</dt><dd>{relationship.description}</dd></div>}
      </dl>
      <div className={styles.officialRelationshipActions}>
        <Link href={`/campaigns/${campaignId}/arquivos/${relationship.sourceId}` as never}><ExternalLink size={13} /> Abrir origem</Link>
        <Link href={`/campaigns/${campaignId}/arquivos/${relationship.targetId}` as never}><ExternalLink size={13} /> Abrir destino</Link>
      </div>
      <p className={styles.officialRelationshipReadonly}>Para editar esta relação, abra uma das fichas.</p>
    </aside>
  );
}
