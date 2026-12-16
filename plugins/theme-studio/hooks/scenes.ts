// The backdrops: one SVG each, animated with its own CSS. Rules every scene keeps:
// the middle of the window, where the conversation sits, stays calm (the interest lives at the edges and corners);
// slow, soft motion; no filters, fonts or pictures; motion stops for people who ask the system for less of it.
const STILL = '@media (prefers-reduced-motion: reduce) { * { animation: none !important } }'

const glow = (id: string, color: string, peak: number) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${peak}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

// a darker veil down the middle, so the text column reads over any scene
const CALM = `<radialGradient id="calm" cx="0.5" cy="0.5" r="0.55"><stop offset="0" stop-color="#000" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`

// A responsive scene: the app sizes the drawing to the window but says nothing of its size, and a side pane makes the
// window narrow. So a scene is a full-size ground plus pieces pinned to the corners: each piece is its own <svg> with
// `meet`, which scales it whole into its corner box, so nothing important is cut off however wide or narrow it gets.
function fluid(style: string, defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><style>${style} ${STILL}</style><defs>${defs}</defs>${body}</svg>`
}

/** One piece pinned in a box given in percent of the window; `align` is where it sits in that box. */
function pin(x: number, y: number, w: number, h: number, viewBox: string, align: string, content: string): string {
  return `<svg x="${x}%" y="${y}%" width="${w}%" height="${h}%" viewBox="${viewBox}" preserveAspectRatio="${align} meet" overflow="visible">${content}</svg>`
}

/** A band that runs top to bottom of the whole window, stretched to fit it. */
function stretched(content: string): string {
  return `<svg x="0" y="0" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">${content}</svg>`
}

const fullCalm = '<rect width="100%" height="100%" fill="url(#calm)"/>'

/** Crimson Forge: a dark red-and-gold plate ground, a reactor core pulsing in the lower right, HUD rings turning
 *  in the upper left, a winged shield emblem low on the left, and a scan line sweeping down. Original shapes only. */
