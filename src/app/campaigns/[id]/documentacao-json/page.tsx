import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import styles from './page.module.css';

const example = `{
  "format": "rpg-campaign-studio",
  "version": 1,
  "exportedAt": "2026-08-19T12:00:00.000Z",
  "campaign": {
    "id": "campaign-source-id",
    "name": "A Casa sem Janelas",
    "description": "Uma investigação em uma cidade isolada.",
    "system": "ORDEM_PARANORMAL",
    "coverImage": null
  },
  "customSystem": {
    "attributes": [],
    "skills": [],
    "classes": [],
    "races": []
  },
  "files": [
    {
      "id": "file-source-id",
      "type": "NPC",
      "name": "Dra. Helena",
      "description": "Médica responsável pelo sanatório.",
      "content": "Anotações e informações narrativas.",
      "authorId": "author-source-id",
      "data": { "sheet": { "hp": 12 } },
      "isFavorite": true,
      "isArchived": false,
      "isTrashed": false,
      "trashedAt": null,
      "createdAt": "2026-08-19T12:00:00.000Z",
      "updatedAt": "2026-08-19T12:00:00.000Z",
      "tags": ["tag-clues"],
      "attachments": [],
      "comments": [],
      "history": []
    }
  ],
  "tags": [
    { "id": "tag-clues", "name": "Pistas", "color": "#7B5CFF", "icon": "Search", "description": null }
  ],
  "relationships": [],
  "favoriteFolders": [],
  "sessions": [],
  "timelineEvents": [],
  "board": { "nodes": [], "edges": [] },
  "playerMode": { "isEnabled": false, "visibility": [] }
}`;

export default function JsonDocumentationPage({ params }: { params: { id: string } }) {
  return (
    <div>
      <PageHeader title="Formato do arquivo" actions={<Link href={`/campaigns/${params.id}/importar-exportar`} className={styles.back}>Importar e exportar</Link>} />

      <Panel className={styles.panel} title="Princípios do formato">
        <p>O arquivo é uma cópia independente dos IDs internos do banco. Os IDs de origem são preservados no arquivo para que o importador consiga reconstruir tags, relacionamentos, favoritos, sessões, linha do tempo e quadro de investigação com novos IDs.</p>
        <p>O campo <code>format</code> deve ser <code>rpg-campaign-studio</code> e <code>version</code> deve ser <code>1</code>. O importador valida toda a estrutura antes de criar qualquer registro.</p>
        <p>O campo <code>authorId</code> preserva a autoria textual do arquivo, comentários e histórico. Em fichas de sistema personalizado, referências como <code>classId</code>, <code>raceId</code>, <code>attributeId</code>, <code>skillId</code> e as chaves de <code>attributes</code>/<code>skills</code> são remapeadas para os novos IDs criados durante a importação.</p>
      </Panel>

      <Panel className={styles.panel} title="Estrutura de alto nível">
        <dl className={styles.fields}>
          <div><dt><code>campaign</code></dt><dd>Metadados da campanha, sistema e capa.</dd></div>
          <div><dt><code>customSystem</code></dt><dd>Atributos, perícias, classes e raças quando o sistema é personalizado.</dd></div>
          <div><dt><code>files</code></dt><dd>Arquivos, conteúdo, dados específicos, tags, anexos e histórico.</dd></div>
          <div><dt><code>tags</code></dt><dd>Catálogo de tags referenciadas pelos arquivos.</dd></div>
          <div><dt><code>relationships</code></dt><dd>Ligações direcionais entre IDs de arquivos.</dd></div>
          <div><dt><code>favoriteFolders</code></dt><dd>Pastas e posições dos arquivos favoritos.</dd></div>
          <div><dt><code>sessions</code></dt><dd>Sessões, checklist, resumo e arquivos relacionados.</dd></div>
          <div><dt><code>timelineEvents</code></dt><dd>Eventos cronológicos ligados opcionalmente a arquivos.</dd></div>
          <div><dt><code>board</code></dt><dd>Nós, posições e conexões do Quadro de Investigação.</dd></div>
          <div><dt><code>playerMode</code></dt><dd>Visibilidade por arquivo; o modo é importado desligado por segurança.</dd></div>
        </dl>
      </Panel>

      <Panel className={styles.panel} title="Campos de arquivo">
        <p>Cada item de <code>files</code> representa um <code>CampaignFile</code>. O campo <code>type</code> aceita <code>NPC</code>, <code>CHARACTER</code>, <code>PUZZLE</code>, <code>DOCUMENT</code>, <code>CLUE</code>, <code>OBJECT</code>, <code>EVENT</code>, <code>SESSION</code>, <code>MAP</code>, <code>IMAGE</code>, <code>AUDIO</code>, <code>VIDEO</code>, <code>NOTE</code> e <code>LOCATION</code>. O objeto livre <code>data</code> mantém os campos específicos da ficha ou do tipo.</p>
      </Panel>

      <Panel className={styles.panel} title="Exemplo mínimo completo">
        <pre className={styles.code} tabIndex={0} role="region" aria-label="Exemplo em JSON">{example}</pre>
      </Panel>
    </div>
  );
}
