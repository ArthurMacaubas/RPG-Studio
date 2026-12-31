const SHAPES = {
  overview: <path d="M1 1h6v6H1zm8 0h6v4H9zm0 6h6v8H9zM1 9h6v6H1z" />,
  library: <path d="M1 2h4v12H1zm5 0h4v12H6zm5.5.6 2.7-.6L16 13.5l-2.6.6z" />,
  investigation: <path d="M1 1h5v5H1zm9 9h5v5h-5zM5.5 7 7 5.5 10.5 9 9 10.5z" />,
  sessions: <path d="M2 1h2v14H2zm4 1h9v4H6zm0 7h6v4H6z" />,
  map: <path d="M1 3l4-2v12l-4 2zm5-2 4 2v12l-4-2zm5 2 4-2v12l-4 2z" />,
  timeline: <path d="M7 0h2v16H7zM1 2h5v3H1zm9 4h5v3h-5zM1 10h5v3H1z" />,
  players: <><circle cx="6" cy="5" r="3.2" /><path d="M0 14c0-7 12-7 12 0zm10.5-7.5a2.6 2.6 0 1 0 0-4.8zM13.5 14H16c0-3-1.5-5-3.7-5.2z" /></>,
  transfer: <path d="M4 1 8 5H5.2v6H2.8V5H0zm8 14-4-4h2.8V5h2.400v6H16z" />,
  settings: <path d="M1 3h7v2H1zm9-1h2v1h3v2h-3v1h-2zM1 11h3v2H1zm5-1h2v1h7v2H8v1H6z" />,
  trash: <path d="M6 1h4v1.5h4v2H2v-2h4zM3 6h10l-1 9H4z" />,
  dice: <path fillRule="evenodd" d="M8 0l7 4v8l-7 4-7-4V4zm0 2.300L3.800 10.500h8.400z" />,
  more: <path d="M1 3h14v2.2H1zm0 3.900h14v2.2H1zm0 3.900h14V13H1z" />
};

export type NavIconName = keyof typeof SHAPES;

export function NavIcon({ name }: { name: NavIconName }) {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">{SHAPES[name]}</svg>;
}
