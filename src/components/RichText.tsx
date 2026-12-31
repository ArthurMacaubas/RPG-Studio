import Link from 'next/link';
import type { ReactNode } from 'react';
import { parseBlocks, parseSpans } from '@/lib/richText';
import { parseSections } from '@/lib/textSections';
import styles from './RichText.module.css';

type Linked = { files: { id: string; name: string }[]; href: (fileId: string) => string };

/** Um trecho de texto com parágrafos, listas e tabelas. */
export function TextBody({ body, linked }: { body: string; linked?: Linked }) {
  const spans = (text: string): ReactNode => parseSpans(text, linked?.files).map((span, index) => {
    const content = span.fileId && linked ? <Link href={linked.href(span.fileId) as never}>{span.text}</Link> : span.text;
    return span.bold ? <strong key={index}>{content}</strong> : <span key={index}>{content}</span>;
  });
  return <div className={styles.text}>{parseBlocks(body).map((block, index) => {
    if (block.kind === 'text') return <p key={index}>{spans(block.text)}</p>;
    if (block.kind === 'list') {
      const items = block.items.map((item, itemIndex) => <li key={itemIndex}>{spans(item)}</li>);
      return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
    }
    return <div key={index} className={styles.scroll} tabIndex={0} role="group" aria-label={`Tabela: ${block.head.join(', ')}`}><table><thead><tr>{block.head.map((cell, column) => <th key={column} scope="col">{cell}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column}>{spans(cell)}</td>)}</tr>)}</tbody></table></div>;
  })}</div>;
}

/** O texto inteiro de um arquivo, com os títulos. Para quem só lê. */
export function RichText({ content }: { content: string }) {
  return <>{parseSections(content).map((section) => <section key={section.line} className={styles.section}>{section.title && <h3>{section.title}</h3>}<TextBody body={section.body} /></section>)}</>;
}
