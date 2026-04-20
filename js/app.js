/**
 * app.js — orchestrator
 *
 * Wires the fullpage scrolling engine to each chapter's lifecycle,
 * kicks off per-section animations, manages the Pretext-measured
 * breathing demo in Section 4, and keeps the dot navigation in sync.
 */

import { measure, readFontFromElement, warmUp, currentBackend } from './pretext-engine.js';
import { ParticleField } from './particles.js';
import { DotNav } from './nav.js';

const SECTION_COUNT = 5;

/* ---------------------------------------------------------------
 * Utilities
 * --------------------------------------------------------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function onNextFrame(fn) {
  return requestAnimationFrame(() => requestAnimationFrame(fn));
}

/** Split text into per-character spans for staggered entrance. */
function splitToChars(el) {
  const text = el.textContent;
  el.textContent = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') {
      frag.appendChild(document.createElement('br'));
      continue;
    }
    const span = document.createElement('span');
    span.className = 't-char';
    span.textContent = ch;
    span.style.transitionDelay = `${i * 18}ms`;
    frag.appendChild(span);
  }
  el.appendChild(frag);
  return $$('.t-char', el);
}

/* ---------------------------------------------------------------
 * Section 1 — ORIGIN
 * --------------------------------------------------------------- */

function prepareOrigin(root) {
  const page = $('.page--origin', root);
  const tagline = $('.origin__tagline .origin__tagline-inner', page);
  const chars = splitToChars(tagline);

  // Pretext-measure the tagline height now so the block reserves the right space
  // before any characters are revealed — prevents vertical jump on entrance.
  try {
    const font = readFontFromElement(tagline);
    const container = $('.origin__tagline', page);
    const width = container.getBoundingClientRect().width;
    const { height } = measure(tagline.textContent, { ...font, width });
    container.style.minHeight = `${height}px`;
  } catch (err) {
    /* non-fatal */
  }

  const play = () => {
    page.classList.add('is-revealed');
    // Tagline char reveal starts after the letter has drawn in.
    setTimeout(() => {
      chars.forEach((c) => c.classList.add('is-visible'));
    }, 900);
  };

  return { page, play };
}

/* ---------------------------------------------------------------
 * Section 2 — ANATOMY
 * --------------------------------------------------------------- */

function prepareAnatomy(root) {
  const page = $('.page--anatomy', root);

  // Re-balance column height: Pretext-style measurement just so we set
  // a deterministic min-height on the columns container (prevents jitter).
  const columnsEl = $('.anatomy__columns', page);
  const relayoutColumns = () => {
    if (!columnsEl) return;
    try {
      const font = readFontFromElement(columnsEl);
      // take a conservative single-column estimate, then halve for 2-col
      const width = columnsEl.getBoundingClientRect().width / 2 - 20;
      if (width <= 0) return;
      let totalHeight = 0;
      $$('p', columnsEl).forEach((p) => {
        const m = measure(p.textContent, { ...font, width });
        totalHeight += m.height + 16;
      });
      // one column's target is half
      const approxHalf = Math.ceil(totalHeight / 2);
      columnsEl.style.minHeight = `${approxHalf}px`;
    } catch (err) {
      /* non-fatal */
    }
  };

  relayoutColumns();
  window.addEventListener('resize', relayoutColumns);

  const play = () => page.classList.add('is-active');
  const leave = () => page.classList.remove('is-active');

  return { page, play, leave };
}

/* ---------------------------------------------------------------
 * Section 3 — RHYTHM
 * --------------------------------------------------------------- */

