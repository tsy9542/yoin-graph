// Small custom monoline icons drawn in a 24-unit viewport.
const paths = {
  calendar:'M4 5h16a1 1 0 0 1 1 1v14H3V6l1-1M7 3v5M17 3v5M3 10h18M7 14h3M14 14h3M7 17h3',
  heart:'M12 20 4 12C-3 4 8 0 12 7 16 0 27 4 20 12Z',
  less:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12h8',
  search:'M19 10.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16.7 16.2l5 5',
  bookmark:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4.7L5 21Z',
  shuffle:'M3 6h2c7 0 7 12 14 12h2M3 18h2q3 0 5-3.5M14 9q2-3 5-3h2m-3-3 3 3-3 3m0 6 3 3-3 3',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17h.01',
  graph:'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M10.4 7.6l-4 7.6M13.6 7.6l4 7.6M8 18h8',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.3M3 12h.3M3 18h.3',
  sliders:'M2 7h4m4 0h12M2 17h12m4 0h4M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  down:'m6 9 6 6 6-6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  fit:'M9 4H5q-1 0-1 1v4M15 4h4q1 0 1 1v4M4 15v4q0 1 1 1h4M20 15v4q0 1-1 1h-4',
  close:'M6 6l12 12M6 18 18 6',
  eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  history:'M3 4v6h6M3 10a9 9 0 1 1 1.2 7M12 7v5l3 2',
  pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  spark:'M10 3Q9 12 2 13q7 0 8 9 1-9 8-9-7-1-8-10ZM19 2v6M16 5h6',
  check:'m4 12 5 5L20 6',
  link:'M10 8l3-3a4.5 4.5 0 1 1 6 6l-3 3M14 16l-3 3a4.5 4.5 0 1 1-6-6l3-3M8 16l8-8',
  series:'M3 4q4-1 9 2 5-3 9-2v15q-5-1-9 2-5-3-9-2ZM12 6v15',
  video:'M3 4h18v16H3ZM10 9l5 3-5 3Z'
}
export const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>'
