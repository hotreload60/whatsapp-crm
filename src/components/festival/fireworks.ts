// Fireworks and confetti on one canvas. No library. Draws fewer pieces on
// small or slow devices, and cuts down by itself if frames get slow.

type Piece = {
  kind: 'rocket' | 'spark' | 'paper';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  spin: number;
  burstAt?: number;
};

// On the light theme's day sky the sparks are deeper colours, not added light.
const FIRE_DAY = ['#d99400', '#e0315b', '#0a9c7b', '#2f7fe6', '#e8701a', '#6b4be0'];
const FIRE = ['#ffd257', '#ff6f91', '#5fe0c5', '#7cb8ff', '#ffa14a', '#ffffff'];
const PAPER = ['#ffcf3f', '#ff5d7d', '#25c2a0', '#4c9dff', '#ff9138', '#8f74f2'];
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (a: number, b: number) => a + Math.random() * (b - a);

export interface Fireworks {
  rocket: () => void;
  burst: (x: number, y: number, scale?: number) => void;
  confetti: () => void;
  stop: () => void;
}

export function startFireworks(canvas: HTMLCanvasElement): Fireworks | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const day = document.documentElement.dataset.mode === 'light';
  const fire = day ? FIRE_DAY : FIRE;
  const small = window.innerWidth < 700 || memory <= 4 || navigator.hardwareConcurrency <= 4;
  let quality = small ? 0.5 : 1;
  let dpr = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5);
  let w = 0;
  let h = 0;
  let raf = 0;
  let last = 0;
  let slow = 0;
  let pieces: Piece[] = [];

  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };

  const burst = (x: number, y: number, scale = 1) => {
    const color = pick(fire);
    const second = pick(fire);
    const n = Math.round(110 * quality * scale);
    const power = Math.min(w, h) * 0.85 * scale;
    for (let i = 0; i < n; i++) {
      // Even points on a ball, flattened by the camera: looks round, not like a ring.
      const up = 1 - (2 * (i + 0.5)) / n;
      const turn = i * 2.39996;
      const flat = Math.sqrt(1 - up * up);
      const v = power * between(0.86, 1.08);
      pieces.push({ kind: 'spark', x, y, vx: Math.cos(turn) * flat * v, vy: up * v, age: 0, life: between(1.1, 2), size: between(2, 3.6), color: i % 3 ? color : second, spin: 0 });
    }
  };

  const rocket = () => {
    const x = between(w * 0.14, w * 0.86);
    const target = between(h * 0.12, h * 0.4);
    pieces.push({ kind: 'rocket', x, y: h, vx: between(-20, 20), vy: -(h - target) / 0.55, age: 0, life: 0.55, size: 2.6, color: day ? '#d99400' : '#ffe7a8', spin: 0, burstAt: target });
  };

  const confetti = () => {
    const n = Math.round(70 * quality);
    for (const side of [0, 1]) {
      for (let i = 0; i < n; i++) {
        const angle = between(0.9, 1.45);
        const v = between(0.7, 1.7) * h;
        pieces.push({ kind: 'paper', x: side ? w + 8 : -8, y: h * 0.86, vx: Math.cos(angle) * v * (side ? -1 : 1), vy: -Math.sin(angle) * v, age: 0, life: between(3, 4.6), size: between(5, 10), color: pick(PAPER), spin: between(3, 11) });
      }
    }
  };

  const frame = (time: number) => {
    raf = requestAnimationFrame(frame);
    const real = last ? time - last : 16;
    last = time;
    slow = real > 30 && real < 250 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 12) {
      slow = 0;
      quality *= 0.6;
      pieces = pieces.filter((_, i) => i % 2 === 0);
      if (dpr > 1) {
        dpr = 1;
        resize();
      }
    }
    const dt = Math.min(real, 40) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const next: Piece[] = [];
    const bursts: Piece[] = [];
    for (const p of pieces) {
      p.age += dt;
      if (p.age >= p.life) {
        if (p.kind === 'rocket') bursts.push(p);
        continue;
      }
      const left = 1 - p.age / p.life;
      if (p.kind === 'paper') {
        p.vx *= 1 - 1.5 * dt;
        p.vy = p.vy * (1 - 1.5 * dt) + h * 0.75 * dt;
        p.x += (p.vx + Math.sin(p.age * 3 + p.spin) * 26) * dt;
        p.y += p.vy * dt;
        const turn = p.age * p.spin;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, left * 3);
        ctx.fillStyle = p.color;
        ctx.setTransform(dpr * Math.cos(turn * 0.6), dpr * Math.sin(turn * 0.6), -dpr * Math.sin(turn * 0.6) * Math.cos(turn), dpr * Math.cos(turn * 0.6) * Math.cos(turn), p.x * dpr, p.y * dpr);
        ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 1.7);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        if (p.kind === 'spark') {
          const drag = 1 - 2.1 * dt;
          p.vx *= drag;
          p.vy = p.vy * drag + h * 0.16 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
        ctx.globalAlpha = p.kind === 'rocket' ? 1 : left;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      }
      if (p.y < h + 40) next.push(p);
    }
    ctx.globalAlpha = 1;
    pieces = next;
    for (const b of bursts) burst(b.x, b.burstAt ?? b.y);
  };

  resize();
  window.addEventListener('resize', resize);
  raf = requestAnimationFrame(frame);
  return {
    rocket,
    burst,
    confetti,
    stop: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      pieces = [];
    },
  };
}
