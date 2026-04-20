/**
 * particles.js
 *
 * Canvas glyph field for Section 4 (FUTURE). Letters drift slowly,
 * twinkle, and respawn when they leave the viewport. The system
 * is paused whenever the section is not active, so it never eats
 * CPU on other chapters.
 */

const GLYPH_POOL = [
  'A', 'a', 'Q', 'g', '&', 'R', '@', '§', '¶', '#', 'e', 'o',
  'T', 'f', 'W', '¥', '€', 'æ', 'ø', 'n', 'M', '∞', 'λ', '∫',
  'π', '∂', '≈', '¢', '©', '®', 'β', 'ω', 'α', 'Σ',
];

const COLORS = [
  'rgba(0, 245, 212, 0.85)',    // cyan
  'rgba(181, 55, 242, 0.75)',   // purple
  'rgba(250, 243, 224, 0.7)',   // ivory
];

export class ParticleField {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.running = false;
    this.rafId = null;
    this._onResize = this._onResize.bind(this);
    this._tick = this._tick.bind(this);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.lastT = 0;
  }

  _onResize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._populate(rect.width, rect.height);
  }

  _populate(w, h) {
    const targetCount = Math.min(
      90,
      Math.max(24, Math.round((w * h) / 22000))
    );
    this.particles = [];
    for (let i = 0; i < targetCount; i++) {
      this.particles.push(this._makeParticle(w, h, /* initial */ true));
    }
  }

  _makeParticle(w, h, initial) {
    const size = 12 + Math.random() * 44;
    return {
      x: Math.random() * w,
      y: initial ? Math.random() * h : h + size,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.45,
      rot: (Math.random() - 0.5) * 0.4,
      vrot: (Math.random() - 0.5) * 0.004,
      size,
      char: GLYPH_POOL[(Math.random() * GLYPH_POOL.length) | 0],
      color: COLORS[(Math.random() * COLORS.length) | 0],
      alpha: 0,
      alphaTarget: 0.35 + Math.random() * 0.55,
      fadeRate: 0.008 + Math.random() * 0.01,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.002 + Math.random() * 0.004,
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener('resize', this._onResize);
    this._onResize();
    this.lastT = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    window.removeEventListener('resize', this._onResize);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    // Clear the canvas so a cached frame isn't visible on return.
    const rect = this.canvas.getBoundingClientRect();
    this.ctx.clearRect(0, 0, rect.width, rect.height);
  }

  _tick(now) {
    if (!this.running) return;
    const dt = Math.min(48, now - this.lastT); // clamp big jumps
    this.lastT = now;

    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx * dt * 0.5;
      p.y += p.vy * dt * 0.5;
      p.rot += p.vrot * dt * 0.5;
      p.phase += p.phaseSpeed * dt;

      // Soft twinkle
      const twinkle = 0.7 + Math.sin(p.phase) * 0.3;
      p.alpha = Math.min(p.alphaTarget, p.alpha + p.fadeRate);

      // Respawn when off-screen
      if (p.y < -p.size * 1.5 || p.x < -p.size * 1.5 || p.x > w + p.size * 1.5) {
        Object.assign(p, this._makeParticle(w, h, false));
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.font = `400 ${p.size}px 'Space Mono', 'Courier New', monospace`;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.shadowBlur = 18;
      ctx.shadowColor = p.color;
      ctx.fillText(p.char, 0, 0);
      ctx.restore();
    }

    this.rafId = requestAnimationFrame(this._tick);
  }
}
