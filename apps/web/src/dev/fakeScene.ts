/** Dev-only placeholder "illustrations": soft SVG night scenes as data URLs. */
const PALETTES = [
  ['#2e2758', '#b8a6f0', '#f4b393'],
  ['#1f3a5f', '#9ad1d4', '#ffd6a5'],
  ['#3d2c5e', '#f4b393', '#ffe8d6'],
  ['#20304f', '#c3b1e1', '#fbe7c6'],
];

export function fakeScene(seed: number): string {
  const [bg, mid, glow] = PALETTES[seed % PALETTES.length];
  const r = (n: number) => ((Math.sin(seed * 999 + n * 77) + 1) / 2);
  const stars = Array.from({ length: 30 }, (_, i) =>
    `<circle cx="${(r(i) * 1024).toFixed(0)}" cy="${(r(i + 50) * 500).toFixed(0)}" r="${(r(i + 9) * 4 + 1).toFixed(1)}" fill="#fff" opacity="${(r(i + 3) * 0.7 + 0.3).toFixed(2)}"/>`,
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><radialGradient id="g" cx="${30 + r(1) * 40}%" cy="25%" r="80%"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs>
<rect width="1024" height="1024" fill="url(#g)"/>${stars}
<circle cx="${200 + r(2) * 600}" cy="220" r="90" fill="${glow}"/>
<ellipse cx="300" cy="820" rx="420" ry="160" fill="${glow}" opacity=".35"/>
<ellipse cx="780" cy="880" rx="400" ry="170" fill="${mid}" opacity=".45"/>
<g transform="translate(${380 + r(4) * 200} 560)"><ellipse rx="90" ry="70" fill="#fff" opacity=".9"/><circle cx="-30" cy="-10" r="9" fill="${bg}"/><circle cx="30" cy="-10" r="9" fill="${bg}"/><path d="M-20 20 Q0 38 20 20" stroke="${bg}" stroke-width="6" fill="none" stroke-linecap="round"/></g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
