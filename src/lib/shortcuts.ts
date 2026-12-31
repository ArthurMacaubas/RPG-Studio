/** Atalhos de uma tecla não valem enquanto se digita, com modificadores ou com uma janela aberta. */
export function isPlainKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || event.repeat) return false;
  const target = event.target as HTMLElement | null;
  if (target?.isContentEditable || target?.closest('input, select, textarea, [role="menu"]')) return false;
  return !document.querySelector('[role="dialog"], [role="alertdialog"]');
}
