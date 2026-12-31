'use client';

import { useId, useRef, useState } from 'react';
import { buildCover, CAMPAIGN_COLORS, COVER_ARTS, cssUrl, resolveCover, type Hues } from '@/lib/cover';
import { readCoverFile } from '@/lib/coverImage';
import styles from './CoverPicker.module.css';

const same = (a: Hues, b: Hues) => a[0] === b[0] && a[1] === b[1];
const swatch = ([, accent]: Hues) => ({ background: `oklch(0.78 0.13 ${accent})` });

/** A imagem enviada chega à tela por um endereço; para gravar de novo é preciso o conteúdo dela. */
async function contentOf(source: string) {
  if (!source.startsWith('/api/')) return source;
  const blob = await (await fetch(source)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a capa atual.'));
    reader.readAsDataURL(blob);
  });
}

/** Escolha da capa e da cor. `value` é o que fica gravado na campanha. */
export function CoverPicker({ value, seed, disabled = false, onChange }: { value: string | null; seed: string; disabled?: boolean; onChange: (value: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [uploaded, setUploaded] = useState<Hues | null>(null);
  const cover = resolveCover(value, seed);
  const automatic = uploaded ?? (cover.art ? COVER_ARTS.find((art) => art.slug === cover.art)!.hues : null);
  const known = CAMPAIGN_COLORS.some((color) => same(color.hues, cover.hues));

  async function change(work: () => Promise<string>) {
    setError('');
    setReading(true);
    try {
      onChange(await work());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível usar esta imagem.');
    } finally {
      setReading(false);
    }
  }

  const upload = (file: File) => change(async () => {
    const { source, hues } = await readCoverFile(file);
    setUploaded(hues);
    return buildCover(source, hues);
  });
  const recolor = (hues: Hues | null) => change(async () => buildCover(await contentOf(cover.source), hues));

  return (
    <div className={styles.picker}>
      <fieldset disabled={disabled || reading}>
        <legend>Capa</legend>
        <div className={styles.arts}>
          {COVER_ARTS.map((art) => (
            <label key={art.slug} style={{ backgroundImage: `url(/capas/${art.slug}-p.webp)` }}>
              <input type="radio" name={`${id}-capa`} checked={cover.art === art.slug} onChange={() => { setUploaded(null); onChange(buildCover(`arte:${art.slug}`)); }} />
              <span>{art.label}</span>
            </label>
          ))}
          {!cover.art && <label style={{ backgroundImage: cssUrl(cover.thumb) }}><input type="radio" name={`${id}-capa`} checked readOnly /><span>Sua imagem</span></label>}
          <button type="button" onClick={() => input.current?.click()}>{reading ? 'Preparando' : cover.art ? 'Enviar imagem' : 'Trocar imagem'}</button>
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Imagem da capa" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file); }} />
      </fieldset>
      <fieldset disabled={disabled || reading}>
        <legend>Cor da campanha</legend>
        <div className={styles.colors}>
          {automatic && <label><input type="radio" name={`${id}-cor`} checked={same(automatic, cover.hues)} onChange={() => void recolor(cover.art ? null : automatic)} /><i style={swatch(automatic)} />Da capa</label>}
          {!automatic && !known && <label><input type="radio" name={`${id}-cor`} checked readOnly /><i style={swatch(cover.hues)} />Atual</label>}
          {CAMPAIGN_COLORS.map((color) => <label key={color.label}><input type="radio" name={`${id}-cor`} checked={same(color.hues, cover.hues) && !(automatic && same(automatic, cover.hues))} onChange={() => void recolor(color.hues)} /><i style={swatch(color.hues)} />{color.label}</label>)}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
