import { Panel } from '@/components/ui/Panel';
import { IMPORTANCE_LABELS } from '@/lib/fileLinks';
import type { PlayerRelationship } from '@/types';
import styles from './PlayerRelationshipsPanel.module.css';

export function PlayerRelationshipsPanel({ relationships }: { relationships: PlayerRelationship[] }) {
  if (relationships.length === 0) return null;
  return (
    <Panel title="Ligações reveladas" action={<span>{relationships.length}</span>}>
      <ul className={styles.list}>
        {relationships.map((relationship) => (
          <li key={relationship.id}>
            <b>{relationship.sourceName}</b> <span>{relationship.label || relationship.type.name}</span> <b>{relationship.targetName}</b>
            {(relationship.importance === 'CRITICAL' || relationship.importance === 'IMPORTANT') && <em>{IMPORTANCE_LABELS[relationship.importance]}</em>}
            {relationship.description && <small>{relationship.description}</small>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
