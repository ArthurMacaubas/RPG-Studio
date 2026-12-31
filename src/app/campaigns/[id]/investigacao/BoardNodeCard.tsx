import type { MouseEvent, PointerEvent } from 'react';
import { fileTypeColor } from '@/lib/fileTypeColor';
import { plural } from '@/lib/plural';
import { FILE_TYPE_LABELS, type BoardNodeItem } from '@/types';
import styles from './page.module.css';

type Props = {
  node: BoardNodeItem;
  connecting: boolean;
  isSource: boolean;
  highlighted: boolean;
  selected: boolean;
  links: number;
  canRemove: boolean;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  /** Enter ou espaço com a ficha em foco. */
  onActivate: () => void;
  onOpen: () => void;
  onRemove: () => void;
};

export default function BoardNodeCard({ node, connecting, isSource, highlighted, selected, links, canRemove, onPointerDown, onClick, onActivate, onOpen, onRemove }: Props) {
  return (
    <div
      className={`${styles.node} ${isSource ? styles.nodeConnectSource : ''} ${highlighted ? styles.nodeHighlighted : ''} ${selected ? styles.nodeSelected : ''}`}
      style={{ left: node.x, top: node.y, borderTopColor: fileTypeColor(node.file.type) }}
      role="button"
      tabIndex={0}
      aria-label={`${node.file.name}. ${connecting ? 'Selecione para criar uma conexão.' : 'Pressione Enter para abrir o arquivo.'}`}
      aria-pressed={isSource}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        onActivate();
      }}
      onDoubleClick={onOpen}
    >
      <div className={styles.nodeName}>{node.file.name}</div>
      <div className={styles.nodeMeta}><span>{FILE_TYPE_LABELS[node.file.type]}</span><span>{links ? plural(links, 'ligação', 'ligações') : 'solto'}</span></div>
      <button
        className={styles.nodeRemove}
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        disabled={!canRemove}
        aria-label={`Tirar ${node.file.name} do quadro`}
      >
        ×
      </button>
    </div>
  );
}
