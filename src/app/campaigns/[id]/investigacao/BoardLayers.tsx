import { Fragment, type ReactNode } from 'react';
import { TypeLabel } from '@/components/TypeLabel';
import type { BoardNodeItem, FileType, InvestigationHypothesis } from '@/types';
import { blocksPath, type OfficialRelationship } from './officialRelationship';
import styles from './page.module.css';

/** Nome dos fios soltos dentro do conjunto de ligações escondidas. */
export const WIRES = 'fios';

type Props = {
  nodes: BoardNodeItem[];
  relationships: OfficialRelationship[];
  wireCount: number;
  boardFileIds: ReadonlySet<string>;
  hypotheses: InvestigationHypothesis[];
  hiddenTypes: ReadonlySet<FileType>;
  hiddenLinks: ReadonlySet<string>;
  activeHypothesisId: string | null;
  onTypes: (hidden: ReadonlySet<FileType>) => void;
  onLinks: (hidden: ReadonlySet<string>) => void;
  onHypothesis: (id: string) => void;
  filterButton: ReactNode;
};

function toggled<T>(set: ReadonlySet<T>, value: T) {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** Coluna da esquerda: o que aparece no quadro e as hipóteses em aberto. */
export default function BoardLayers({ nodes, relationships, wireCount, boardFileIds, hypotheses, hiddenTypes, hiddenLinks, activeHypothesisId, onTypes, onLinks, onHypothesis, filterButton }: Props) {
  const types = new Map<FileType, number>();
  for (const node of nodes) types.set(node.file.type, (types.get(node.file.type) ?? 0) + 1);
  const links = new Map<string, { name: string; blocks: boolean; count: number }>();
  for (const relationship of relationships) {
    if (!boardFileIds.has(relationship.sourceId) || !boardFileIds.has(relationship.targetId)) continue;
    const entry = links.get(relationship.type.id) ?? { name: relationship.type.name, blocks: blocksPath(relationship), count: 0 };
    entry.count += 1;
    links.set(relationship.type.id, entry);
  }
  const open = hypotheses.filter((hypothesis) => hypothesis.status === 'OPEN');

  return (
    <aside className={styles.layers} aria-label="Camadas do quadro">
      <section>
        <h2>Camadas {filterButton}</h2>
        {[...types].sort((a, b) => b[1] - a[1]).map(([type, count]) => (
          <label key={type}><input type="checkbox" checked={!hiddenTypes.has(type)} onChange={() => onTypes(toggled(hiddenTypes, type))} /><TypeLabel type={type} /><span>{count}</span></label>
        ))}
      </section>
      {(links.size > 0 || wireCount > 0) && <section>
        <h2>Ligações</h2>
        {[...links].sort((a, b) => b[1].count - a[1].count).map(([id, link]) => (
          <label key={id}><input type="checkbox" checked={!hiddenLinks.has(id)} onChange={() => onLinks(toggled(hiddenLinks, id))} /><i className={link.blocks ? styles.blockLine : styles.typedLine} aria-hidden="true" />{link.name}<span>{link.count}</span></label>
        ))}
        {wireCount > 0 && <label><input type="checkbox" checked={!hiddenLinks.has(WIRES)} onChange={() => onLinks(toggled(hiddenLinks, WIRES))} /><i className={styles.wireLine} aria-hidden="true" />Fio solto<span>{wireCount}</span></label>}
      </section>}
      <section>
        <h2>Hipóteses <span>{open.length ? `${open.length} ${open.length === 1 ? 'aberta' : 'abertas'}` : ''}</span></h2>
        {open.length === 0 && <p>Nenhuma em aberto. Crie uma em Ferramentas, Hipóteses.</p>}
        {open.map((hypothesis) => (
          <button key={hypothesis.id} type="button" aria-pressed={activeHypothesisId === hypothesis.id} onClick={() => onHypothesis(hypothesis.id)}>
            <b>{hypothesis.title}</b>
            <span>{(['SUPPORTS', 'CONTRADICTS'] as const).map((stance) => <Fragment key={stance}><em data-stance={stance}>{hypothesis.evidence.filter((item) => item.stance === stance).length} {stance === 'SUPPORTS' ? 'a favor' : 'contra'}</em> </Fragment>)}</span>
          </button>
        ))}
      </section>
    </aside>
  );
}