function prepareRhythm(root) {
  const page = $('.page--rhythm', root);
  const stage = $('.rhythm__stage', page);
  const lines = $$('.rhythm__line', page);

  // For each line, measure its rendered width with Pretext and compute a
  // horizontal offset so each sits at a subtly different position, creating
  // the "river" rhythm described in the spec.
  const applyOffsets = () => {
    const stageRect = stage.getBoundingClientRect();
    const stageWidth = stageRect.width;
    const lineFonts = lines.map((el) => readFontFromElement(el));
    const measured = lines.map((el, i) =>
      measure(el.textContent, { ...lineFonts[i], width: stageWidth })
    );

    // Find the widest line — treat it as the "center" anchor.
    const widest = Math.max(...measured.map((m) => m.lines[0]?.width || 0));

    lines.forEach((el, i) => {
      const w = measured[i].lines[0]?.width || 0;
      const maxOffset = Math.max(0, (stageWidth - w) * 0.5);
      // Alternate slight-left / slight-right offset, scaled by the
      // difference from the widest line. Shorter lines shift further.
      const slack = Math.max(0, widest - w);
      const dir = parseFloat(el.style.getPropertyValue('--dir')) || (i % 2 ? 1 : -1);
      const horizontalPct = 0.12 + (slack / Math.max(1, widest)) * 0.25;
      const offset = Math.min(maxOffset, stageWidth * horizontalPct) * dir;
      el.style.setProperty('--offset', `${Math.round(offset)}px`);
    });
  };

  applyOffsets();
  window.addEventListener('resize', applyOffsets);

  const play = () => {
    // Reapply in case the window resized while the section was hidden.
    applyOffsets();
    page.classList.add('is-active');
  };
  const leave = () => page.classList.remove('is-active');

  return { page, play, leave };
}

/* ---------------------------------------------------------------
 * Section 4 — FUTURE (the showcase)
 * --------------------------------------------------------------- */

function prepareFuture(root) {
  const page = $('.page--future', root);
  const breathing = $('#future-breathing', page);
  const textEl = $('#future-text', page);
  const canvas = $('#future-canvas', page);

  const statCPS = $('#stat-cps', page);
  const statWidth = $('#stat-width', page);
  const statHeight = $('#stat-height', page);
  const statLines = $('#stat-lines', page);

  const font = readFontFromElement(textEl);
  const text = textEl.textContent;

  let rafId = null;
  let running = false;
  let startT = 0;
  let callCount = 0;
  let lastCPSUpdate = 0;
  let cpsRolling = 0;
  let callsInSecond = 0;

  const field = new ParticleField(canvas);

  const minWidth = 320;
  const maxWidthCap = 1020;

  const tick = (now) => {
    if (!running) return;
    const elapsed = now - startT;

    // Oscillate width sinusoidally. Period ~ 5s.
    const vw = window.innerWidth;
    const maxWidth = Math.min(maxWidthCap, vw * 0.86);
    const span = (maxWidth - minWidth) / 2;
    const mid = minWidth + span;
    const width = mid + Math.sin(elapsed / 900) * span;

    // Update container width via custom property (CSS transform-free).
    breathing.style.setProperty('--width', `${Math.round(width)}px`);

    // Measure the text at this width — pure JS, no DOM reads.
    // We subtract the container's horizontal padding so the measurement
    // matches the actual text-area width.
    const innerPadding = 56; // matches CSS clamp roughly; good enough for live stats
    const textWidth = Math.max(80, width - innerPadding);

    const m = measure(text, { ...font, width: textWidth });
    callCount++;
    callsInSecond++;

    // Update stats at ~10Hz so the UI isn't flickering numbers.
    if (now - lastCPSUpdate > 100) {
      const elapsedSec = (now - lastCPSUpdate) / 1000;
      cpsRolling = Math.round(callsInSecond / elapsedSec);
      callsInSecond = 0;
      lastCPSUpdate = now;

      statCPS.textContent = cpsRolling.toString();
      statWidth.textContent = Math.round(textWidth).toString();
      statHeight.textContent = m.height.toString();
      statLines.textContent = m.lineCount.toString();
    }

    rafId = requestAnimationFrame(tick);
  };

  const play = () => {
    if (running) return;
    running = true;
    startT = performance.now();
    lastCPSUpdate = startT;
    callsInSecond = 0;
    page.classList.add('is-active');
    field.start();
    rafId = requestAnimationFrame(tick);
  };

  const leave = () => {
    running = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    field.stop();
    page.classList.remove('is-active');
  };

  return { page, play, leave };
}

/* ---------------------------------------------------------------
 * Section 5 — EPILOGUE
 * --------------------------------------------------------------- */

