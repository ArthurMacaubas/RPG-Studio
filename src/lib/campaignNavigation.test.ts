import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MENU, CAMPAIGN_SECTIONS, libraryHref, parseLibraryType, playerRedirect, resolveMenu, resolveSection } from './campaignNavigation';

const at = (route: string) => resolveSection(`/campaigns/c1${route}`, 'c1');

describe('navegação da campanha', () => {
  it('oferece seis destinos ao Mestre', () => {
    expect(CAMPAIGN_SECTIONS.map((section) => section.label)).toEqual(['Painel', 'Biblioteca', 'Investigação', 'Sessões', 'Jogadores', 'Configurações']);
  });

  it('leva todas as páginas ao menu lateral, com um só atalho por tecla', () => {
    const reachable = CAMPAIGN_MENU.flatMap((item) => [item.href, ...(item.pages ?? []).map((page) => page.href)]);
    for (const tab of CAMPAIGN_SECTIONS.flatMap((section) => section.tabs)) expect(reachable, tab.href).toContain(tab.href);
    const keys = CAMPAIGN_MENU.flatMap((item) => item.key ?? []);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('marca o item certo do menu lateral', () => {
    const menu = (route: string) => { const { item, pageHref } = resolveMenu(`/campaigns/c1${route}`, 'c1'); return [item?.id, pageHref]; };
    expect(menu('')).toEqual(['overview', null]);
    expect(menu('/arquivos/f1')).toEqual(['library', null]);
    expect(menu('/npcs')).toEqual(['library', null]);
    expect(menu('/arquivados')).toEqual(['library', '/arquivados']);
    expect(menu('/lixeira')).toEqual(['trash', null]);
    expect(menu('/mapa')).toEqual(['map', null]);
    expect(menu('/sala')).toEqual(['sessions', '/sala']);
    expect(menu('/jogador/investigacao')).toEqual(['players', '/jogador']);
    expect(menu('/documentacao-json')).toEqual(['transfer', '/documentacao-json']);
  });

  it('coloca cada rota existente em uma seção', () => {
    const root = path.resolve(__dirname, '../app/campaigns/[id]');
    const routes = readdirSync(root).filter((name) => statSync(path.join(root, name)).isDirectory() && existsSync(path.join(root, name, 'page.tsx')));
    expect(routes.length).toBeGreaterThan(15);
    for (const route of routes) expect(at(`/${route}`).section?.id, route).toBeTruthy();
  });

  it('identifica seção e aba, sem confundir prefixos', () => {
    expect(at('').section?.id).toBe('overview');
    expect(at('/lixeira')).toMatchObject({ section: { id: 'library' }, tabHref: '/lixeira' });
    expect(at('/sala')).toMatchObject({ section: { id: 'sessions' }, tabHref: '/sala' });
    expect(at('/jogador/investigacao')).toMatchObject({ section: { id: 'players' }, tabHref: '/jogador' });
    expect(at('/importar-exportar').section?.id).toBe('settings');
    expect(at('/desconhecida').section).toBeNull();
  });

  it('mantém o menu em Biblioteca dentro de uma ficha, sem aba ativa', () => {
    expect(at('/arquivos/f1')).toMatchObject({ section: { id: 'library' }, tabHref: null });
  });

  it('valida o tipo recebido pela URL', () => {
    expect(parseLibraryType('NPC')).toBe('NPC');
    expect(parseLibraryType('SESSION')).toBe('SESSION');
    expect(parseLibraryType('npc')).toBeUndefined();
    expect(parseLibraryType('toString')).toBeUndefined();
    expect(parseLibraryType(null)).toBeUndefined();
    expect(libraryHref('c1', 'CLUE')).toBe('/campaigns/c1/arquivos?tipo=CLUE');
    expect(libraryHref('c1')).toBe('/campaigns/c1/arquivos');
  });
});

describe('playerRedirect', () => {
  it.each([
    ['/campaigns/c1/jogador', null],
    ['/campaigns/c1/jogador/investigacao', null],
    ['/campaigns/c1/arquivos/f1', '/campaigns/c1/jogador?arquivo=f1'],
    ['/campaigns/c1/investigacao', '/campaigns/c1/jogador/investigacao'],
    ['/campaigns/c1/configuracoes', '/campaigns/c1/jogador'],
    ['/campaigns/c1', '/campaigns/c1/jogador']
  ])('%s leva a %s', (pathname, expected) => {
    expect(playerRedirect(pathname, 'c1')).toBe(expected);
  });
});
