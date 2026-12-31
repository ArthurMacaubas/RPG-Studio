/** Troca dois itens de lugar e devolve só as posições que mudam, desfazendo empates antigos. */
export function swapOrder(items: Array<{ id: string; order: number }>, from: number, to: number) {
  const moved = items[from];
  const other = items[to];
  if (!moved || !other) return [];
  const next = [...items];
  next[from] = other;
  next[to] = moved;
  let last = -1;
  const orders = items.map((item) => { last = Math.max(item.order, last + 1); return last; });
  return next.flatMap((item, index) => orders[index] === item.order ? [] : [{ id: item.id, order: orders[index]! }]);
}