function prepareEpilogue(root, onBackToTop) {
  const page = $('.page--epilogue', root);
  const wrap = $('#epilogue-quote-wrap', page);
  const inner = $('.epilogue__quote-inner', wrap);
  const topBtn = $('#epilogue-top', page);

  const computeHeight = () => {
    // Measure the whole quote including caption with Pretext-style math.
    const font = readFontFromElement(inner);
    // Width comes from the wrap's current layout width.
    const width = wrap.getBoundingClientRect().width - 8;
    if (width <= 0) return;
    const { height } = measure(inner.textContent, { ...font, width });
    // Include space for caption + margin + cite line
    const totalHeight = height + 80;
    wrap.style.setProperty('--quote-height', `${totalHeight}px`);
  };

  computeHeight();
  window.addEventListener('resize', computeHeight);

  if (topBtn && typeof onBackToTop === 'function') {
    topBtn.addEventListener('click', onBackToTop);
  }

  const play = () => {
    computeHeight();
    page.classList.add('is-active');
  };
  const leave = () => page.classList.remove('is-active');

  return { page, play, leave };
}

/* ---------------------------------------------------------------
 * Orchestrator
 * --------------------------------------------------------------- */

function boot() {
  const wpInner = $('.wp-inner');
  const nav = new DotNav($('.dot-nav'), SECTION_COUNT);

  // Prepare sections up-front so initial measurements run on a visible DOM.
  const origin = prepareOrigin(document);
  const anatomy = prepareAnatomy(document);
  const rhythm = prepareRhythm(document);
  const future = prepareFuture(document);
  let fp = null;
  const epilogue = prepareEpilogue(document, () => {
    if (fp) fp.moveTo(0, true);
  });

  const sections = [origin, anatomy, rhythm, future, epilogue];

  const runFor = (index, hook) => {
    const s = sections[index];
    if (!s) return;
    if (typeof s[hook] === 'function') s[hook]();
  };

  if (typeof wpInner.fullpage !== 'function') {
    console.error('[app] fullpage engine not loaded — is zepto.fullpage/src/js.fullpage.js included?');
    return;
  }

  fp = wpInner.fullpage({
    page: '.page',
    start: 0,
    duration: 800,
    loop: false,
    drag: true,
    dir: 'v',
    der: 0.15,

    beforeChange: ({ next, cur }) => {
      if (cur >= 0) runFor(cur, 'leave');
    },
    change: ({ prev, cur }) => {
      nav.setActive(cur);
    },
    afterChange: ({ prev, cur }) => {
      runFor(cur, 'play');
    },
  });

  nav.attach(fp);
  nav.setActive(0);

  // Fire the first-section entrance animation after fullpage has laid things out.
  onNextFrame(() => {
    runFor(0, 'play');
  });

  // Keyboard navigation — arrows + page up/down
  window.addEventListener('keydown', (e) => {
    if (!fp) return;
    switch (e.key) {
      case 'ArrowDown':
      case 'PageDown':
        e.preventDefault();
        fp.moveNext(true);
        break;
      case 'ArrowUp':
      case 'PageUp':
        e.preventDefault();
        fp.movePrev(true);
        break;
      case 'Home':
        e.preventDefault();
        fp.moveTo(0, true);
        break;
      case 'End':
        e.preventDefault();
        fp.moveTo(SECTION_COUNT - 1, true);
        break;
      default:
        break;
    }
  });

  // Mouse-wheel → section change (zepto.fullpage only handles touch natively).
  let wheelLock = false;
  window.addEventListener(
    'wheel',
    (e) => {
      if (wheelLock || !fp) return;
      if (Math.abs(e.deltaY) < 10) return;
      wheelLock = true;
      if (e.deltaY > 0) fp.moveNext(true);
      else fp.movePrev(true);
      window.setTimeout(() => {
        wheelLock = false;
      }, 900);
    },
    { passive: true }
  );

  // Kick off Pretext CDN load in the background — we don't wait for it.
  warmUp().then(() => {
    console.info('[app] pretext-engine backend:', currentBackend());
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
