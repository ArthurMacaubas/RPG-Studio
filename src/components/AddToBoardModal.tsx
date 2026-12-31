'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { FileTypeIcon } from './fileTypeIcon';
import { useDebounce } from '@/hooks/useDebounce';
import { filesApi } from '@/lib/api';
import type { CampaignFile } from '@/types';
import { FILE_TYPE_LABELS } from '@/types';
import fieldStyles from './formFields.module.css';
import styles from './CustomSystemBuilder.module.css';

interface AddToBoardModalProps {
  campaignId: string;
  excludeFileIds: string[];
  onClose: () => void;
  onPick: (file: CampaignFile) => void;
}

export function AddToBoardModal({ campaignId, excludeFileIds, onClose, onPick }: AddToBoardModalProps) {
  const [search, setSearch] = useState('');
  const [files, setFiles] = useState<CampaignFile[]>([]);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const term = useDebounce(search, 250);

  useEffect(() => {
    let current = true;
    filesApi.list(campaignId, { search: term || undefined, sort: 'name', direction: 'asc' })
      .then((found) => { if (current) { setFiles(found); setStatus('ready'); } })
      .catch(() => { if (current) setStatus('error'); });
    return () => { current = false; };
  }, [campaignId, term]);

  const visible = files.filter((f) => !excludeFileIds.includes(f.id));

  return (
    <Modal title="Adicionar ao quadro" onClose={onClose}>
      <input
        className={fieldStyles.input}
        placeholder="Buscar arquivo..."
        aria-label="Buscar arquivo"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        autoFocus
        style={{ marginBottom: 10 }}
      />
      <div className={styles.list} style={{ maxHeight: 320, overflowY: 'auto' }}>
        {visible.length === 0 && <div className={styles.emptyRow}>{status === 'loading' ? 'Carregando...' : status === 'error' ? 'Não foi possível carregar os arquivos.' : 'Nenhum arquivo encontrado.'}</div>}
        {visible.map((file) => (
          <button type="button" key={file.id} className={`${styles.row} ${styles.pick}`} onClick={() => onPick(file)}>
            <FileTypeIcon type={file.type} size={14} />
            <span className={styles.rowName}>{file.name}</span>
            <span className={styles.rowSpacer} />
            <span className={styles.rowMeta}>{FILE_TYPE_LABELS[file.type]}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
