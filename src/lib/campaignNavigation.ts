import type { FileType } from '@/types';

export type CampaignSectionId = 'overview' | 'library' | 'investigation' | 'sessions' | 'players' | 'settings';

export interface CampaignSection {
  id: CampaignSectionId;
  label: string;
  href: string;
  tabs: { href: string; label: string }[];
  /** Rotas antigas que continuam válidas e pertencem à seção. */
  aliases?: string[];
}

export const CAMPAIGN_SECTIONS: CampaignSection[] = [
  { id: 'overview', label: 'Visão geral', href: '', tabs: [] },
  {
    id: 'library',
    label: 'Biblioteca',
    href: '/arquivos',
    tabs: [
      { href: '/arquivos', label: 'Arquivos' },
      { href: '/arquivados', label: 'Arquivados' },
      { href: '/lixeira', label: 'Lixeira' }
    ],
    aliases: ['/personagens', '/npcs', '/ameacas', '/locais', '/objetos', '/pistas', '/puzzles', '/documentos', '/eventos']
  },
  {
    id: 'investigation',
    label: 'Investigação',
    href: '/investigacao',
    tabs: [
      { href: '/investigacao', label: 'Quadro' },
      { href: '/timeline', label: 'Linha do tempo' },
      { href: '/mapa', label: 'Mapas' }
    ]
  },
  {
    id: 'sessions',
    label: 'Sessões',
    href: '/sessoes',
    tabs: [
      { href: '/sessoes', label: 'Preparar' },
      { href: '/sala', label: 'Jogar' }
    ]
  },
  {
    id: 'players',
    label: 'Jogadores',
    href: '/modo-jogador',
    tabs: [
      { href: '/modo-jogador', label: 'Publicação' },
      { href: '/convites', label: 'Convites e membros' },
      { href: '/jogador', label: 'Ver como jogador' }
    ]
  },
  {
    id: 'settings',
    label: 'Configurações',
    href: '/configuracoes',
    tabs: [
      { href: '/configuracoes', label: 'Geral' },
      { href: '/importar-exportar', label: 'Importar e exportar' },
      { href: '/documentacao-json', label: 'Formato do arquivo' }
    ]
  }
];

export function resolveSection(pathname: string, campaignId: string): { section: CampaignSection | null; tabHref: string | null } {
  const [first, second] = pathname.replace(`/campaigns/${campaignId}`, '').split('/').filter(Boolean);
  const route = first ? `/${first}` : '';
  const section = CAMPAIGN_SECTIONS.find((item) => item.href === route || item.tabs.some((tab) => tab.href === route) || item.aliases?.includes(route)) ?? null;
  const insideFile = route === '/arquivos' && Boolean(second);
  const tabHref = insideFile ? null : section?.tabs.find((tab) => tab.href === route)?.href ?? null;
  return { section, tabHref };
}

export const LIBRARY_TYPES: { type: FileType; label: string }[] = [
  { type: 'CHARACTER', label: 'Personagens' },
  { type: 'NPC', label: 'NPCs' },
  { type: 'THREAT', label: 'Ameaças' },
  { type: 'LOCATION', label: 'Locais' },
  { type: 'OBJECT', label: 'Objetos' },
  { type: 'CLUE', label: 'Pistas' },
  { type: 'PUZZLE', label: 'Puzzles' },
  { type: 'DOCUMENT', label: 'Documentos' },
  { type: 'EVENT', label: 'Eventos' }
];

export const OTHER_LIBRARY_TYPES: { type: FileType; label: string }[] = [
  { type: 'SESSION', label: 'Sessões' },
  { type: 'MAP', label: 'Mapas' },
  { type: 'NOTE', label: 'Anotações' },
  { type: 'IMAGE', label: 'Imagens' },
  { type: 'AUDIO', label: 'Áudios' },
  { type: 'VIDEO', label: 'Vídeos' }
];

export function parseLibraryType(value: string | null | undefined): FileType | undefined {
  return [...LIBRARY_TYPES, ...OTHER_LIBRARY_TYPES].find(({ type }) => type === value)?.type;
}

export function libraryHref(campaignId: string, type?: FileType) {
  return `/campaigns/${campaignId}/arquivos${type ? `?tipo=${type}` : ''}`;
}

/** Destino do jogador quando ele abre uma tela que só faz sentido para o Mestre. */
export function playerRedirect(pathname: string, campaignId: string): string | null {
  const base = `/campaigns/${campaignId}`;
  const [first, second] = pathname.replace(base, '').split('/').filter(Boolean);
  if (first === 'jogador') return null;
  if (first === 'investigacao') return `${base}/jogador/investigacao`;
  return first === 'arquivos' && second ? `${base}/jogador?arquivo=${second}` : `${base}/jogador`;
}
