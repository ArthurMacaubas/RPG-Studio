'use client';

import { Eye, LockKeyhole } from 'lucide-react';
import { TextBody } from '@/components/RichText';
import { audienceLabel, type FileAudience } from '@/lib/fileAccess';
import type { TextSection } from '@/lib/textSections';
import styles from './page.module.css';

export const sectionAnchor = (line: number) => `secao-${line}`;

/** Leitura do Mestre: cada título mostra quem o vê e troca a visibilidade com um clique. */
export function FileText({ sections, audience, linked, onToggleSecret }: {
  sections: TextSection[];
  audience: FileAudience;
  linked: { files: { id: string; name: string }[]; href: (fileId: string) => string };
  onToggleSecret: (line: number) => void;
}) {
  const nobody = audience !== 'ALL' && audience.length === 0;
  return <>{sections.map((section) => (
    <section key={section.line} id={sectionAnchor(section.line)} className={styles.section}>
      {section.title && (
        <div className={styles.sectionHead}>
          <h2>{section.title}</h2>
          <button type="button" className={section.secret || nobody ? styles.secret : styles.open} aria-pressed={section.secret} onClick={() => onToggleSecret(section.line)} title={section.secret ? 'Deixar os jogadores verem esta parte' : 'Esconder esta parte dos jogadores'}>
            {section.secret ? <LockKeyhole size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            {section.secret ? 'só o mestre' : nobody ? 'arquivo não publicado' : audienceLabel(audience)}
          </button>
        </div>
      )}
      <TextBody body={section.body} linked={linked} />
    </section>
  ))}</>;
}
