'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type SetStateAction } from 'react';
import { clampZoom, DEFAULT_BOARD_VIEW, fitNodes, zoomAround, type BoardPoint, type BoardView } from '@/lib/boardView';

const TAP_TOLERANCE = 5;

/**
 * Navegação do quadro com mouse, toque ou caneta: arrastar o fundo move, a roda
 * e o gesto de pinça mudam o zoom. `panFromCards` permite mover também a partir
 * de um cartão, quando os cartões não são arrastáveis.
 */
export function useBoardCanvas({ panFromCards = false, onPinch }: { panFromCards?: boolean; onPinch?: () => void } = {}) {
  const [view, setView] = useState<BoardView>(DEFAULT_BOARD_VIEW);
  const [panning, setPanning] = useState(false);
  const [wrap, setWrap] = useState<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, BoardPoint>());
  const panningId = useRef<number | null>(null);
  const travelled = useRef(0);
  const pinchStarted = useRef(onPinch);
  pinchStarted.current = onPinch;

  const attach = useCallback((element: HTMLDivElement | null) => {
    wrapRef.current = element;
    setWrap(element);
  }, []);

  const setPan = useCallback((pan: BoardPoint) => setView((current) => ({ ...current, pan })), []);
  const setZoom = useCallback((zoom: SetStateAction<number>) => setView((current) => ({ ...current, zoom: clampZoom(typeof zoom === 'function' ? zoom(current.zoom) : zoom) })), []);

  const zoomBy = useCallback((step: number) => {
    const area = wrapRef.current;
    setView((current) => zoomAround(current, { x: (area?.clientWidth ?? 0) / 2, y: (area?.clientHeight ?? 0) / 2 }, current.zoom + step));
  }, []);

  const fit = useCallback((nodes: BoardPoint[], size: { width: number; height: number }) => {
    const area = wrapRef.current;
    setView(fitNodes(nodes, { width: area?.clientWidth ?? 0, height: area?.clientHeight ?? 0 }, size));
  }, []);

  const isBoard = useCallback((target: EventTarget | null) => target === wrapRef.current || Boolean(worldRef.current?.contains(target as Node)), []);

  // O React registra a roda como passiva, e a página rolaria junto com o zoom.
  useEffect(() => {
    if (!wrap) return;
    const onWheel = (event: WheelEvent) => {
      if (!isBoard(event.target)) return;
      event.preventDefault();
      const box = wrap.getBoundingClientRect();
      const point = { x: event.clientX - box.left, y: event.clientY - box.top };
      setView((current) => zoomAround(current, point, current.zoom * Math.exp(-event.deltaY * 0.0012)));
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', onWheel);
  }, [isBoard, wrap]);

  const onPointerDownCapture = useCallback((event: ReactPointerEvent) => {
    if (event.button !== 0 || !isBoard(event.target)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      travelled.current = 0;
      const onBackground = event.target === wrapRef.current || event.target === worldRef.current;
      if (onBackground || panFromCards) {
        panningId.current = event.pointerId;
        setPanning(true);
      }
    } else if (pointers.current.size === 2) {
      panningId.current = null;
      travelled.current = Infinity;
      setPanning(false);
      pinchStarted.current?.();
    }
  }, [isBoard, panFromCards]);

  useEffect(() => {
    const active = pointers.current;
    const onMove = (event: PointerEvent) => {
      const before = active.get(event.pointerId);
      if (!before) return;
      const now = { x: event.clientX, y: event.clientY };
      const other = active.size === 2 ? [...active].find(([id]) => id !== event.pointerId)?.[1] : undefined;
      active.set(event.pointerId, now);
      const box = wrapRef.current?.getBoundingClientRect();
      if (other && box) {
        const ratio = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
        const middle = { x: (now.x + other.x) / 2 - box.left, y: (now.y + other.y) / 2 - box.top };
        const shift = { x: (now.x - before.x) / 2, y: (now.y - before.y) / 2 };
        setView((current) => zoomAround({ zoom: current.zoom, pan: { x: current.pan.x + shift.x, y: current.pan.y + shift.y } }, middle, current.zoom * ratio));
        return;
      }
      travelled.current += Math.hypot(now.x - before.x, now.y - before.y);
      if (panningId.current !== event.pointerId) return;
      setView((current) => ({ ...current, pan: { x: current.pan.x + now.x - before.x, y: current.pan.y + now.y - before.y } }));
    };
    const onEnd = (event: PointerEvent) => {
      active.delete(event.pointerId);
      if (panningId.current !== event.pointerId) return;
      panningId.current = null;
      setPanning(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, []);

  /** O clique que encerra um arrasto não deve abrir nada; o do teclado (`detail` 0) sempre vale. */
  const wasDragged = useCallback((click: { detail: number }) => click.detail > 0 && travelled.current > TAP_TOLERANCE, []);

  return { attach, wrapRef, worldRef, pan: view.pan, zoom: view.zoom, panning, setPan, setZoom, zoomBy, fit, onPointerDownCapture, wasDragged };
}
