# The Art of Typography

> An immersive, fullpage-scrolling editorial journey through the history and beauty of typography —
> built with vanilla JavaScript, a hand-rolled Pretext-style text engine, and
> [zepto.fullpage](https://github.com/yanhaijing/zepto.fullpage) for buttery chapter transitions.

Five full-screen chapters. No framework. No build step. Open it with a local server and scroll.

## Live preview

```bash
# any static server will do
npx serve .
# or
python3 -m http.server 8080
```

Then open http://localhost:8080.

> A local server is required — the site uses ES modules (`import` from local files),
> which browsers will not load over the `file://` protocol.

## The Five Chapters

| # | Chapter     | Concept |
|---|-------------|---------|
| 1 | **Origin**   | A massive wireframe "A" fills with gold; a poetic tagline emerges letter by letter. |
| 2 | **Anatomy**  | An editorial spread of the lowercase *g*, with SVG annotation lines drawing in sequentially. |
| 3 | **Rhythm**   | Lines of poetry cascade in at staggered horizontal offsets — a visual river shaped by text measurement. |
| 4 | **Future**   | The showcase. A "breathing" text container whose width oscillates every frame, with live layout stats (layouts / sec, width, height, lines) and a canvas glyph field. |
| 5 | **Epilogue** | A quiet, accordion-revealing quote. Click "Back to the beginning" to loop. |

## What makes it different

- **Reflow-free text measurement.** Every layout decision — the tagline height, the poetry
  offsets, the breathing container's line count, the accordion quote height — is computed
  with pure JavaScript using a Canvas2D line breaker. Zero `getBoundingClientRect`,
  zero `scrollHeight` reads, zero forced reflow. Pretext-style.

- **Frame-rate layouts.** Section 4 calls the text engine on every animation frame while
  its container width breathes in and out. A live counter confirms hundreds of layouts
  per second.

- **Graceful upgrade.** If the optional
  [@chenglou/pretext](https://github.com/chenglou/pretext) module loads from the CDN,
  it replaces the canvas backend transparently. If it doesn't, canvas measurement is
  already good enough.

- **Vanilla only.** No React, no bundler, no package.json. Just HTML, CSS, and ES modules.

## Tech stack

| Layer             | Technology                                           |
|-------------------|------------------------------------------------------|
| Structure         | Semantic HTML5                                       |
| Styling           | Vanilla CSS3 (custom properties, grid, gradients)    |
| Scrolling engine  | [zepto.fullpage](https://github.com/yanhaijing/zepto.fullpage) — vanilla JS build |
| Text engine       | Custom Canvas2D line breaker (+ optional Pretext)    |
| Typography        | Playfair Display, Inter, Space Mono (Google Fonts)   |
| Logic             | ES modules                                           |

## Project structure

```
.
├── index.html                   Entry point
├── css/
│   ├── base.css                 Reset, tokens, shell layout, dot-nav
│   ├── pages.css                Per-chapter visual design
│   └── animations.css           Keyframes and triggered entrances
├── js/
│   ├── app.js                   Orchestrator — wires fullpage to each chapter
│   ├── pretext-engine.js        Text measurement layer (canvas + optional Pretext)
│   ├── particles.js             Canvas glyph field for Section 4
│   └── nav.js                   Right-side dot navigation
├── zepto.fullpage/              Vendored scrolling engine (src/ only)
├── DESIGN.md                    Original design document / spec
└── README.md
```

## Controls

- **Scroll / swipe** — next or previous chapter
- **Arrow keys, Page Up/Down** — same as scroll
- **Home / End** — jump to first / last chapter
- **Dot navigation** — click any dot to jump directly
- **"Back to the beginning"** — in the Epilogue, loops back to Origin

## Accessibility

- All interactive elements are real `<button>`s with `aria-label`s.
- The dot navigation exposes chapter titles via tooltips and screen-reader labels.
- `prefers-reduced-motion` is respected — all animations collapse to near-instant.
- Text contrast meets WCAG AA for body copy on every chapter.

## Credits

- **Pretext** — [@chenglou/pretext](https://github.com/chenglou/pretext) by Cheng Lou (MIT) — inspiration for the reflow-free text engine.
- **zepto.fullpage** — by [yanhaijing](https://github.com/yanhaijing/zepto.fullpage) (MIT) — vendored under `zepto.fullpage/`.
- **Fonts** — [Playfair Display](https://fonts.google.com/specimen/Playfair+Display),
  [Inter](https://fonts.google.com/specimen/Inter), and
  [Space Mono](https://fonts.google.com/specimen/Space+Mono), all under the SIL Open Font License.

The Ellen Lupton paraphrase in the Epilogue is a respectful nod to *Thinking with Type*.

## License

[MIT](./LICENSE) © Michel Brito
