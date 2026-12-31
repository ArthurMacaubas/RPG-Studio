/** Texto de um arquivo dividido por linhas de título (`## Título`). */
export type TextSection = { title: string | null; body: string; secret: boolean; line: number };

const HEADING = /^#{1,4}[ \t]+(.+?)[ \t]*$/;
const SECRET = /[ \t]*\[s[oó] o mestre\]$/i;
export const SECRET_MARK = '[só o mestre]';

export function parseSections(content: string | null | undefined): TextSection[] {
  const sections: TextSection[] = [{ title: null, body: '', secret: false, line: 0 }];
  const lines = (content ?? '').split(/\r?\n/);
  const bodies: string[][] = [[]];
  lines.forEach((text, line) => {
    const heading = HEADING.exec(text.normalize('NFC'))?.[1];
    if (heading === undefined) {
      bodies.at(-1)!.push(text);
      return;
    }
    sections.push({ title: heading.replace(SECRET, '').trim(), body: '', secret: SECRET.test(heading), line });
    bodies.push([]);
  });
  return sections.map((section, index) => ({ ...section, body: bodies[index]!.join('\n').trim() })).filter((section) => section.title !== null || section.body);
}

/** Marca ou desmarca a seção que começa na linha dada como reservada ao Mestre. */
export function toggleSecretSection(content: string, line: number) {
  const lines = content.split(/\r?\n/);
  const current = lines[line];
  if (current === undefined || !HEADING.test(current.normalize('NFC'))) return content;
  const trimmed = current.normalize('NFC').trimEnd();
  lines[line] = SECRET.test(trimmed) ? trimmed.replace(SECRET, '') : `${trimmed} ${SECRET_MARK}`;
  return lines.join('\n');
}

/** O texto que um jogador pode receber: sem as seções reservadas, nem o título delas. */
export function publicText<T extends string | null>(content: T): T {
  if (!content) return content;
  let hidden = false;
  return content.split(/\r?\n/).filter((text) => {
    const heading = HEADING.exec(text.normalize('NFC'))?.[1];
    if (heading !== undefined) hidden = SECRET.test(heading);
    return !hidden;
  }).join('\n').trim() as T;
}
