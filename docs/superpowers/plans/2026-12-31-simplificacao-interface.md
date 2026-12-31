# Simplificação da interface — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Reduzir o que aparece de uma vez no menu, Biblioteca, Sessões, Quadro e Ficha, sem remover funções.

**Architecture:** Um mapa de navegação puro alimenta menu, abas e cabeçalho. As telas continuam usando os serviços e APIs atuais. Execução direta nesta sessão.

**Tech Stack:** Next.js 14 (App Router), React 18, CSS Modules, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-simplificacao-interface-design.md`

## Global Constraints
- Sem migration, sem dependência nova, sem mudança em API, permissões ou área do jogador.
- Toda URL existente continua funcionando.
- Textos em português, sem nomes de modelos ou de etapas internas (Q08, CampaignFile, OWNER).

## Review Focus
- `?tipo=` inválido mostra todos os arquivos.
- Trocar o tipo limpa a seleção: ações em massa nunca atingem itens ocultos.
- Marcar itens rapidamente na Sala não perde marcações; falha ao salvar recarrega o estado real.
- Trocar um filtro do Quadro não abre nem fecha painéis; prévia de layout não pode ficar sem Confirmar/Cancelar.
- Trocar de aba na Ficha não descarta texto digitado.

### Task 1: Menu e Biblioteca
**Files:** Create `src/lib/campaignNavigation.ts` + `.test.ts`, `src/components/SectionTabs.tsx` + CSS; Modify `Sidebar.tsx`, `FavoritesSection.tsx`, `CampaignHeader.tsx`, `FileExplorer.tsx`, `campaigns/[id]/layout.tsx` e as páginas de tipo.
**Produces:** `resolveSection(pathname, campaignId): { section, tabHref }`, `CAMPAIGN_SECTIONS`, `LIBRARY_TYPES`, `parseLibraryType(value): FileType | undefined`, `libraryHref(campaignId, type?)`.
- [ ] Teste: seis seções na ordem do desenho; cada rota atual pertence à seção certa; tipo inválido → `undefined`. Ver falhar, implementar, ver passar.
- [ ] Menu do Mestre a partir de `CAMPAIGN_SECTIONS`; abas da seção sob o cabeçalho; Favoritos recolhível.
- [ ] `/npcs`, `/pistas` etc. redirecionam para `/arquivos?tipo=`; `FileExplorer` lê o tipo da URL e limpa a seleção ao trocar.
- [ ] Testes, tsc, lint, commit.

### Task 2: Sessões
**Files:** Create `src/lib/sessionRoom.ts` + `.test.ts`; Modify `SessionCommandCenter.tsx`, `sala/page.tsx`, `sessoes/*`.
**Produces:** `pickInitialSession(plans, files, requestedPlanId): { kind: 'plan' | 'file'; id: string } | null`, `toggleItem(items, id)`, `countDone(items)`.
- [ ] Teste: planejamento pedido vence; senão o primeiro não concluído; senão o último; senão o primeiro arquivo; senão `null`. Ver falhar, implementar, ver passar.
- [ ] Sala mostra objetivos, roteiro e checklist do planejamento, com gravação em fila; arquivos de sessão continuam selecionáveis. Combate recebe somente ID de planejamento (hoje recebe ID de arquivo, que a API recusa).
- [ ] Preparar: contexto recolhido abaixo do editor; "Levar para a mesa" salva e abre `/sala?plano=ID`.
- [ ] Testes, tsc, lint, commit.

### Task 3: Quadro
**Files:** Create `investigacao/BoardToolsMenu.tsx`; Modify `InvestigationBoardEditor.tsx` + CSS e os testes de texto-fonte afetados.
**Produces:** `type BoardPanel = 'filters' | 'diagnostics' | 'hypotheses' | 'annotations' | 'views' | 'layout'`; `BoardToolsMenu({ active, items, onSelect })`.
- [ ] Um estado `activePanel: BoardPanel | null` no lugar dos seis booleanos; camada de hipóteses independente do painel.
- [ ] Barra: Adicionar, Conectar, Explorar, Ferramentas, zoom. Menu acessível por teclado (setas, Esc).
- [ ] Testes, tsc, lint, commit.

### Task 4: Ficha e textos
**Files:** Create `src/components/ui/Tabs.tsx` + CSS; Modify `arquivos/[fileId]/page.tsx` e textos das telas de Mestre.
**Produces:** `Tabs({ label, tabs: { id, label, content }[] })`, painéis inativos com `hidden` (continuam montados).
- [ ] Texto principal antes da ficha de sistema; abas Detalhes, Relações, Atividade.
- [ ] Trocar textos técnicos; commit.

### Task 5: Verificação real
- [ ] PostgreSQL local, migrations, campanha de teste; percorrer as telas no navegador em desktop e celular.
- [ ] `npm test`, tsc, lint, build; push.
