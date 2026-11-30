// School colors. With no school picked, RoomMe wears its own colors (index.css).
// Once a student picks where they study, the whole site switches to that school's colors.
//
// Each school needs:
//   main    buttons and the big homepage band (white text must be readable on it)
//   accent  links, "selected" states and the avatar (also white-text safe)
//   band    the homepage band behind "Where do you study?"; leave out to use `main`
//   pop     highlight color for stickers like "5 min walk" (ink text sits on it, so keep it light)
// Text colors on the band are worked out automatically.
// Colors are close matches to each school's official colors. Edit or add schools here.
const SchoolTheme = {
  ROOMME: { main: '#D62E17', accent: '#1F3FCB', band: '#FFC629', pop: '#FFC629' },

  schools: {
    'up-diliman': { main: '#7B1113', accent: '#014421', pop: '#F4D58D' },
    'up-manila':  { main: '#7B1113', accent: '#014421', pop: '#F4D58D' },
    'ateneo':     { main: '#003A70', accent: '#003A70', pop: '#C9DAF0' },
    'dlsu':       { main: '#00703C', accent: '#00703C', pop: '#BFE6CC' },
    'ust':        { main: '#1A1A1A', accent: '#7A5C00', band: '#FDB913', pop: '#FDB913' },
    'feu':        { main: '#00563F', accent: '#00563F', band: '#FFC72C', pop: '#FFC72C' },
    'pup':        { main: '#7A0019', accent: '#7A0019', band: '#FFD100', pop: '#FFD100' },
    'mapua':      { main: '#C8102E', accent: '#A00D25', band: '#FFC425', pop: '#FFC425' },
    'adamson':    { main: '#0033A0', accent: '#0033A0', pop: '#C7D5F2' },
    'ue':         { main: '#C8102E', accent: '#A00D25', pop: '#F8CDD3' },
    'sanbeda':    { main: '#B5121B', accent: '#B5121B', pop: '#F6CACC' },
    'plm':        { main: '#0038A8', accent: '#0038A8', band: '#FCD116', pop: '#FCD116' },
    'lpu':        { main: '#A6192E', accent: '#53565A', pop: '#F3CCD2' },
  },

  INK: '#17130E',
  current: '',

  get(id) {
    return this.schools[id] || null;
  },

  // ─── Color math ────────────────────────────────────────────────────────────
  rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },
  hex(rgb) {
    return '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  },
  mix(a, b, t) { // t = how much of b
    const x = this.rgb(a), y = this.rgb(b);
    return this.hex(x.map((v, i) => v + (y[i] - v) * t));
  },
  luminance(hex) {
    return this.rgb(hex).map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  },
  contrast(a, b) {
    const [l1, l2] = [this.luminance(a), this.luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  },
  // Ink or white, whichever reads better
  textOn(bg) {
    return this.contrast(bg, '#FFFFFF') >= this.contrast(bg, this.INK) ? '#FFFFFF' : this.INK;
  },

  // ─── Apply ─────────────────────────────────────────────────────────────────
  apply(id) {
    const school = this.get(id);
    const c = school || this.ROOMME;
    const root = document.documentElement;
    const band = c.band || c.main;
    const onBand = this.textOn(band);
    const set = (k, v) => root.style.setProperty(k, v);

    if (!school) {
      // Back to RoomMe's own colors from index.css
      ['--red', '--red-dark', '--blue', '--blue-dark', '--blue-tint', '--yellow', '--yellow-soft',
        '--hero', '--on-hero', '--on-hero-2', '--accent-primary-rgb'].forEach(k => root.style.removeProperty(k));
      delete root.dataset.school;
    } else {
      set('--red', c.main);
      set('--red-dark', this.mix(c.main, '#000000', 0.18));
      set('--blue', c.accent);
      set('--blue-dark', this.mix(c.accent, '#000000', 0.18));
      set('--blue-tint', this.mix(c.accent, '#FFFFFF', 0.9));
      set('--yellow', c.pop);
      set('--yellow-soft', this.mix(c.pop, '#FFFFFF', 0.72));
      set('--hero', band);
      set('--on-hero', onBand);
      set('--on-hero-2', onBand === '#FFFFFF' ? 'rgba(255,255,255,0.86)' : this.INK);
      set('--accent-primary-rgb', this.rgb(c.accent).join(', '));
      root.dataset.school = id;
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', band);
    this.current = school ? id : '';
  },

  // School logos for the "Where do you study?" menu.
  // Put the logo files in img/schools/ and list them here, e.g.  'ust': 'img/schools/ust.png'
  // Square PNG, SVG or WebP works best (shown at 40×40). Schools without a logo show a color dot.
  logos: {
    'up-diliman': 'img/schools/up-diliman.webp',
    'up-manila': 'img/schools/up-manila.webp',
    'ateneo': 'img/schools/ateneo.webp',
    'dlsu': 'img/schools/dlsu.webp',
    'ust': 'img/schools/ust.webp',
    'feu': 'img/schools/feu.webp',
    'pup': 'img/schools/pup.webp',
    'mapua': 'img/schools/mapua.webp',
    'adamson': 'img/schools/adamson.webp',
    'ue': 'img/schools/ue.webp',
    'sanbeda': 'img/schools/sanbeda.webp',
    'plm': 'img/schools/plm.webp',
    'lpu': 'img/schools/lpu.webp',
  },

  // Logo if there is one, otherwise the color dot
  badge(id) {
    const src = this.logos[id];
    if (!src) return this.swatch(id);
    return `<span class="school-logo" aria-hidden="true"><img src="${src}" alt="" loading="lazy" decoding="async"
      onerror="this.parentNode.outerHTML = SchoolTheme.swatch('${id}')" /></span>`;
  },

  // Two-color dot for menus
  swatch(id) {
    const c = this.get(id) || this.ROOMME;
    const second = c.band && c.band !== c.main ? c.band : (c.accent !== c.main ? c.accent : c.pop);
    return `<span class="school-swatch" aria-hidden="true" style="--sw-a:${c.main};--sw-b:${second}"></span>`;
  },
};

// Paint the saved school's colors right away, before anything else loads, so there's no flash
try { SchoolTheme.apply(localStorage.getItem('roomme_school') || ''); } catch (e) {}
