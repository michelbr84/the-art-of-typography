/**
 * nav.js
 *
 * Dot navigation wiring. Manages:
 *   - click → jump to section (uses the fullpage instance)
 *   - active dot highlighting
 *   - the vertical progress line height
 *
 * The orchestrator (app.js) passes us the fullpage instance.
 */

export class DotNav {
  constructor(root, sectionCount) {
    this.root = root;
    this.sectionCount = sectionCount;
    this.dots = Array.from(root.querySelectorAll('.dot-nav__dot'));
    this.line = root.querySelector('.dot-nav__line');
    this.fp = null; // set later via attach()
  }

  attach(fullpageInstance) {
    this.fp = fullpageInstance;

    this.dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const target = parseInt(dot.getAttribute('data-target'), 10);
        if (!Number.isNaN(target) && this.fp) {
          this.fp.moveTo(target, true);
        }
      });
    });
  }

  setActive(index) {
    this.dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === index);
    });
    this._updateProgress(index);
  }

  _updateProgress(index) {
    if (!this.line || this.sectionCount < 2) return;
    const pct = index / (this.sectionCount - 1);
    // Subtle highlight of the progress line above the active dot via CSS gradient stop.
    this.line.style.background = `linear-gradient(
      to bottom,
      rgba(255, 255, 255, 0.05) 0%,
      rgba(255, 255, 255, 0.35) ${Math.max(2, pct * 100)}%,
      rgba(255, 255, 255, 0.05) 100%
    )`;
  }
}
