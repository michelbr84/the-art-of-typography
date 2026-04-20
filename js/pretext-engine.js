/**
 * pretext-engine.js
 *
 * Text measurement + line-breaking layer used throughout the site.
 *
 * Strategy: try to use the real @chenglou/pretext module from a CDN;
 * if it is unavailable or its API is not what we expect, fall back to
 * a robust Canvas2D-based line breaker that performs zero DOM reads
 * and produces the same kind of answer Pretext would give us
 * ({ height, lineCount, lines }).
 *
 * Both backends are non-reflowing: measurements happen entirely in
 * JavaScript, so they can run at animation-frame rates without
 * triggering browser layout.
 */

const PRETEXT_CDN_URL = 'https://esm.run/@chenglou/pretext';

/* ---------------------------------------------------------------
 * Canvas backend — the always-available fallback
 * --------------------------------------------------------------- */

const _ctx = (() => {
  try {
    const c = document.createElement('canvas');
    return c.getContext('2d');
  } catch (err) {
    return null;
  }
})();

/** Build a CSS-shorthand font string from parts. */
function buildFont({ fontStyle = 'normal', fontWeight = 400, fontSize = 16, fontFamily = 'serif' }) {
  return `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
}

/** Measure one string's pixel width in the configured font. */
function measureText(ctx, text) {
  return ctx.measureText(text).width;
}

/**
 * Greedy word-wrap line breaker. Mirrors what CSS layout would do for
 * plain paragraphs. Supports explicit \n as a hard break.
 *
 * Returns an array of {text, width}.
 */
function breakLines(ctx, text, maxWidth) {
  const paragraphs = String(text).split(/\n/);
  const lines = [];

  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      lines.push({ text: '', width: 0 });
      continue;
    }
    const words = paragraph.split(/(\s+)/); // keep the whitespace as tokens
    let current = '';
    let currentWidth = 0;

    for (const token of words) {
      if (token === '') continue;
      const tokenWidth = measureText(ctx, token);
      const tentativeWidth = currentWidth + tokenWidth;

      if (tentativeWidth <= maxWidth || current === '') {
        current += token;
        currentWidth = tentativeWidth;
      } else {
        lines.push({ text: current.trimEnd(), width: measureText(ctx, current.trimEnd()) });
        current = token.replace(/^\s+/, '');
        currentWidth = measureText(ctx, current);
      }
    }

    if (current.length > 0 || paragraph.length === 0) {
      lines.push({ text: current.trimEnd(), width: measureText(ctx, current.trimEnd()) });
    }
  }

  return lines;
}

/**
 * Canvas backend implementation of measure().
 * Returns: { height, lineCount, lines, width, backend: 'canvas' }
 */
function canvasMeasure(text, opts) {
  const {
    width = 600,
    fontFamily = 'serif',
    fontWeight = 400,
    fontStyle = 'normal',
    fontSize = 16,
    lineHeight = 1.45,
  } = opts || {};

  if (!_ctx) {
    // Environment has no canvas (SSR, old browser) — return a rough estimate.
    const approxCharsPerLine = Math.max(1, Math.floor(width / (fontSize * 0.55)));
    const lineCount = Math.max(1, Math.ceil(String(text).length / approxCharsPerLine));
    return {
      height: Math.round(lineCount * fontSize * lineHeight),
      lineCount,
      lines: [],
      width,
      backend: 'estimate',
    };
  }

  _ctx.font = buildFont({ fontStyle, fontWeight, fontSize, fontFamily });
  const lines = breakLines(_ctx, text, width);
  const lineCount = lines.length;
  const height = Math.round(lineCount * fontSize * lineHeight);

  return { height, lineCount, lines, width, backend: 'canvas' };
}

/* ---------------------------------------------------------------
 * Pretext backend (optional, lazy-loaded)
 * --------------------------------------------------------------- */

let _pretextModule = null;      // resolved real module if it loads
let _pretextLoadAttempted = false;
let _pretextLoadPromise = null;

async function loadPretext() {
  if (_pretextLoadAttempted) return _pretextModule;
  _pretextLoadAttempted = true;

  _pretextLoadPromise = (async () => {
    try {
      const mod = await import(/* @vite-ignore */ PRETEXT_CDN_URL);
      // Validate expected API surface loosely
      const candidate =
        mod?.default && (typeof mod.default.prepare === 'function' || typeof mod.default === 'function')
          ? mod.default
          : mod;
      if (candidate && (typeof candidate.prepare === 'function' || typeof candidate === 'function')) {
        _pretextModule = candidate;
      }
    } catch (err) {
      // Silently fall back. Network issues, CORS, ESM compat — all land here.
      console.info('[pretext-engine] CDN load failed, using canvas backend:', err?.message || err);
      _pretextModule = null;
    }
    return _pretextModule;
  })();

  return _pretextLoadPromise;
}

/**
 * Try to measure with the real Pretext. Returns null if unsupported,
 * so the caller can fall through to the canvas backend.
 */
function pretextMeasure(text, opts) {
  if (!_pretextModule) return null;
  try {
    // @chenglou/pretext API is not perfectly stable across versions, so we
    // try a few common shapes and bail gracefully if none match.
    const fn = _pretextModule;
    if (typeof fn.prepare === 'function' && typeof fn.layout === 'function') {
      const prepared = fn.prepare(text, {
        font: buildFont(opts),
        fontSize: opts.fontSize,
      });
      const laidOut = fn.layout(prepared, { width: opts.width });
      if (laidOut && typeof laidOut.height === 'number') {
        return {
          height: Math.round(laidOut.height),
          lineCount: laidOut.lineCount || laidOut.lines?.length || 0,
          lines: laidOut.lines || [],
          width: opts.width,
          backend: 'pretext',
        };
      }
    }
  } catch (err) {
    // Any failure = fall back
  }
  return null;
}

/* ---------------------------------------------------------------
 * Public API
 * --------------------------------------------------------------- */

/**
 * Measure a block of text.
 *
 * @param {string} text
 * @param {object} opts
 * @param {number} opts.width            - container width in pixels
 * @param {string} [opts.fontFamily]     - CSS font-family
 * @param {number} [opts.fontWeight]     - numeric weight (100-900)
 * @param {string} [opts.fontStyle]      - 'normal' | 'italic'
 * @param {number} [opts.fontSize]       - px
 * @param {number} [opts.lineHeight]     - unitless multiplier
 *
 * @returns {{height: number, lineCount: number, lines: Array, width: number, backend: string}}
 */
export function measure(text, opts) {
  const fromPretext = pretextMeasure(text, opts);
  if (fromPretext) return fromPretext;
  return canvasMeasure(text, opts);
}

/**
 * Extract typographic properties from a real DOM element via
 * getComputedStyle (DOM read, done once per element during init).
 * We store the result so later measurements are pure JS.
 */
export function readFontFromElement(el) {
  const cs = getComputedStyle(el);
  return {
    fontFamily: cs.fontFamily,
    fontWeight: parseInt(cs.fontWeight, 10) || 400,
    fontStyle: cs.fontStyle || 'normal',
    fontSize: parseFloat(cs.fontSize) || 16,
    lineHeight: (() => {
      const lh = cs.lineHeight;
      if (!lh || lh === 'normal') return 1.45;
      const num = parseFloat(lh);
      if (/px$/.test(lh)) return num / (parseFloat(cs.fontSize) || 16);
      return num || 1.45;
    })(),
  };
}

/** Kick off background load of the real Pretext module (non-blocking). */
export function warmUp() {
  return loadPretext();
}

/** Introspection — which backend the latest measure() used. */
export function currentBackend() {
  return _pretextModule ? 'pretext' : (_ctx ? 'canvas' : 'estimate');
}
