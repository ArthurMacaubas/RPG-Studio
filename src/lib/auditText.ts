import { formatMinutes } from '@/lib/minutes';

const LABELS: Record<string, string> = {
  BRIEFING_SAVED: 'Mensagem aos jogadores atualizada',
  COMBAT_ENCOUNTER_CREATED: 'Combate preparado',
  COMBAT_STARTED: 'Combate iniciado',
  COMBAT_TURN_ADVANCED: 'Turno avançado',
  COMBAT_ENDED: 'Combate encerrado',
  COMBAT_REMOVED: 'Combate apagado',
  COMBAT_HP_CHANGED: 'Vida alterada em combate',
  COMBAT_PARTICIPANT_UPDATED: 'Participante do combate alterado',
  FILE_ATTACHMENT_UPLOADED: 'Anexo adicionado',
  FILE_COMMENT_CREATED: 'Comentário adicionado',
  FILE_GRANT_GRANTED: 'Arquivo liberado para um jogador',
  FILE_GRANT_DISABLED: 'Liberação de arquivo desativada',
  FILE_GRANT_REVOKED: 'Acesso a um arquivo retirado',
  FILE_PERMANENTLY_DELETED: 'Arquivo excluído para sempre',
  FILE_PUBLISHED: 'Arquivo publicado',
  FILE_REVEALED: 'Arquivo revelado',
  FILE_UNPUBLISHED: 'Arquivo ocultado',
  FILES_PUBLISHED: 'Vários arquivos publicados',
  FILES_UNPUBLISHED: 'Vários arquivos ocultados',
  INVITE_ACCEPTED: 'Convite aceito',
  INVITE_CREATED: 'Convite enviado',
  INVITE_REVOKED: 'Convite cancelado',
  LOGIN: 'Entrada na conta',
  MEMBER_AUDIENCE_UPDATED: 'Grupo de segredos alterado',
  MEMBER_LEFT: 'Jogador saiu da campanha',
  MEMBER_REMOVED: 'Jogador removido',
  PARTY_LONG_REST: 'Descanso longo do grupo',
  PARTY_SHORT_REST: 'Descanso curto do grupo',
  PLAYER_CHARACTER_CREATED: 'Personagem criado por jogador',
  PLAYER_CHARACTER_UPDATED: 'Ficha alterada por jogador',
  PLAYER_MODE_ENABLED: 'Área do jogador ativada',
  PLAYER_MODE_DISABLED: 'Área do jogador pausada',
  PLAYER_VIEW_PREVIEWED: 'Acesso de jogador conferido',
  SCENE_FINISHED: 'Cena encerrada'
};

const text = (value: unknown) => typeof value === 'string' && value ? value : null;

/** Uma linha do registro da mesa, em português. `fileName` vem da lista de arquivos já carregada. */
export function describeAudit(event: { action: string; metadata: Record<string, unknown> }, fileName?: string) {
  const { names, name, seconds, hitPointDelta, isDefeated, round } = event.metadata ?? {};
  if (event.action === 'FILE_REVEALED' && fileName) return `${fileName} revelado para ${text(names) ?? 'todos'}`;
  if (event.action === 'FILE_UNPUBLISHED' && fileName) return `${fileName} ocultado`;
  if (event.action === 'FILE_PUBLISHED' && fileName) return `${fileName} publicado`;
  if (event.action === 'SCENE_FINISHED' && text(name)) return `Cena “${name}” encerrada${typeof seconds === 'number' ? ` em ${formatMinutes(Math.max(1, Math.round(seconds / 60)))}` : ''}`;
  if (event.action === 'COMBAT_TURN_ADVANCED' && text(name)) return `Turno: ${name}${typeof round === 'number' ? `, rodada ${round}` : ''}`;
  if (event.action === 'COMBAT_HP_CHANGED' && typeof hitPointDelta === 'number') return `${text(name) ?? 'Participante'}: ${Math.abs(hitPointDelta)} de ${hitPointDelta < 0 ? 'dano' : 'cura'}${isDefeated ? ', derrotado' : ''}`;
  const label = LABELS[event.action] ?? 'Alteração na campanha';
  return event.action.startsWith('COMBAT_') && text(name) ? `${label}: ${name}` : label;
}
