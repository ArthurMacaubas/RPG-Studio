import type { FileType } from '@/types';

/** Oito famílias de cor. Tipos parecidos dividem a cor; o nome do tipo aparece sempre ao lado. */
const FAMILY: Record<FileType, string> = {
  NPC: 'npc',
  CHARACTER: 'character',
  LOCATION: 'location',
  MAP: 'location',
  CLUE: 'clue',
  PUZZLE: 'clue',
  THREAT: 'threat',
  OBJECT: 'object',
  EVENT: 'event',
  SESSION: 'event',
  DOCUMENT: 'document',
  NOTE: 'document',
  IMAGE: 'document',
  AUDIO: 'document',
  VIDEO: 'document',
  CAMPAIGN: 'document'
};

export const fileTypeColor = (type: FileType) => `var(--type-${FAMILY[type]})`;
