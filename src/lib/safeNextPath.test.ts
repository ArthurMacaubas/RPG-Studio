import { describe, expect, it } from 'vitest';
import { safeNextPath, withNext } from './safeNextPath';

describe('safeNextPath', () => {
  it('aceita caminhos internos', () => {
    expect(safeNextPath('/convites/abc?x=1')).toBe('/convites/abc?x=1');
  });

  it.each([undefined, '', 'convites', 'https://malicioso.example', '//malicioso.example', '/\\malicioso.example', '/\t/malicioso.example', ['/a', '/b'], 'javascript:alert(1)'])('volta ao início para %j', (value) => {
    expect(safeNextPath(value)).toBe('/');
  });

  it('preserva o destino ao trocar entre login e cadastro', () => {
    expect(withNext('/registro', '/convites/abc')).toBe('/registro?next=%2Fconvites%2Fabc');
    expect(withNext('/registro', '/')).toBe('/registro');
  });
});
