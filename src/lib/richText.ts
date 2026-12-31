export type TextBlock =
  | { kind: 'text'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

export type TextSpan = { text: string; bold?: boolean; fileId?: string };

const BULLET = /^\s*[-*•]\s+(.+)$/;
const NUMBER = /^\s*\d+[.)]\s+(.+)$/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
const isRow = (line: string | undefined) => Boolean(line?.trim().startsWith('|') && line.trim().endsWith('|') && line.trim().length > 2);
const isDivider = (line: string | undefined) => isRow(line) && cells(line!).every((cell) => /^:?-{2,}:?$/.test(cell));

/** Parágrafos, listas e tabelas simples. O que não for reconhecido continua texto, com as quebras de linha. */
export function parseBlocks(body: string): TextBlock[] {
  const lines = body.split('\n');
  const blocks: TextBlock[] = [];
  let text: string[] = [];
  const flush = () => {
    const joined = text.join('\n').trim();
    if (joined) blocks.push({ kind: 'text', text: joined });
    text = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (isRow(line) && isDivider(lines[index + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      for (index += 2; isRow(lines[index]); index += 1) rows.push(head.map((_, column) => cells(lines[index]!)[column] ?? ''));
      index -= 1;
      blocks.push({ kind: 'table', head, rows });
      continue;
    }
    const pattern = BULLET.test(line) ? BULLET : NUMBER.test(line) ? NUMBER : null;
    if (pattern) {
      flush();
      const items: string[] = [];
      for (; pattern.test(lines[index] ?? ''); index += 1) items.push(pattern.exec(lines[index]!)![1]!);
      index -= 1;
      blocks.push({ kind: 'list', ordered: pattern === NUMBER, items });
    } else if (line.trim()) text.push(line);
    else flush();
  }
  flush();
  return blocks;
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Negrito com `**` e o nome dos arquivos ligados, que vira link. */
export function parseSpans(text: string, files: { id: string; name: string }[] = []): TextSpan[] {
  const names = files.filter((file) => file.name.trim().length > 2).sort((a, b) => b.name.length - a.name.length);
  const linked = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((file) => escape(file.name)).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return text.split(/(\*\*[^*\n]+\*\*)/).filter(Boolean).flatMap((piece): TextSpan[] => {
    const bold = /^\*\*[^*\n]+\*\*$/.test(piece);
    const content = bold ? piece.slice(2, -2) : piece;
    const parts = linked ? content.split(linked).filter(Boolean) : [content];
    return parts.map((part) => ({ text: part, ...(bold && { bold }), ...(linked && { fileId: names.find((file) => file.name === part)?.id }) }));
  });
}