export function crimsonForgeSvg(): string {
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 * Math.PI) / 180
    const r1 = i % 3 === 0 ? 150 : 160
    return `<line x1="${(Math.cos(a) * r1).toFixed(1)}" y1="${(Math.sin(a) * r1).toFixed(1)}" x2="${(Math.cos(a) * 172).toFixed(1)}" y2="${(Math.sin(a) * 172).toFixed(1)}"/>`
  }).join('')
  const coils = Array.from({ length: 10 }, (_, i) => `<rect x="-9" y="-92" width="18" height="30" rx="3" transform="rotate(${i * 36})"/>`).join('')
  const hud = `<g transform="translate(200 200)" fill="none" stroke="#f5b301">
    <g class="spin" stroke-opacity=".35" stroke-width="2">${ticks}</g>
    <g class="spin r"><circle r="120" stroke-opacity=".28" stroke-width="3" stroke-dasharray="60 24"/></g>
    <circle r="80" stroke-opacity=".22" stroke-width="1.5"/>
    <g class="blink" fill="#f5b301" stroke="none" fill-opacity=".55"><rect x="-36" y="-4" width="72" height="8" rx="2"/></g>
  </g>`
  const reactor = `<g transform="translate(340 340)">
    <circle r="330" fill="url(#halo)" class="pulse"/>
    <g class="spin r" fill="none" stroke="#7fe3ff" stroke-opacity=".5" stroke-width="3"><circle r="150" stroke-dasharray="14 10"/></g>
    <g class="spin" fill="#9feaff" fill-opacity=".38">${coils}</g>
    <circle r="112" fill="none" stroke="#cfd6dc" stroke-opacity=".45" stroke-width="10"/>
    <circle r="58" fill="url(#core)" class="pulse"/>
    <circle r="26" fill="#eaffff" fill-opacity=".9"/>
  </g>`
  const emblem = `<g transform="translate(300 200)" class="pulse">
    <path d="M0 -170 L120 -110 L120 30 Q120 120 0 180 Q-120 120 -120 30 L-120 -110 Z" fill="#b3121c" fill-opacity=".16" stroke="#f5b301" stroke-opacity=".45" stroke-width="4"/>
    <path d="M0 -120 L80 -78 L80 26 Q80 88 0 128 Q-80 88 -80 26 L-80 -78 Z" fill="none" stroke="#f5b301" stroke-opacity=".3" stroke-width="2"/>
    <path d="M-120 -60 L-230 -120 L-200 -40 L-290 -60 L-200 20 L-120 0 Z" fill="#f5b301" fill-opacity=".12" stroke="#f5b301" stroke-opacity=".35" stroke-width="2"/>
    <path d="M120 -60 L230 -120 L200 -40 L290 -60 L200 20 L120 0 Z" fill="#f5b301" fill-opacity=".12" stroke="#f5b301" stroke-opacity=".35" stroke-width="2"/>
    <path d="M-46 -40 L0 -8 L46 -40 L46 -10 L0 22 L-46 -10 Z" fill="#f5b301" fill-opacity=".5"/>
    <circle cy="62" r="30" fill="url(#core)"/>
    <circle cy="62" r="12" fill="#eaffff" fill-opacity=".85"/>
  </g>`
  return fluid(
    `.spin{animation:spin 60s linear infinite}.spin.r{animation-duration:90s;animation-direction:reverse}
     .pulse{animation:pulse 4s ease-in-out infinite}
     .scan{animation:scan 9s linear infinite}
     .blink{animation:blink 2.6s steps(2) infinite}
     @keyframes spin{to{transform:rotate(360deg)}}
     @keyframes pulse{0%,100%{opacity:.55}50%{opacity:1}}
     @keyframes scan{from{transform:translateY(-14px)}to{transform:translateY(114px)}}
     @keyframes blink{50%{opacity:.15}}`,
    `<linearGradient id="plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a0507"/><stop offset=".55" stop-color="#14070a"/><stop offset="1" stop-color="#2b1a05"/></linearGradient>
     <linearGradient id="sweep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd66b" stop-opacity="0"/><stop offset=".5" stop-color="#ffd66b" stop-opacity=".18"/><stop offset="1" stop-color="#ffd66b" stop-opacity="0"/></linearGradient>
     <radialGradient id="emberBL" cx="0" cy="1" r="0.7"><stop offset="0" stop-color="#b3121c" stop-opacity=".35"/><stop offset="1" stop-color="#b3121c" stop-opacity="0"/></radialGradient>
     <radialGradient id="goldTR" cx="1" cy="0" r="0.6"><stop offset="0" stop-color="#f5b301" stop-opacity=".22"/><stop offset="1" stop-color="#f5b301" stop-opacity="0"/></radialGradient>
     ${glow('core', '#bff4ff', 0.95)}${glow('halo', '#5fd8ff', 0.45)}${CALM}`,
    `<rect width="100%" height="100%" fill="url(#plate)"/>
     <rect width="100%" height="100%" fill="url(#emberBL)"/><rect width="100%" height="100%" fill="url(#goldTR)"/>
     <g stroke="#f5b301" stroke-opacity=".10" stroke-width="2"><line x1="0" y1="26%" x2="22%" y2="26%"/><line x1="100%" y1="62%" x2="78%" y2="62%"/><line x1="0" y1="12%" x2="14%" y2="12%"/></g>
     ${pin(0, 0, 40, 45, '0 0 400 400', 'xMinYMin', hud)}
     ${pin(55, 45, 45, 55, '0 0 680 680', 'xMaxYMax', reactor)}
     ${pin(0, 50, 35, 50, '0 0 600 420', 'xMinYMax', emblem)}
     ${stretched('<rect class="scan" x="0" y="0" width="100" height="12" fill="url(#sweep)"/>')}
     ${fullCalm}`,
  )
}

/** Code Rain: green glyph columns falling down both edges of a black window; each edge is pinned to its side. */
export function codeRainSvg(): string {
  const side = (mirror: boolean) => Array.from({ length: 11 }, (_, i) => {
    const x = mirror ? 380 - 20 - i * 34 : 20 + i * 34
    const k = mirror ? i + 11 : i
    const len = 6 + ((k * 7) % 9)
    const cells = Array.from({ length: len }, (_, j) =>
      `<rect x="${x}" y="${j * 30}" width="14" height="20" rx="2" fill="#39ff88" fill-opacity="${((j + 1) / len * 0.6).toFixed(2)}"/>`).join('')
    const dur = 7 + ((k * 5) % 8)
    const delay = -((k * 13) % dur)
    return `<g class="fall" style="animation-duration:${dur}s;animation-delay:${delay}s">${cells}<rect x="${x}" y="${len * 30}" width="14" height="20" rx="2" fill="#d8ffe6"/></g>`
  }).join('')
  return fluid(
    `.fall{animation:fall 10s linear infinite}@keyframes fall{from{transform:translateY(-500px)}to{transform:translateY(1100px)}}`,
    `<radialGradient id="g" cx="0.5" cy="1" r="0.6"><stop offset="0" stop-color="#00ff66" stop-opacity=".12"/><stop offset="1" stop-color="#00ff66" stop-opacity="0"/></radialGradient>${CALM}`,
    `<rect width="100%" height="100%" fill="#020805"/><rect width="100%" height="100%" fill="url(#g)"/>
     ${pin(0, 0, 30, 100, '0 0 380 1000', 'xMinYMin', side(false))}
     ${pin(70, 0, 30, 100, '0 0 380 1000', 'xMaxYMin', side(true))}
     ${fullCalm}`,
  )
}

