import { DEFAULT_HUES, MAX_COVER_LENGTH, type Hues } from '@/lib/cover';

function toOklch(red: number, green: number, blue: number) {
  const [r, g, b] = [red, green, blue].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, chroma: Math.hypot(a, c), a, b: c };
}

/** Lê os matizes de uma capa: o fundo vem das áreas escuras e o destaque, das claras mais coloridas. */
export function huesFromPixels(pixels: ArrayLike<number>): Hues {
  const dark = { a: 0, b: 0, weight: 0 };
  const light = { a: 0, b: 0, weight: 0 };
  const total = pixels.length / 4;
  const colors = Array.from({ length: total }, (_, index) => toOklch(pixels[index * 4]!, pixels[index * 4 + 1]!, pixels[index * 4 + 2]!));
  const middle = colors.reduce((sum, color) => sum + color.lightness, 0) / (total || 1);
  for (const color of colors) {
    const isDark = color.lightness < middle;
    const group = isDark ? dark : light;
    const weight = isDark ? 1 : color.chroma ** 2 * color.lightness;
    group.a += color.a * weight;
    group.b += color.b * weight;
    group.weight += weight;
  }
  const hue = (group: typeof dark, fallback: number) => {
    if (!group.weight || Math.hypot(group.a, group.b) / group.weight < 0.012) return fallback;
    return (Math.round((Math.atan2(group.b, group.a) * 180) / Math.PI) + 360) % 360;
  };
  return [hue(dark, DEFAULT_HUES[0]), hue(light, DEFAULT_HUES[1])];
}

const MAX_WIDTH = 1600;

/** Reduz a imagem escolhida e devolve o conteúdo pronto para gravar, com as cores tiradas dela. */
export async function readCoverFile(file: Blob): Promise<{ source: string; hues: Hues }> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Este arquivo não é uma imagem que o navegador consiga abrir. Use JPG, PNG ou WebP.'); });
  const canvas = document.createElement('canvas');
  const draw = (width: number) => {
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round((width * bitmap.height) / bitmap.width));
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return context;
  };
  try {
    const hues = huesFromPixels(draw(64).getImageData(0, 0, canvas.width, canvas.height).data);
    // Imagens muito detalhadas perdem um pouco de tamanho até caberem no limite.
    for (let width = Math.min(MAX_WIDTH, bitmap.width); width >= 320; width *= 0.8) {
      draw(width);
      const source = canvas.toDataURL('image/jpeg', 0.82);
      if (source.length < MAX_COVER_LENGTH - 20) return { source, hues };
    }
  } finally {
    bitmap.close();
  }
  throw new Error('Não foi possível reduzir esta imagem. Tente outra.');
}
