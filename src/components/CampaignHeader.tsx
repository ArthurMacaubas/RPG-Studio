'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { openCommandPalette } from '@/components/ui/CommandPalette';
import type { CampaignRole } from '@/lib/access';
import styles from './CampaignHeader.module.css';

const ROUTE_LABELS: Record<string, string> = {
  arquivos: 'Biblioteca', personagens: 'Personagens', npcs: 'NPCs', ameacas: 'Ameaças', locais: 'Locais', objetos: 'Objetos', pistas: 'Pistas', puzzles: 'Puzzles', documentos: 'Documentos', eventos: 'Eventos', sessoes: 'Sessões', timeline: 'Linha do tempo', mapa: 'Mapas', investigacao: 'Quadro de Investigação', sala: 'Jogar', arquivados: 'Arquivados', lixeira: 'Lixeira', 'modo-jogador': 'Publicação', convites: 'Convites e membros', 'importar-exportar': 'Importar e exportar', 'documentacao-json': 'Formato do arquivo', configuracoes: 'Configurações', jogador: 'Área do jogador'
};

function resolveLocation(pathname: string, campaignId: string) {
  const relative = pathname.replace(`/campaigns/${campaignId}`, '').split('/').filter(Boolean);
  if (relative.length === 0) return 'Visão geral';
  if (relative[0] === 'arquivos' && relative[1]) return 'Ficha';
  return ROUTE_LABELS[relative.at(-1) ?? ''] ?? 'Campanha';
}

export function CampaignHeader({ campaignId, campaignName, role }: { campaignId: string; campaignName: string; role: CampaignRole }) {
  const pathname = usePathname() ?? '';
  const location = resolveLocation(pathname, campaignId);
  const isRoot = location === 'Visão geral';

  return (
    <header className={styles.header}>
      <div className={styles.context}>
        <div className={styles.crumbs} aria-label="Localização atual">
          <Link href={`/campaigns/${campaignId}` as never}>{campaignName}</Link>
          {!isRoot && <><ChevronRight size={14} aria-hidden="true" /><span>{location}</span></>}
        </div>
      </div>
      <div className={styles.tools}>
        <button type="button" className={styles.search} onClick={openCommandPalette} aria-label="Buscar" title="Buscar (Ctrl+K)"><Search size={14} aria-hidden="true" /><span>Buscar</span></button>
        <Badge tone={role === 'OWNER' ? 'accent' : 'info'}>{role === 'OWNER' ? 'Mestre' : 'Jogador'}</Badge>
      </div>
    </header>
  );
}
