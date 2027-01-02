const paths = {
  pages:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  outline:'M4 5h.1M4 12h.1M4 19h.1M9 5h12M9 12h12M9 19h12',
  notes:'M3 4h18v13H9l-6 4z M7 9h10M7 13h6',
  previous:'M15 5l-7 7 7 7', next:'M9 5l7 7-7 7',
  out:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6',
  in:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6M10 7v6',
  highlight:'M7 12l10-10 5 5-10 10zM8 13l-4 4 3 2 4-3M2 22h18',
  fill:'M3 17l14-14 4 4L7 21H3zM14 6l4 4M13 21h8',
  open:'M3 18V4h7l2 3h8v4M3 19l3-8h16l-3 8z',
  copy:'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h9v7',
  ai:'M10 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9zM19 2v6M16 5h6',
  range:'M4 7v14h12M8 3h12v14H8zM14 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1z',
  send:'M2 10l20-8-8 20-3-9zM11 13L22 2',
  text:'M4 7V4h16v3M12 4v16M8 20h8', date:'M3 5h18v16H3zM7 3v5M17 3v5M3 11h18',
  check:'M3 12l6 6 12-13', cancel:'M5 5l14 14M5 19L19 5',
  draw:'M2 18C19 4 10-5 6 13s9-8 8 0 5 0 8 1M3 21h18',
  image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M16 7h.1',
  undo:'M8 4L3 9l5 5M3 9h12a6 6 0 0 1 0 12', redo:'M16 4l5 5-5 5M21 9H9a6 6 0 0 0 0 12',
  remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
};
export function Icon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
