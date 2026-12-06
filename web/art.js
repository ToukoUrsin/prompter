// art.js: the toy theatre, drawn as paper cut-outs (all original SVG).
const INK = '#21140f', PAPER = '#f4e8cc', GOLD = '#d6a640', CRIMSON = '#8f1d26';
const shadow = 'filter="url(#cut)"';
export const DEFS = '<defs>' +
  '<filter id="cut" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="5" dy="7" stdDeviation="3" flood-color="#1a0c08" flood-opacity=".45"/></filter>' +
  '<filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .42  0 0 0 0 .3  0 0 0 .18 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
  '<radialGradient id="glow" cx="50%" cy="100%" r="70%"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>' +
  '</defs>';

// One shared <defs> in a visible zero-size SVG. Copies inside hidden screens break url(#id) in Chrome: an element whose filter points at a display:none <defs> is not drawn.
if (typeof document !== 'undefined') document.body.insertAdjacentHTML('afterbegin', '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + DEFS + '</svg>');

function floor(c1, c2, y = 690) {
  let s = '<rect x="0" y="' + y + '" width="1600" height="' + (900 - y) + '" fill="' + c1 + '"/>';
  for (let i = -12; i <= 12; i++) s += '<line x1="' + (800 + i * 70) + '" y1="' + y + '" x2="' + (800 + i * 200) + '" y2="900" stroke="' + c2 + '" stroke-width="3"/>';
  for (const yy of [720, 760, 815, 885]) s += '<line x1="0" y1="' + yy + '" x2="1600" y2="' + yy + '" stroke="' + c2 + '" stroke-width="3"/>';
  return s;
}
function chandelier(x, y, s = 1, lit = '#ffe2a0') {
  let g = '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" ' + shadow + '><line x1="0" y1="-200" x2="0" y2="0" stroke="' + INK + '" stroke-width="4"/>' +
    '<path d="M-110 20 Q0 90 110 20 L95 32 Q0 100 -95 32Z" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M-70 -10 Q0 40 70 -10" fill="none" stroke="' + GOLD + '" stroke-width="8"/>';
  for (const dx of [-110, -66, -22, 22, 66, 110]) g += '<rect x="' + (dx - 5) + '" y="-6" width="10" height="26" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="2"/><path d="M' + dx + ' -24 q-7 10 0 16 q7 -6 0 -16z" fill="' + lit + '"/>';
  return g + '</g>';
}
const BACKDROPS = {
  act1: () => '<rect width="1600" height="900" fill="#b9c6c7"/>' +
    '<g fill="#a7b6b8" stroke="#8b9c9e" stroke-width="3">' + [120, 420, 1000, 1300].map((x) => '<rect x="' + x + '" y="150" width="180" height="460" rx="6"/><rect x="' + (x + 22) + '" y="175" width="136" height="180"/>').join('') + '</g>' +
    '<g ' + shadow + '><rect x="640" y="90" width="320" height="520" fill="#2a3550"/><rect x="640" y="90" width="320" height="520" fill="none" stroke="' + GOLD + '" stroke-width="14"/>' +
    '<line x1="800" y1="90" x2="800" y2="610" stroke="' + GOLD + '" stroke-width="8"/><line x1="640" y1="300" x2="960" y2="300" stroke="' + GOLD + '" stroke-width="8"/>' +
    '<circle cx="880" cy="190" r="36" fill="#f2ecd2"/><circle cx="866" cy="182" r="34" fill="#2a3550"/>' +
    [[700, 160], [740, 240], [690, 400], [900, 380], [850, 500], [760, 470]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3" fill="#f2ecd2"/>').join('') + '</g>' +
    '<g ' + shadow + '><path d="M600 60 Q690 340 610 640 L560 640 L560 60Z" fill="' + CRIMSON + '"/><path d="M1000 60 Q910 340 990 640 L1040 640 L1040 60Z" fill="' + CRIMSON + '"/>' +
    '<rect x="540" y="44" width="520" height="34" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="3"/></g>' +
    '<g ' + shadow + '><rect x="1180" y="470" width="220" height="140" fill="#e9dcc0" stroke="' + INK + '" stroke-width="3"/><rect x="1196" y="440" width="188" height="34" fill="#cbb48a" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="1270" y="380" width="40" height="60" fill="#5f7e5a"/><circle cx="1290" cy="370" r="34" fill="#c84a52"/><circle cx="1268" cy="352" r="22" fill="#d9707a"/></g>' +
    floor('#8a6a4a', '#6f533a') + chandelier(800, 0, .9),
  act2: () => '<defs><linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec6d6"/><stop offset="1" stop-color="#f3d9a8"/></linearGradient></defs>' +
    '<rect width="1600" height="900" fill="url(#sky2)"/><circle cx="1180" cy="230" r="70" fill="#fff1c4"/>' +
    '<g ' + shadow + '><path d="M0 520 Q300 380 620 470 T1200 440 T1600 470 V900 H0Z" fill="#9db37a"/></g>' +
    '<g ' + shadow + '><path d="M0 600 Q420 500 820 590 T1600 560 V900 H0Z" fill="#7f9a5c"/></g>' +
    '<g ' + shadow + '><rect x="1120" y="330" width="300" height="250" fill="#ead7b2" stroke="' + INK + '" stroke-width="3"/><path d="M1100 335 L1270 240 L1440 335Z" fill="#b2543d" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="1240" y="470" width="60" height="110" fill="#6e4a33"/>' + [1150, 1340].map((x) => '<rect x="' + x + '" y="390" width="50" height="60" fill="#5c7891" stroke="' + INK + '" stroke-width="3"/>').join('') + '</g>' +
    [[150, 330], [260, 360], [420, 300], [1500, 330]].map(([x, y]) => '<g ' + shadow + '><path d="M' + x + ' ' + (y + 260) + ' Q' + (x - 38) + ' ' + (y + 140) + ' ' + x + ' ' + y + ' Q' + (x + 38) + ' ' + (y + 140) + ' ' + x + ' ' + (y + 260) + 'Z" fill="#3f5a33" stroke="' + INK + '" stroke-width="3"/></g>').join('') +
    '<g ' + shadow + '><path d="M560 900 Q720 700 800 640 Q880 700 1040 900Z" fill="#d8c08f"/></g>' +
    floor('#6e8a4f', '#5c7642', 760),
  act3: () => '<rect width="1600" height="900" fill="#c9a160"/>' +
    '<g fill="#b48c4f" stroke="' + INK + '" stroke-width="3">' + [80, 460, 840, 1220].map((x) => '<path d="M' + x + ' 640 V250 Q' + (x + 150) + ' 110 ' + (x + 300) + ' 250 V640Z"/>').join('') + '</g>' +
    '<g fill="#5b2a34">' + [110, 490, 870, 1250].map((x) => '<path d="M' + x + ' 640 V262 Q' + (x + 120) + ' 150 ' + (x + 240) + ' 262 V640Z"/>').join('') + '</g>' +
    '<g ' + shadow + '>' + [[300, 560], [1300, 560]].map(([x, y]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="150" ry="22" fill="#efe2c4" stroke="' + INK + '" stroke-width="3"/><rect x="' + (x - 140) + '" y="' + y + '" width="280" height="80" fill="#efe2c4" stroke="' + INK + '" stroke-width="3"/>' +
      [-90, -30, 30, 90].map((d) => '<path d="M' + (x + d - 10) + ' ' + (y - 50) + ' h20 l-6 28 v16 h8 v4 h-24 v-4 h8 v-16z" fill="#fff8e6" stroke="' + INK + '" stroke-width="2"/>').join('')).join('') + '</g>' +
    '<g id="guests" ' + shadow + '>' + [180, 330, 1180, 1340, 1460].map((x, k) => '<g transform="translate(' + x + ' 470)"><circle cx="0" cy="0" r="22" fill="' + INK + '"/><path d="M-40 160 Q-36 40 0 26 Q36 40 40 160Z" fill="' + ['#3a2c4f', '#6b1f2c', '#2d4038', '#4b2a1f', '#2f3a5c'][k] + '" stroke="' + INK + '" stroke-width="3"/></g>').join('') + '</g>' +
    floor('#7a4a2c', '#5f3920') + chandelier(560, 30, .8) + chandelier(1040, 30, .8),
};
let bdN = 0;
export function backdrop(id) {
  // ids defined inside a backdrop get a per-copy suffix: with two copies (stage + curtain call) Chrome resolves url(#id) to the first, which may sit in a hidden screen and draw nothing
  let s = BACKDROPS[id](); const k = ++bdN;
  for (const m of new Set([...s.matchAll(/id="([\w-]+)"/g)].map((x) => x[1]))) s = s.split('id="' + m + '"').join('id="' + m + '-' + k + '"').split('url(#' + m + ')').join('url(#' + m + '-' + k + ')');
  return '<svg class="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + s +
    '<rect width="1600" height="900" filter="url(#paper)" opacity=".9"/><rect y="560" width="1600" height="340" fill="url(#glow)"/></svg>';
}

// figures: 220 x 440, feet at y=430; a stick below; the mouth is .mouth
const face = (cx, cy, skin = '#f1d2b4') => '<ellipse cx="' + cx + '" cy="' + cy + '" rx="27" ry="32" fill="' + skin + '" stroke="' + INK + '" stroke-width="3"/>' +
  '<circle class="eye" cx="' + (cx - 10) + '" cy="' + (cy - 4) + '" r="3.2" fill="' + INK + '"/><circle class="eye" cx="' + (cx + 10) + '" cy="' + (cy - 4) + '" r="3.2" fill="' + INK + '"/>' +
  '<circle cx="' + (cx - 16) + '" cy="' + (cy + 8) + '" r="5" fill="#e89a8c" opacity=".7"/><circle cx="' + (cx + 16) + '" cy="' + (cy + 8) + '" r="5" fill="#e89a8c" opacity=".7"/>' +
  '<ellipse class="mouth" cx="' + cx + '" cy="' + (cy + 14) + '" rx="6" ry="4" fill="#6b1d22" stroke="' + INK + '" stroke-width="2"/>';
const FIG = {
  countess: '<path d="M18 430 Q40 250 92 210 L128 210 Q180 250 202 430Z" fill="#6f8fb8" stroke="' + INK + '" stroke-width="4"/>' +
    '<path d="M60 430 Q80 300 110 250 Q140 300 160 430Z" fill="#9db4d4" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M86 150 L134 150 L130 222 L90 222Z" fill="#6f8fb8" stroke="' + INK + '" stroke-width="4"/><path d="M92 160 h36" stroke="' + PAPER + '" stroke-width="5"/>' +
    '<path d="M86 160 Q52 190 66 236 L80 232 Q72 196 96 176Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/><path d="M134 160 Q168 190 154 236 L140 232 Q148 196 124 176Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="102" y="128" width="16" height="22" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<g fill="#f3f0ea" stroke="' + INK + '" stroke-width="3"><circle cx="110" cy="58" r="30"/><circle cx="84" cy="80" r="20"/><circle cx="136" cy="80" r="20"/><circle cx="110" cy="34" r="20"/></g>' + face(110, 100) +
    '<circle cx="134" cy="44" r="8" fill="#c84a52" stroke="' + INK + '" stroke-width="2"/>',
  giovanni: '<path d="M70 430 L80 300 L100 300 L98 430Z M122 430 L120 300 L140 300 L150 430Z" fill="#2a2230" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M74 310 L82 160 L138 160 L146 310Z" fill="#9c2230" stroke="' + INK + '" stroke-width="4"/><path d="M110 165 V305" stroke="' + GOLD + '" stroke-width="4" stroke-dasharray="6 10"/>' +
    '<path d="M60 160 Q30 300 52 360 L82 300 L82 170Z" fill="#1b1622" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M138 170 Q178 200 170 250 L156 248 Q158 210 132 190Z" fill="#9c2230" stroke="' + INK + '" stroke-width="3"/><circle cx="164" cy="254" r="9" fill="#f1d2b4" stroke="' + INK + '" stroke-width="2"/>' +
    '<path d="M92 150 L128 150 L124 166 L96 166Z" fill="#fff8e6" stroke="' + INK + '" stroke-width="3"/>' + face(110, 114) +
    '<path d="M86 108 Q84 84 110 80 Q136 84 134 108 Q128 92 110 92 Q92 92 86 108Z" fill="#2b1a12"/><path d="M98 132 Q110 138 122 132" stroke="#2b1a12" stroke-width="4" fill="none"/>' +
    '<path d="M58 82 Q110 56 162 82 L150 90 Q110 74 70 90Z" fill="#1b1622" stroke="' + INK + '" stroke-width="3"/><path d="M122 72 Q160 30 186 44 Q160 50 140 76" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="2"/>',
  zerlina: '<path d="M44 430 Q60 290 90 230 L130 230 Q160 290 176 430Z" fill="#d98a4e" stroke="' + INK + '" stroke-width="4"/>' +
    '<path d="M80 430 Q88 320 110 250 Q132 320 140 430Z" fill="#fbf3df" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M88 160 L132 160 L134 236 L86 236Z" fill="#4f6a3e" stroke="' + INK + '" stroke-width="4"/><path d="M88 168 L132 168" stroke="#fbf3df" stroke-width="6"/>' +
    '<path d="M88 170 Q60 200 70 250 L84 248 Q80 210 98 188Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/><path d="M132 170 Q160 200 150 250 L136 248 Q140 210 122 188Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="102" y="138" width="16" height="22" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M80 100 Q78 62 110 60 Q142 62 140 100 L148 170 L134 168 L132 110 L88 110 L86 168 L72 170Z" fill="#7a4a24" stroke="' + INK + '" stroke-width="3"/>' + face(110, 108) +
    [86, 100, 114, 128].map((x, k) => '<circle cx="' + x + '" cy="' + (70 - (k % 2) * 6) + '" r="7" fill="' + ['#e9c24a', '#ffffff', '#e06c75', '#ffffff'][k] + '" stroke="' + INK + '" stroke-width="2"/>').join(''),
  alfredo: '<path d="M78 430 L84 290 L106 290 L102 430Z M118 430 L114 290 L136 290 L142 430Z" fill="#1e1d2a" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M76 300 L82 158 L138 158 L144 300 L126 300 L110 210 L94 300Z" fill="#26283a" stroke="' + INK + '" stroke-width="4"/><path d="M94 160 L110 210 L126 160Z" fill="#fff8e6" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M100 160 L120 160 L110 176Z" fill="#c43c4a" stroke="' + INK + '" stroke-width="2"/>' +
    '<path d="M138 166 Q176 170 182 130 L168 126 Q164 156 132 182Z" fill="#26283a" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M176 92 h22 l-8 32 v18 h8 v4 h-22 v-4 h8 v-18z" fill="#fff8e6" stroke="' + INK + '" stroke-width="2"/><path d="M180 100 h14 l-3 14 h-8z" fill="#e9c24a"/>' +
    '<rect x="102" y="136" width="16" height="22" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' + face(110, 106) +
    '<path d="M82 100 Q80 66 112 64 Q140 66 138 96 Q126 82 104 84 Q90 86 82 100Z" fill="#3a2418" stroke="' + INK + '" stroke-width="2"/>',
  violetta: '<path d="M14 430 Q40 260 88 222 L132 222 Q180 260 206 430Z" fill="#f7f2ea" stroke="' + INK + '" stroke-width="4"/>' +
    '<path d="M30 430 Q70 330 110 300 Q150 330 190 430" fill="none" stroke="#d8cfc0" stroke-width="4"/><path d="M50 430 Q80 360 110 340 Q140 360 170 430" fill="none" stroke="#d8cfc0" stroke-width="4"/>' +
    '<path d="M88 156 L132 156 L132 226 L88 226Z" fill="#f7f2ea" stroke="' + INK + '" stroke-width="4"/><circle cx="96" cy="170" r="11" fill="#ffffff" stroke="' + INK + '" stroke-width="2"/><circle cx="96" cy="170" r="5" fill="#f0d9d9"/>' +
    '<path d="M88 164 Q52 160 46 120 L60 116 Q66 146 94 150Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M28 74 h22 l-8 32 v18 h8 v4 h-22 v-4 h8 v-18z" fill="#fff8e6" stroke="' + INK + '" stroke-width="2"/><path d="M32 82 h14 l-3 14 h-8z" fill="#e9c24a"/>' +
    '<path d="M132 164 Q160 196 150 244 L136 240 Q144 204 124 182Z" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="102" y="134" width="16" height="22" fill="#f1d2b4" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M80 102 Q76 56 110 56 Q146 56 140 102 Q134 80 110 80 Q88 80 80 102Z" fill="#2c1a14" stroke="' + INK + '" stroke-width="2"/><circle cx="110" cy="50" r="18" fill="#2c1a14"/>' + face(110, 104) +
    '<circle cx="136" cy="70" r="8" fill="#ffffff" stroke="' + INK + '" stroke-width="2"/>',
};
export function figure(kind) {
  return '<svg class="fig-svg" viewBox="0 0 220 520" aria-hidden="true">' +
    '<rect x="104" y="420" width="12" height="100" fill="#6b4a2e" stroke="' + INK + '" stroke-width="2"/>' +
    '<g class="body" ' + shadow + '>' + FIG[kind] + '</g>' +
    '<g class="huh" opacity="0"><circle cx="176" cy="38" r="26" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="3"/><text x="176" y="50" text-anchor="middle" font-family="Georgia,serif" font-size="36" font-weight="700" fill="' + INK + '">?</text></g></svg>';
}
export const CAST = {
  act1: [{ key: 'S', kind: 'countess', x: 50 }],
  act2: [{ key: 'G', kind: 'giovanni', x: 33 }, { key: 'Z', kind: 'zerlina', x: 67 }],
  act3: [{ key: 'A', kind: 'alfredo', x: 33 }, { key: 'V', kind: 'violetta', x: 67 }],
};