/** Neon Night: a synthwave sun setting behind a moving magenta-and-cyan grid. */
export function neonNightSvg(): string {
  // the grid floor fills the bottom 38% at any width (lines keep their thickness when stretched);
  // the sun is pinned whole, centred on the horizon, so it shrinks with a narrow window instead of being cut
  const v = Array.from({ length: 25 }, (_, i) => `<line x1="${800 + (i - 12) * 40}" y1="0" x2="${800 + (i - 12) * 260}" y2="380"/>`).join('')
  const h = Array.from({ length: 8 }, (_, i) => `<line class="row" style="animation-delay:${-i * 0.5}s" x1="0" y1="0" x2="1600" y2="0"/>`).join('')
  const sun = `<g class="sun" clip-path="url(#above)"><circle cx="300" cy="300" r="230" fill="url(#sunfill)" fill-opacity=".85"/>
    <g fill="#2a0b46">${[0, 1, 2, 3, 4].map(i => `<rect x="60" y="${170 + i * 30}" width="480" height="${4 + i * 3}"/>`).join('')}</g></g>`
  return fluid(
    `.row{animation:row 4s linear infinite}@keyframes row{from{transform:translateY(0);opacity:.2}to{transform:translateY(380px);opacity:1}}
     .sun{animation:sun 8s ease-in-out infinite alternate}@keyframes sun{to{transform:translateY(14px)}}`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0420"/><stop offset=".62" stop-color="#2a0b46"/><stop offset=".62" stop-color="#07020f"/><stop offset="1" stop-color="#0b0420"/></linearGradient>
     <linearGradient id="sunfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#ff2e88"/></linearGradient>
     <clipPath id="above"><rect width="600" height="320"/></clipPath>${CALM}`,
    `<rect width="100%" height="100%" fill="url(#sky)"/>
     ${pin(15, 22, 70, 40, '0 0 600 320', 'xMidYMax', sun)}
     <svg x="0" y="62%" width="100%" height="38%" viewBox="0 0 1600 380" preserveAspectRatio="none">
       <g stroke="#ff2e88" stroke-opacity=".55" stroke-width="2" vector-effect="non-scaling-stroke">${v.replace(/\/>/g, ' vector-effect="non-scaling-stroke"/>')}</g>
       <g stroke="#22e4ff" stroke-opacity=".5" stroke-width="2">${h.replace(/\/>/g, ' vector-effect="non-scaling-stroke"/>')}</g>
     </svg>
     ${fullCalm}`,
  )
}

/** Deep Space: slow twinkling stars and a drifting violet-blue nebula. */
export function deepSpaceSvg(): string {
  let seed = 7
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
  const stars = Array.from({ length: 140 }, (_, i) =>
    // placed in percent, so the star field spreads over whatever size the window is, stars staying round
    `<circle class="tw" style="animation-delay:${(-rnd() * 6).toFixed(1)}s" cx="${(rnd() * 100).toFixed(1)}%" cy="${(rnd() * 100).toFixed(1)}%" r="${(0.6 + rnd() * 1.8).toFixed(1)}"/>`).join('')
  const neb = (cx: number, cy: number, r: number, id: string) => `<circle class="neb" cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`
  return fluid(
    `.tw{animation:tw 6s ease-in-out infinite}@keyframes tw{50%{opacity:.25}}
     .neb{animation:neb 70s ease-in-out infinite alternate}@keyframes neb{to{transform:translate(-40px,30px)}}`,
    `${glow('n1', '#7b5cff', 0.35)}${glow('n2', '#2fb4ff', 0.25)}${glow('n3', '#ff5ca8', 0.18)}${CALM}`,
    `<rect width="100%" height="100%" fill="#04040f"/>
     ${pin(50, 0, 50, 55, '0 0 500 500', 'xMaxYMin', neb(330, 170, 400, 'n1'))}
     ${pin(0, 45, 50, 55, '0 0 500 500', 'xMinYMax', neb(160, 340, 380, 'n2'))}
     ${pin(65, 65, 35, 35, '0 0 300 300', 'xMaxYMax', neb(220, 220, 240, 'n3'))}
     <g fill="#ffffff">${stars}</g>
     ${fullCalm}`,
  )
}

/** Paper Light: a calm light theme, warm paper with soft ink washes drifting at the corners. */
export function paperLightSvg(): string {
  return fluid(
    `.wash{animation:wash 50s ease-in-out infinite alternate}@keyframes wash{to{transform:translate(60px,-30px)}}`,
    `${glow('w1', '#e8b07a', 0.35)}${glow('w2', '#9cc3b2', 0.3)}`,
    `<rect width="100%" height="100%" fill="#f7f1e6"/>
     ${pin(0, 0, 45, 55, '0 0 500 500', 'xMinYMin', '<circle class="wash" cx="80" cy="80" r="420" fill="url(#w1)"/>')}
     ${pin(55, 45, 45, 55, '0 0 500 500', 'xMaxYMax', '<circle class="wash" cx="440" cy="440" r="460" fill="url(#w2)"/>')}`,
  )
}

// ---- Spinners: one small animated drawing per theme, for the row that shows while a turn runs ----
const spin = (viewBox: string, style: string, body: string, size = 30) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}"><style>${style} ${STILL}</style>${body}</svg>`

/** Crimson Forge: a tiny reactor core: a ring of coils turning around a pulsing core. */
export function crimsonForgeSpinnerSvg(): string {
  const coils = Array.from({ length: 10 }, (_, i) => `<rect x="-4" y="-27" width="8" height="10" rx="1.5" transform="rotate(${i * 36})"/>`).join('')
  return spin('-40 -40 80 80',
    '.r{animation:r 3s linear infinite}.c{animation:c 1.4s ease-in-out infinite}@keyframes r{to{transform:rotate(360deg)}}@keyframes c{50%{opacity:.45}}',
    `<g class="r" fill="#9feaff" fill-opacity=".8">${coils}</g><circle r="33" fill="none" stroke="#f5b301" stroke-width="2" stroke-dasharray="10 6" class="r" style="animation-direction:reverse"/>
     <circle r="14" fill="#bff4ff" class="c"/><circle r="6" fill="#ffffff"/>`)
}

/** Code Rain: three glyph columns falling at different speeds. */
export function codeRainSpinnerSvg(): string {
  const col = (x: number, d: number, dl: number) => `<g class="f" style="animation-duration:${d}s;animation-delay:${dl}s">${[0, 1, 2, 3].map(j =>
    `<rect x="${x}" y="${j * 12}" width="8" height="9" rx="1" fill="#39ff88" fill-opacity="${(0.25 + j * 0.25).toFixed(2)}"/>`).join('')}</g>`
  return spin('0 0 48 48',
    '.f{animation:f 1.2s linear infinite}@keyframes f{from{transform:translateY(-52px)}to{transform:translateY(48px)}}',
    `<defs><clipPath id="k"><rect width="48" height="48"/></clipPath></defs><g clip-path="url(#k)">${col(6, 1.1, 0)}${col(20, 0.8, -0.4)}${col(34, 1.4, -0.7)}</g>`)
}

/** Neon Night: three bars of a synthwave equaliser rising and falling in magenta, amber and cyan. */
export function neonNightSpinnerSvg(): string {
  const bar = (x: number, c: string, dl: number) => `<rect class="b" style="animation-delay:${dl}s" x="${x}" y="8" width="9" height="32" rx="3" fill="${c}"/>`
  return spin('0 0 48 48',
    '.b{transform-box:fill-box;transform-origin:50% 100%;animation:b 1s ease-in-out infinite}@keyframes b{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}',
    `${bar(6, '#ff2e88', 0)}${bar(19.5, '#ffd166', -0.33)}${bar(33, '#22e4ff', -0.66)}`)
}

/** Deep Space: a small star circling a glowing point. */
export function deepSpaceSpinnerSvg(): string {
  return spin('-24 -24 48 48',
    '.o{animation:o 2.4s linear infinite}.o2{animation:o 3.6s linear infinite reverse}.g{animation:g 2s ease-in-out infinite}@keyframes o{to{transform:rotate(360deg)}}@keyframes g{50%{opacity:.5}}',
    `<circle r="5" fill="#9db5ff" class="g"/><circle r="9" fill="none" stroke="#7b5cff" stroke-opacity=".35"/><circle r="18" fill="none" stroke="#2fb4ff" stroke-opacity=".25"/>
     <g class="o"><circle cx="9" r="2.6" fill="#ffffff"/></g><g class="o2"><circle cx="18" r="2" fill="#ff5ca8"/></g>`)
}

/** Paper Light: three ink dots lifting in turn. */
export function paperLightSpinnerSvg(): string {
  const dot = (x: number, c: string, dl: number) => `<circle class="d" style="animation-delay:${dl}s" cx="${x}" cy="30" r="5" fill="${c}"/>`
  return spin('0 0 48 48',
    '.d{animation:d 1.2s ease-in-out infinite}@keyframes d{0%,100%{transform:translateY(0);opacity:.5}40%{transform:translateY(-14px);opacity:1}}',
    `${dot(10, '#b5552b', 0)}${dot(24, '#51473d', -0.2)}${dot(38, '#9cc3b2', -0.4)}`)
}

/** 7Span: a near-black ground in the company's brand reds. The logo mark (seven triangles) sits large in the upper right
 *  and small in the lower left, each triangle fading in turn; a thin four-red brand bar runs along the top. */
export function sevenSpanSvg(): string {
  // the seven triangles of the mark, with the brand's four reds, in the mark's own coordinates
  const tri: [string, string][] = [
    ['171.55,166.66 94.57,166.66 133.06,100', '#c60008'],
    ['133.06,100 210.04,100 171.55,166.66', '#e40922'],
    ['248.53,166.66 171.55,166.66 210.04,100', '#f71a27'],
    ['210.04,100 287.02,100 248.53,166.66', '#d6001a'],
    ['210.04,233.34 133.06,233.34 171.55,166.66', '#d6001a'],
    ['171.55,166.66 248.53,166.66 210.04,233.34', '#c60008'],
    ['133.06,233.34 210.04,233.34 171.55,300', '#f71a27'],
  ]
  const mark = (opacity: number) => `<g fill-opacity="${opacity}">${tri.map(([pts, c], i) =>
    `<polygon class="tri" style="animation-delay:${-i * 1.1}s" points="${pts}" fill="${c}"/>`).join('')}</g>`
  const bar = ['#c60008', '#d6001a', '#e40922', '#f71a27'].map((c, i) => `<rect x="${i * 25}" y="0" width="25" height="100" fill="${c}"/>`).join('')
  return fluid(
    `.tri{animation:tri 9s ease-in-out infinite}@keyframes tri{0%,100%{opacity:.55}50%{opacity:1}}
     .drift{animation:drift 40s ease-in-out infinite alternate}@keyframes drift{to{transform:translate(-14px,10px)}}`,
    `${glow('red', '#f71a27', 0.22)}${glow('grey', '#8a8f98', 0.07)}${CALM}`,
    `<rect width="100%" height="100%" fill="#0d0d0f"/>
     ${pin(55, 0, 45, 60, '0 0 400 400', 'xMaxYMin', '<circle class="drift" cx="320" cy="80" r="420" fill="url(#red)"/>')}
     ${pin(0, 45, 45, 55, '0 0 400 400', 'xMinYMax', '<circle class="drift" cx="60" cy="340" r="400" fill="url(#grey)"/>')}
     ${pin(62, 0, 38, 46, '90 96 202 208', 'xMaxYMin', `<g class="drift">${mark(0.28)}</g>`)}
     ${pin(2, 72, 16, 26, '90 96 202 208', 'xMinYMax', mark(0.16))}
     <svg x="0" y="0" width="100%" height="4" viewBox="0 0 100 100" preserveAspectRatio="none">${bar}</svg>
     ${fullCalm}`,
  )
}

/** The 7Span spinner mark: the logo's seven triangles lighting up one after another, in a loop. A small drawing for the
 *  row that shows while a turn runs. */
export function sevenSpanSpinnerSvg(): string {
  const tri: [string, string][] = [
    ['171.55,166.66 94.57,166.66 133.06,100', '#c60008'],
    ['133.06,100 210.04,100 171.55,166.66', '#e40922'],
    ['210.04,100 287.02,100 248.53,166.66', '#d6001a'],
    ['248.53,166.66 171.55,166.66 210.04,100', '#f71a27'],
    ['171.55,166.66 248.53,166.66 210.04,233.34', '#c60008'],
    ['210.04,233.34 133.06,233.34 171.55,166.66', '#d6001a'],
    ['133.06,233.34 210.04,233.34 171.55,300', '#f71a27'],
  ]
  const polys = tri.map(([pts, c], i) => `<polygon class="t" style="animation-delay:${(i * 0.18).toFixed(2)}s" points="${pts}" fill="${c}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="90 96 202 208" width="30" height="31"><style>.t{opacity:.18;animation:on 1.6s ease-in-out infinite}@keyframes on{0%,100%{opacity:.18}20%{opacity:1}55%{opacity:.18}}${STILL}</style>${polys}</svg>`
}
