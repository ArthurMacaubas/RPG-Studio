import type { ReactNode } from 'react';
import { fileTypeColor } from '@/lib/fileTypeColor';
import { FILE_TYPE_LABELS, type FileType } from '@/types';
import styles from './TypeLabel.module.css';

/** Quadrado na cor do tipo com o nome dele, ou com o nome do arquivo quando `children` é informado. */
export function TypeLabel({ type, children }: { type: FileType; children?: ReactNode }) {
  return <span className={styles.type}><i style={{ background: fileTypeColor(type) }} aria-hidden="true" /><span>{children ?? FILE_TYPE_LABELS[type]}</span></span>;
}
