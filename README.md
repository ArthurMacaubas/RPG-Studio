# RPG Campaign Studio

Criação, organização e condução de campanhas de RPG: biblioteca de fichas,
quadro de investigação, preparação e mesa de jogo, área do jogador e
importação/exportação. Next.js (App Router), TypeScript, CSS Modules, Prisma e
PostgreSQL.

## Rodando localmente

Crie um arquivo `.env` com o endereço do seu PostgreSQL:

```
DATABASE_URL="postgresql://usuario:senha@localhost:5432/rpg"
```

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Abra http://localhost:3000. Atrás de um proxy confiável que sobrescreva
`x-forwarded-for`, defina também `TRUST_PROXY_HEADERS="true"`.

Verificações: `npm run lint`, `npx tsc --noEmit`, `npm test` e `npm run build`.

## Publicação

A Vercel publica a branch `main` sozinha, mas **não** aplica migrations. Rode
`npx prisma migrate deploy` contra o banco de produção quando houver uma nova.

## Navegação do Mestre

O menu tem seis destinos: Visão geral, Biblioteca, Investigação, Sessões,
Jogadores e Configurações. O mapa fica em `src/lib/campaignNavigation.ts`; rotas
novas de campanha precisam entrar nele (há um teste que cobra isso). As rotas
antigas por tipo, como `/npcs`, redirecionam para `/arquivos?tipo=NPC`.

Em Sessões, **Preparar** edita o planejamento e **Jogar** mostra os objetivos, o
roteiro e o checklist dele. Os arquivos do tipo Sessão continuam na Biblioteca.

O jogador tem uma área própria (`/jogador`) com personagem, descobertas e mensagens do Mestre. Ao abrir uma tela do Mestre pelo endereço, ele é levado de volta para essa área; a autorização dos dados continua no servidor.

Em Configurações, o Mestre renomeia, arquiva, restaura ou exclui a campanha;
arquivada, ela sai da lista e os jogadores perdem o acesso. Nome e senha da conta
ficam em `/conta`.

## Convenções

- **Servidor:** rotas em `src/app/api` só validam a entrada e chamam
  `src/services`, onde ficam o Prisma e as permissões. Mensagens que o usuário
  pode ler usam `PublicApiError`; as demais são ocultadas.
- **Listas** não carregam o texto dos arquivos nem o conteúdo dos anexos. Use os
  selects de `src/lib/fileSelects.ts`, ou `include=data` na rota quando a tela
  precisa da ficha; anexos são servidos por
  `/api/attachments/[id]`, com checagem de acesso.
- **Visibilidade:** junte `publishedFileWhere` a outros filtros dentro de `AND`.
  Espalhado com `...`, um `OR` da busca apaga a regra que esconde do jogador os
  arquivos restritos.
- **Gravações em massa** usam `createMany`; uma por item estoura o tempo da
  transação. Dentro dela, use sempre o `tx`, nunca o `prisma` global.
- **Telas:** `PageHeader`, `Button`, `Panel` e `EmptyState` (`src/components/ui`).
  Ações que podem falhar passam por `useAction`; as que apagam algo pedem
  confirmação com `useConfirm`; campos com salvamento automático usam
  `useAutosave`; os quadros navegam com `useBoardCanvas` (mouse, toque e pinça).
- **Cores** vêm das variáveis de `src/styles/globals.css`, que têm versão clara e
  escura. Não fixe cores nos componentes.
- **Identidade**: a campanha é uma planta de masmorra impressa em azul. O amarelo
  (a tocha) marca só o que se aciona ou o que está escolhido. `DungeonPlan` desenha
  as plantas; `src/lib/dungeonPlan.ts` guarda a planta fixa da Visão geral e gera
  as capas a partir do nome da campanha.
- **Letras**: Grenze Gotisch só em títulos a partir de 21 px, Atkinson Hyperlegible
  Next no resto. Os arquivos ficam em `src/fonts` e não dependem de serviço externo.
- **Superfícies** são planas: a cor separa os blocos, e a borda fica para campos e
  botões. Sombra só no que flutua sobre a página.
- **Acessibilidade:** botões só com ícone dizem sobre o que agem
  (`Tirar dos favoritos: Bento`); o que abre algo é `Link` ou `button`.

## Estrutura de pastas

```
prisma/schema.prisma        modelo de dados completo
src/types/                  tipos compartilhados
src/lib/prisma.ts           singleton do Prisma Client
src/services/                regras de negócio (nunca Prisma direto nas rotas/páginas)
src/hooks/                  hooks de UI (tema, etc.)
src/components/             componentes reutilizáveis + seus .module.css
src/app/                    rotas (App Router) e API routes
```

Relatórios e decisões de cada versão: [docs/historico](docs/historico/VERSOES.md).
