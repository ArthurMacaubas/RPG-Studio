# Simplificação da interface do RPG Studio

**Aprovado em 2026-12-31.** Intenção: preparar e conduzir a mesa sem procurar onde cada coisa está.

## Metas
- Menu do Mestre com seis destinos: Visão geral, Biblioteca, Investigação, Sessões, Jogadores, Configurações. Favoritos continuam, recolhíveis.
- Biblioteca única: tipos viram filtros; Arquivados e Lixeira ficam dentro dela.
- Sessões: Preparar e Jogar. A Sala mostra objetivos, roteiro e checklist do planejamento escolhido. Sessões antigas (arquivos) continuam acessíveis.
- Quadro: Adicionar, Conectar, Explorar e zoom visíveis; o resto em "Ferramentas", um painel por vez.
- Ficha: texto primeiro; lateral em abas Detalhes, Relações e Atividade.
- Textos em linguagem de mesa.

## Fora do escopo e limites
- Nenhuma função, dado ou URL existente é removido. Sem migration.
- Não fundir os modelos `Session` e `CampaignFile SESSION`.
- Área do jogador e regras de permissão não mudam.
- Fracasso: esconder algo sem um caminho evidente até ele.

## Abordagens
1. **Reorganizar a navegação e as telas sobre as rotas e serviços atuais (escolhida):** baixo risco, sem mexer nos dados.
2. Só agrupar o menu em seções recolhíveis: mais rápido, mas mantém Quadro, Sessões e Ficha cheios.
3. Unificar os modelos de sessão e reescrever as telas: mais limpo no banco, porém exige migration e arrisca dados.

## Entrega
Etapas independentes: menu e Biblioteca; Sessões; Quadro; Ficha. Textos são revistos em cada etapa.

## A critério de quem constrói
Componentes de abas, estilos (seguindo os tokens atuais) e organização dos arquivos.
