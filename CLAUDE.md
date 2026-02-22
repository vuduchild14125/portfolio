# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML/CSS/JS designer portfolio for Lasya (LAJO). No build system, no package manager — open files directly in a browser or serve with any static file server (e.g. `python3 -m http.server 8080`).

## Architecture

### Pages & Styles

- `index.html` — Homepage with Matter.js physics animation; uses `styles.css` + `app.js`
- `about.html` — About page; uses `styles.css` + `app.js`
- `oracle.html` — Case study page; **self-contains all CSS inline** (no `styles.css` link)
- Case study pages referenced but not yet created: `indian-elephants.html`, `connecticut-mobile-id.html`

Design tokens (colors, nav height, container width) are defined as CSS custom properties in `:root` at the top of `styles.css`. Case study pages duplicate these tokens inline.

### Homepage Interaction (`app.js`)

The homepage uses a **body class state machine** to control UI phases:
- `body.prestart` — initial state; canvas pointer events off, main content non-interactive
- `body.started` — triggered on first click/tap; hero text fades in, physics drops letters
- `body.show-work` — triggered on scroll; canvas drops behind content, work grid becomes interactive

The Matter.js world contains physics bodies for each LAJO letter (`L`, `A`, `J`, `O`) using their PNG textures as sprites. On start, the static initial bodies become dynamic and new letters spawn from the top via `setInterval`.

Key `app.js` responsibilities:
1. Matter.js engine setup (physics, walls, mouse constraint for drag)
2. Cursor-following helper bubbles (`#cursorHint`, `#dragHint`) shown in prestart state
3. Scroll-driven parallax on `.card.parallax .thumb` via CSS custom property `--py`
4. Reveal-on-scroll via `IntersectionObserver` for `.reveal` elements
5. `show-work` body class toggled on scroll to swap canvas z-index/pointer-events

### Typography

Adobe Fonts `freightdispcmp-pro` (serif italic) is loaded via `https://use.typekit.net/amk3cxx.css` and used for large display headings (`.hero h1`, `.about-title`, case study `h1`/`h2`).

### Brand Assets

The LAJO logo is composed of four separate image files: `L.png`, `brandtriangle.png` (A), `J.png`, `brandcircle.png` (O). These are also used as Matter.js physics body sprites in `app.js`.

## Conventions

- The nav is duplicated across all pages (no server-side includes or JS components).
- `prefers-reduced-motion` is respected: parallax and card hover transforms are disabled via media query in `styles.css` and checked via `window.matchMedia` in `app.js`.
