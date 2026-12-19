// Full-screen overlay that draws the tracked hands: skeleton, lit fingertips,
// a pinch reticle, the menu charge ring and the closed-hand ring.

export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
const TIPS = [4, 8, 12, 16, 20];
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const COOL = '134,220,255';
const WARM = '255,190,110';

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = innerWidth * this.dpr;
    this.canvas.height = innerHeight * this.dpr;
  }

  draw(gestures, now) {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (const h of gestures.hands) {
      if (h.source !== 'cam' || !h.pts) continue;
      const a = clamp01(1 - (now - h.lastSeen - 70) / 130) * clamp01((now - h.born) / 160);
      if (a <= 0) continue;
      const col = h.pinch || h.fist ? WARM : COOL;
      const k = Math.max(0.6, Math.min(1.7, h.size / 110));

      // skeleton
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = `rgba(${col},${0.36 * a})`;
      ctx.beginPath();
      for (const [i, j] of BONES) {
        ctx.moveTo(h.pts[i].x, h.pts[i].y);
        ctx.lineTo(h.pts[j].x, h.pts[j].y);
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(${col},${0.65 * a})`;
      for (const p of h.pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, TAU);
        ctx.fill();
      }

      // lit fingertips — thumb and index brightest
      for (const i of TIPS) {
        const lead = i === 4 || i === 8;
        const p = h.pts[i];
        const r = (lead ? 20 : 12) * k;
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        glow.addColorStop(0, `rgba(255,255,255,${(lead ? 0.95 : 0.6) * a})`);
        glow.addColorStop(0.25, `rgba(${col},${(lead ? 0.7 : 0.4) * a})`);
        glow.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fill();
      }

      // cursor trail
      const tr = h.trail;
      for (let i = 1; i < tr.length; i++) {
        ctx.strokeStyle = `rgba(${col},${(i / tr.length) * 0.45 * a})`;
        ctx.lineWidth = (i / tr.length) * 3;
        ctx.beginPath();
        ctx.moveTo(tr[i - 1].x, tr[i - 1].y);
        ctx.lineTo(tr[i].x, tr[i].y);
        ctx.stroke();
      }

      // reticle: closes in as the pinch closes
      const R = 30 - 17 * h.pinchAmt;
      ctx.strokeStyle = `rgba(${col},${0.9 * a})`;
      ctx.lineWidth = h.pinch ? 2.5 : 1.4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, R, 0, TAU);
      ctx.stroke();
      const spin = h.pinch ? Math.PI / 4 : 0;
      ctx.beginPath();
      for (let q = 0; q < 4; q++) {
        const ang = spin + (q * Math.PI) / 2;
        ctx.moveTo(h.x + Math.cos(ang) * (R + 4), h.y + Math.sin(ang) * (R + 4));
        ctx.lineTo(h.x + Math.cos(ang) * (R + 11), h.y + Math.sin(ang) * (R + 11));
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.pinch ? 4.5 : 2, 0, TAU);
      ctx.fill();

      ctx.font = '11px "Share Tech Mono", monospace';
      ctx.fillStyle = `rgba(${col},${0.85 * a})`;
      ctx.fillText(`${h.side} · ${h.state}`, h.x + R + 18, h.y + 4);

      // two fingers held up: a ring fills, then the panel menu opens
      if (h.menuCharge > 0) {
        const rr = h.size * 0.9;
        ctx.strokeStyle = `rgba(${COOL},0.25)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.px, h.py, rr, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(h.px, h.py, rr, -Math.PI / 2, -Math.PI / 2 + TAU * h.menuCharge);
        ctx.stroke();
      }
      // closed hand: a tight ring around the fist
      if (h.fist) {
        ctx.strokeStyle = `rgba(${WARM},${0.8 * a})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(h.px, h.py, h.size * 0.62, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
