// Small SVG charts that stretch with their box. Shapes use a 0–100 viewBox with
// preserveAspectRatio="none"; strokes keep their width (vector-effect), and all
// text lives in HTML next to the chart so it never stretches.

const f = (v) => +v.toFixed(2);
let uid = 0;

// Smooth line through points (Catmull-Rom → cubic Bézier).
function curve(pts) {
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    d += ` C ${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

// Filled area chart. values: numbers; max: top of the scale (default: the largest value).
export function area(values, { max, min = 0, cls = '' } = {}) {
  const hi = max ?? Math.max(...values);
  const span = Math.max(hi - min, 1e-9);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 94 - ((v - min) / span) * 84]);
  const line = curve(pts);
  const id = 'ag' + ++uid;
  return `<svg class="area ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".45"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${line} L 100 100 L 0 100 Z" fill="url(#${id})"/>
    <path d="${line}" fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
  </svg>`;
}

// Ring gauge, 0..1 (values above 1 show as full). The label goes in HTML over it.
const C = 2 * Math.PI * 42;
export function ring(frac, cls = '') {
  const v = Math.max(0, Math.min(1, frac || 0));
  return `<svg class="ring ${cls}" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="ring-track" cx="50" cy="50" r="42"/>
    <circle class="ring-fill" cx="50" cy="50" r="42" stroke-dasharray="${f(C * v)} ${f(C)}" transform="rotate(-90 50 50)"/>
  </svg>`;
}

// Donut: parts = [{ value, cls }]. Small gaps between the parts.
export function donut(parts) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  let at = 0;
  const arcs = parts
    .map((p) => {
      const len = (p.value / total) * C;
      const seg = `<circle class="donut-part ${p.cls}" cx="50" cy="50" r="42" stroke-dasharray="${f(Math.max(len - 1.5, 0))} ${f(C)}" stroke-dashoffset="${f(-at)}" transform="rotate(-90 50 50)"/>`;
      at += len;
      return seg;
    })
    .join('');
  return `<svg class="donut" viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="42"/>${arcs}</svg>`;
}
