import type { MouseEvent, PointerEvent } from 'react';
import { FileTypeIcon } from '@/components/fileTypeIcon';
import { FILE_TYPE_LABELS, type BoardNodeItem } from '@/types';
import styles from './page.module.css';

type Props = {
  node: BoardNodeItem;
  connecting: boolean;
  isSource: boolean;
  highlighted: boolean;
  canRemove: boolean;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  /** Enter ou espaço com a ficha em foco. */
  onActivate: () => void;
  onOpen: () => void;
  onRemove: () => void;
};

export default function BoardNodeCard({ node, connecting, isSource, highlighted, canRemove, onPointerDown, onClick, onActivate, onOpen, onRemove }: Props) {
  return (
    <div
      className={`${styles.node} ${isSource ? styles.nodeConnectSource : ''} ${highlighted ? styles.nodeHighlighted : ''}`}
      style={{ left: node.x, top: node.y }}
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
      <div className={styles.nodeHeader}>
        <FileTypeIcon type={node.file.type} size={13} />
        <span className={styles.nodeType}>{FILE_TYPE_LABELS[node.file.type]}</span>
      </div>
      <div className={styles.nodeName}>{node.file.name}</div>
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
