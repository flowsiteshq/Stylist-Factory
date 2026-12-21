const glyphs={
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  people:'M15.5 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12.5 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 1 1 7.5 0M16 4a3.6 3.6 0 0 1 0 7M18 14a5 5 0 0 1 4 5v1',
  review:'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8zM8.5 14l2.5 2.5 5-5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4M17 3v4M3 10h18M7 14h1M12 14h1M7 17.5h1',
  chair:'M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6M3 10h3l1 5h10l1-5h3M12 15v6M7 21h10M7 11h10',
  bag:'M4 7h16l1 14H3L4 7ZM8 9V6a4 4 0 0 1 8 0v3',
  cards:'M3 6h18v14H3zM6 3h12M3 11h18m-14 5h4',
  community:'M21 11a9 9 0 0 1-9 9q-2 0-4-1L3 21l1.5-5A9 9 0 1 1 21 11M8 11h.1m3.9 0h.1m3.9 0h.1',
  finance:'M3 19V5a2 2 0 0 1 2-2h13v4M3 5q0 2 2 2h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2M21 12h-5a2 2 0 0 0 0 4h5',
  team:'M12 2q5 3 9 3v6q0 6-9 11-9-5-9-11V5q4 0 9-3ZM8.5 12l2.5 2.5 5-5',
  activity:'M3 12h4l3-9 4 18 3-9h4',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  check:'m5 12 4 4L19 6',arrowRight:'M4 12h16m-6-6 6 6-6 6',upRight:'M5 19 19 5M6 5h13v13',
  next:'m9 6 6 6-6 6',prev:'m15 6-6 6 6 6',down:'m6 9 6 6 6-6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  logout:'M10 3H4v18h6M9 12h12l-5-5m5 5-5 5',
  menu:'M3 6h18M3 12h18M3 18h13',close:'m6 6 12 12M18 6 6 18',plus:'M12 5v14M5 12h14',
  filter:'M3 5h18M6 12h12M9 19h6',more:'M5 12h.3m6.7 0h.3m6.7 0h.3',
  bell:'M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 20q2 3 4 0',
  edit:'m4 16 12-12 4 4-12 12-5 1 1-5zm10-10 4 4',
  active:'M11 20H2v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 4.5 3M13 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M15 12l2 2 5-5',
  layers:'m2 8 10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',refresh:'M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6m-5 4a8 8 0 0 0 14 5l3-3m0 6v-6h-6',
  settings:'M3 7h6M14 7h7M3 17h10m5 0h3M9 7a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M13 17a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0',
};
export const icon=name=>'<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(glyphs[name]||glyphs.grid)+'"/></svg>';
export const brand='<span class="brand"><img width="44" height="44" src="/images/blue.webp" alt="" style="border-radius:50%"><span>Stylist Factory<small>Administration</small></span></span>';

