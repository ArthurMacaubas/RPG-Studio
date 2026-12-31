import { PlayerChips, useFileAudience, usePlayers } from '@/components/PlayerAccess';
import { TypeLabel } from '@/components/TypeLabel';
import { Button, ButtonLink } from '@/components/ui/Button';
import { audienceLabel, audienceOf } from '@/lib/fileAccess';
import type { BoardEdgeItem, BoardNodeItem, CampaignFile, InvestigationHypothesis } from '@/types';
import type { OfficialRelationship } from './officialRelationship';
import styles from './page.module.css';

const STANCES = { SUPPORTS: 'a favor', CONTRADICTS: 'contra', CONTEXT: 'contexto' } as const;

type Props = {
  campaignId: string;
  node: BoardNodeItem;
  file: CampaignFile;
  nodes: BoardNodeItem[];
  edges: BoardEdgeItem[];
  relationships: OfficialRelationship[];
  hypotheses: InvestigationHypothesis[];
  onAccessChanged: (patch: Partial<CampaignFile>) => void;
  onConnect: () => void;
  onFocusFile: (fileId: string) => void;
  onRemove: () => void;
};

export default function NodeInspector({ campaignId, node, file, nodes, edges, relationships, hypotheses, onAccessChanged, onConnect, onFocusFile, onRemove }: Props) {
  const players = usePlayers();
  const { audience, saving, change } = useFileAudience(file.id, audienceOf(file), (next) => onAccessChanged(next === 'ALL'
    ? { playerVisibility: { isVisible: true }, restrictToGrants: false }
    : { playerVisibility: { isVisible: next.length > 0 }, restrictToGrants: true, grants: next.map((userId) => ({ userId, canView: true })) }));

  type Row = { id: string; other: BoardNodeItem; name: string };
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const byFile = new Map(nodes.map((item) => [item.fileId, item]));
  const rows = (incoming: boolean): Row[] => [
    ...relationships.flatMap((item): Row[] => {
      const other = byFile.get(incoming ? item.sourceId : item.targetId);
      return (incoming ? item.targetId : item.sourceId) === node.fileId && other ? [{ id: item.id, other, name: item.type.name }] : [];
    }),
    ...edges.flatMap((item): Row[] => {
      const other = byId.get(incoming ? item.fromNodeId : item.toNodeId);
      return (incoming ? item.toNodeId : item.fromNodeId) === node.id && other ? [{ id: item.id, other, name: item.label || 'fio solto' }] : [];
    })
  ];
  const evidence = hypotheses.flatMap((hypothesis) => hypothesis.evidence.filter((item) => item.fileId === node.fileId).map((item) => ({ id: item.id, title: hypothesis.title, stance: item.stance })));

  return (
    <section className={styles.details} aria-label={`Detalhes de ${node.file.name}`}>
      <header>
        <h2>{node.file.name}</h2>
        {file.description && <p>{file.description}</p>}
        <div>
          <ButtonLink variant="primary" href={`/campaigns/${campaignId}/arquivos/${node.fileId}`}>Abrir</ButtonLink>
          <Button variant="secondary" onClick={onConnect}>Conectar</Button>
        </div>
      </header>
      <dl>
        <dt>Tipo</dt><dd><TypeLabel type={node.file.type} /></dd>
        <dt>Acesso</dt><dd>{players.length ? <PlayerChips audience={audience} disabled={saving} onChange={(next) => void change(next)} /> : audienceLabel(audience)}</dd>
        <dt>Posição</dt><dd>{Math.round(node.x)}, {Math.round(node.y)}</dd>
      </dl>
      {[{ title: 'Entram', items: rows(true) }, { title: 'Saem', items: rows(false) }].map(({ title, items }) => items.length > 0 && (
        <div key={title}>
          <h3>{title} <span>{items.length}</span></h3>
          {items.map((item) => <button key={item.id} type="button" onClick={() => onFocusFile(item.other.fileId)}><TypeLabel type={item.other.file.type}>{item.other.file.name}</TypeLabel><span>{item.name.toLocaleLowerCase('pt-BR')}</span></button>)}
        </div>
      ))}
      {evidence.length > 0 && <div><h3>Evidência em <span>{evidence.length}</span></h3>{evidence.map((item) => <p key={item.id}>{item.title} <em data-stance={item.stance}>{STANCES[item.stance]}</em></p>)}</div>}
      <footer><button type="button" onClick={onRemove}>Tirar do quadro</button></footer>
    </section>
  );
}
