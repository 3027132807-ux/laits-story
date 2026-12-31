(() => {
  'use strict';
  const find = (s) => document.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const mast = find('.mast');
  const links = all('.index-links a'),
    sections = links.map((a) => find(a.hash));
  const hero = find('.hero'),
    slides = all('.slide'),
    dots = all('[data-art]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bar = find('.glass-bar');
  const slider = find('.glass-slider');
  const skin = find('.drop-skin');
  const outline = find('.drop-outline');
  const flare = find('.drop-flare');
  const canShape = window.CSS?.supports('clip-path', 'path("M0 0 L1 1 Z")');
  slider.classList.toggle('shaped', !!canShape);
  const rail = find('.index-links');

  // Encode the x and y offsets of rays crossing a rounded glass edge in R and G.
  // The map only depends on the lens size. The browser samples the live page beneath it.
  const lensCache = new Map();
  function lensMap(w, h, radius, tab) {
    const key = [w, h, radius, tab].join(':');
    if (lensCache.has(key)) return lensCache.get(key);
    const field = document.createElement('canvas');
    field.width = w;
    field.height = h;
    const ctx = field.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(w, h);
    const r = Math.min(radius, h / 2, w / 2);
    // A steeper rolled rim focuses the distortion along the lip, leaving the center clear.
    const bevel = Math.min(r, h * (tab ? 0.42 : 0.32));
    const reach = Math.min(h * 0.95, bevel * (tab ? 2.18 : 2.82));
    const norm = new Float32Array(Math.ceil(bevel * 10) + 1);
    for (let i = 0; i < norm.length; i++) {
      const t = Math.min(1, i / (bevel * 10));
      const a = Math.asin(0.995 * (1 - t ** 1.32));
      const b = Math.asin(Math.sin(a) / 1.52);
      norm[i] = Math.tan(a - b) * (1 - t * t);
    }
    for (let y = 0; y < h; y++) {
      const py = y + 0.5 - h / 2;
      const dy = Math.abs(py) - (h / 2 - r);
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - w / 2;
        const dx = Math.abs(px) - (w / 2 - r);
        const u = Math.max(dx, 0),
          v = Math.max(dy, 0);
        const length = Math.sqrt(u * u + v * v);
        const depth = r - length - Math.min(0, Math.max(dx, dy));
        let nx = 0,
          ny = 0;
        if (depth >= 0 && depth < bevel) {
          const strength = norm[Math.round(10 * depth)];
          nx = Math.sign(px) * strength * (length ? u / length : +(dx > dy));
          ny = Math.sign(py) * strength * (length ? v / length : +(dy >= dx));
        }
        const k = (y * w + x) * 4;
        pixels.data[k] = 127.5 - 127 * nx;
        pixels.data[k + 1] = 127.5 - 127 * ny;
        pixels.data[k + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const map = { url: field.toDataURL(), scale: reach * 2 };
    if (lensCache.size >= 12) lensCache.delete(lensCache.keys().next().value);
    lensCache.set(key, map);
    return map;
  }
  const optics = new WeakMap();
  function refract(el, id, width, height, radius, tab) {
    if (!window.CSS?.supports('backdrop-filter', 'url(#' + id + ')')) return;
    const w = Math.round(width),
      h = Math.round(height);
    if (w < 1 || h < 1) return;
    const signature = `${w}:${h}:${radius}`;
    if (optics.get(el) === signature) return;
    const map = lensMap(w, h, radius, tab);
    if (!map) return;
    optics.set(el, signature);
    const filter = document.getElementById(id);
    const image = filter.querySelector('feImage');
    // Percent sizes may resolve against the document rather than the backdrop box.
    image.setAttribute('width', w);
    image.setAttribute('height', h);
    image.setAttribute('href', map.url);
    // A small difference between the three ray lengths gives the curved rim a fine spectral edge.
    for (const band of filter.querySelectorAll('feDisplacementMap')) {
      band.setAttribute('scale', map.scale * Number(band.dataset.band));
    }
    const glass = tab ? 'saturate(142%) brightness(1.055) blur(0.48px)' : 'saturate(126%) blur(1.35px)';
    el.style.backdropFilter = `${glass} url(#${id})`;
  }

  let current = -1,
    cover = 0,
    queued = false,
    flight = null,
    destination = null;
  let releaseTimer;
  // The front and rear of the drop follow separate trajectories. Store the shape as
  // well as the position, so another click can pick it up at any point in flight.
  let drop = null;
  const mix = (a, b, t) => a + (b - a) * t;
  function ease(t) {
    const u = Math.max(0, Math.min(1, t));
    return u * u * u * (10 + u * (-15 + 6 * u));
  }
  const pulse = (t, start, peak, end) =>
    t < peak ? ease((t - start) / (peak - start)) : 1 - ease((t - peak) / (end - peak));

  function paintDrop(frame, width, height) {
    drop = frame;
    const { cx, cy, w, h, pull, tilt, lift } = frame;
    const sx = w / width,
      sy = h / height;
    const pose = `translate3d(${cx - w / 2}px,${cy - h / 2}px,0) scale(${sx},${sy})`;
    slider.style.transform = pose;
    skin.style.transform = pose;
    // Use local coordinates for both the refracting silhouette and its specular outline.
    // The radii at the two ends stay rounded while the neck stretches and thins.
    const xy = (x, y) => `${(x / sx).toFixed(2)} ${(y / sy).toFixed(2)}`;
    const cyL = (h - tilt) / 2,
      cyR = (h + tilt) / 2,
      half = (h - Math.abs(tilt)) / 2;
    const l = half * (1 - 0.24 * Math.max(0, pull));
    const r = half * (1 - 0.24 * Math.max(0, -pull));
    const lx = Math.min(w * 0.485, l),
      rx = Math.min(w * 0.485, r);
    const x1 = lx,
      x2 = w - rx,
      gap = x2 - x1,
      mid = mix(x1, x2, 0.5 - 0.1 * pull);
    const neck = half * (1 - 0.48 * Math.abs(pull));
    const top = h * 0.5 - neck,
      bottom = h * 0.5 + neck;
    const leftTop = cyL - l,
      rightTop = cyR - r,
      leftBottom = cyL + l,
      rightBottom = cyR + r;
    const bend = lift * Math.min(w * 0.08, gap * 0.18);
    const k = 0.552285;
    const d = [
      `M${xy(0, cyL)}`,
      `C${xy(0, cyL - k * l)} ${xy(x1 * (1 - k) + bend, leftTop)} ${xy(x1 + bend, leftTop)}`,
      `C${xy(x1 + gap * 0.21 + bend, leftTop)} ${xy(mid - gap * 0.19, top)} ${xy(mid, top)}`,
      `C${xy(mid + gap * 0.19, top)} ${xy(x2 - gap * 0.21 - bend, rightTop)} ${xy(x2 - bend, rightTop)}`,
      `C${xy(w - rx * (1 - k) - bend, rightTop)} ${xy(w, cyR - k * r)} ${xy(w, cyR)}`,
      `C${xy(w, cyR + k * r)} ${xy(w - rx * (1 - k) + bend, rightBottom)} ${xy(x2 + bend, rightBottom)}`,
      `C${xy(x2 - gap * 0.21 + bend, rightBottom)} ${xy(mid + gap * 0.19, bottom)} ${xy(mid, bottom)}`,
      `C${xy(mid - gap * 0.19, bottom)} ${xy(x1 + gap * 0.21 - bend, leftBottom)} ${xy(x1 - bend, leftBottom)}`,
      `C${xy(x1 * (1 - k) - bend, leftBottom)} ${xy(0, cyL + k * l)} ${xy(0, cyL)}Z`,
    ].join(' ');
    if (canShape) slider.style.clipPath = `path("${d}")`;
    outline.setAttribute('d', d);
    // Two little arcs track opposite edges of the changing surface.
    flare.setAttribute(
      'd',
      `M${xy(lx * 0.18, cyL - l * 0.32)} Q${xy(lx * 0.41, leftTop + 1.6)} ${xy(lx + bend + gap * 0.065, leftTop + 2.4)} M${xy(w - rx * 0.13, cyR + r * 0.22)} Q${xy(w - rx * 0.35, rightBottom - 2)} ${xy(x2 + bend, rightBottom - 2.5)}`,
    );
    slider.style.setProperty('--glint', frame.glint + '%');
  }

  function placeSlider(animate) {
    const bounds = mast.getBoundingClientRect();
    const link = links[current].getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(mast).getPropertyValue('--slide-inset'));
    const range = document.createRange();
    range.selectNodeContents(links[current]);
    const w = Math.min(
      link.width - 2 * gap,
      range.getBoundingClientRect().width + Math.min(42, link.height * 0.96),
    );
    const h = link.height - (link.height > 40 ? 4 : 3);
    const target = {
      cx: link.x + link.width / 2 - bounds.x,
      cy: link.y + link.height / 2 - bounds.y,
      w,
      h,
      pull: 0,
      tilt: 0,
      lift: 0,
      glint: 120,
    };
    const start = drop || target;
    const dx = target.cx - start.cx,
      dy = target.cy - start.cy;
    const distance = Math.hypot(dx, dy);
    cancelAnimationFrame(flight);
    for (const layer of [slider, skin])
      Object.assign(layer.style, { width: `${w}px`, height: `${h}px`, visibility: 'visible' });
    refract(slider, 'tab-lens', w, h, h / 2, true);
    if (!animate || reduced.matches || distance < 0.8) {
      paintDrop(target, w, h);
      return;
    }
    const ux = dx / distance,
      uy = dy / distance;
    const horizontal = Math.abs(ux),
      vertical = Math.abs(uy);
    const scale = horizontal * w + vertical * h;
    const duration = Math.min(880, 670 + Math.sqrt(distance) * 7.2);
    const delay = Math.min(0.205, (0.47 * scale) / (distance + scale * 0.46));
    const travel = 0.585 - 0.78 * delay;
    const startTime = performance.now();
    const cap = Math.min(distance * 0.16, scale * 0.135);
    function advance(now) {
      const t = Math.max(0, (now - startTime) / duration);
      if (t >= 1 || reduced.matches) {
        paintDrop(target, w, h);
        flight = null;
        return;
      }
      const nose = ease(t / travel),
        tail = ease((t - delay) / travel),
        progress = (nose + tail) / 2;
      const stretch = nose - tail;
      const tension = Math.min(1, (stretch * distance) / (0.75 * scale));
      const settle = ease(t / 0.53);
      // Impact compresses the leading edge, followed by two diminishing rebounds.
      const recoil =
        pulse(t, 0.405, 0.595, 0.725) -
        0.44 * pulse(t, 0.61, 0.74, 0.845) +
        0.15 * pulse(t, 0.765, 0.86, 0.985);
      const squash =
        0.215 * pulse(t, 0.45, 0.607, 0.714) -
        0.118 * pulse(t, 0.625, 0.733, 0.84) +
        0.048 * pulse(t, 0.761, 0.851, 0.955) -
        0.013 * pulse(t, 0.875, 0.94, 1);
      const extension = Math.min(stretch * distance, 1.55 * scale);
      const width =
        mix(start.w, w, settle) *
          (1 - 0.16 * tension * vertical ** 2 - squash * (horizontal - 0.45 * vertical)) +
        extension * horizontal;
      const height =
        mix(start.h, h, settle) *
          (1 - 0.12 * tension * horizontal ** 2 - squash * (vertical - 0.56 * horizontal)) +
        extension * vertical * (1 - 0.62 * horizontal);
      const tilt = start.tilt * (1 - settle) + Math.sign(ux) * uy * extension * horizontal * 0.7;
      const cy = mix(start.cy, target.cy, progress) + uy * recoil * cap;
      const cx = mix(start.cx, target.cx, progress) + ux * recoil * cap;
      const maxH = 2 * Math.min(cy - 1.5, bounds.height - cy - 1.5);
      paintDrop(
        {
          cx,
          cy,
          w: width,
          h: Math.min(height, maxH),
          pull: Math.max(-1, Math.min(1, start.pull * (1 - settle) + ux * tension)),
          tilt: Math.max(-height * 0.48, Math.min(height * 0.48, tilt)),
          lift: start.lift * (1 - settle) + tension * uy,
          glint: ux >= 0 ? 125 - 148 * ease(t / 0.79) : -23 + 148 * ease(t / 0.79),
        },
        w,
        h,
      );
      flight = requestAnimationFrame(advance);
    }
    advance(startTime);
  }
  function layoutGlass() {
    const b = bar.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(mast).borderRadius);
    refract(bar, 'bar-lens', b.width, b.height, radius, false);
    if (current !== -1) placeSlider(false);
  }
  function selectChapter(i) {
    if (i === current) return;
    const moving = current !== -1;
    current = i;
    links.forEach((a, k) =>
      k === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'),
    );
    placeSlider(moving);
  }
  function release() {
    if (destination === null) return;
    destination = null;
    clearTimeout(releaseTimer);
    queue();
  }
  function setupCoverCamera() {
    const portrait = matchMedia('(max-aspect-ratio: 19/25)');
    const requests = new WeakMap();
    const art = ['distance', 'ground', 'laits', 'near'];
    const clouds = ['distance', 'laits', 'near', 'title'];
    let previous = -1;

    // Load a scene only when selected. Swap all four planes together so a
    // slow request can never reveal an empty backdrop or a second mascot.
    function prepare() {
      if (reduced.matches || !HTMLImageElement.prototype.decode) return;
      const slide = slides[cover];
      const sky = slide.dataset.scene === 'sky';
      const key = sky && portrait.matches ? 'sky-tall' : slide.dataset.scene;
      if (requests.get(slide)?.key === key) return;
      // Distinguish two requests for the same crop after a rapid rotation.
      const request = { key };
      requests.set(slide, request);
      const frame = slide.querySelector('.cover-frame');
      frame.querySelector('.cover-depth')?.remove();
      const stack = document.createElement('div');
      stack.className = 'cover-depth';
      const ready = (sky ? clouds : art).map((layer) => {
        const img = new Image();
        img.className = `plane-${layer}`;
        img.alt = '';
        img.decoding = 'async';
        img.src = `assets/depth/${key}-${layer}.webp`;
        stack.append(img);
        return img.decode();
      });
      Promise.all(ready).then(() => {
        if (requests.get(slide) !== request) return;
        frame.append(stack);
        if (slide === slides[cover] && hero.classList.contains('in-motion') && !reduced.matches)
          stack.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      }).catch(() => {
        if (requests.get(slide) === request) requests.delete(slide);
      });
    }

    function update({ top, height }) {
      const offset = reduced.matches ? 0 : Math.max(0, Math.min(-top, height));
      // Ease off as the cover leaves the screen. Every pose is a function
      // of scroll position, including on reverse scroll and deep links.
      const progress = offset / height;
      const push = progress * (1 - 0.42 * progress);
      const travel = height * push;
      if (travel === previous) return;
      previous = travel;
      hero.style.setProperty('--travel', `${travel}px`);
      hero.style.setProperty('--push', push);
      hero.classList.toggle('in-motion', offset > 0);
    }
    portrait.addEventListener?.('change', prepare);
    reduced.addEventListener?.('change', () => {
      prepare();
      queue();
    });
    prepare();
    return { prepare, update };
  }
  function refresh() {
    queued = false;
    const barBottom = mast.getBoundingClientRect().bottom;
    const line = Math.max(barBottom + 8, innerHeight * 0.32);
    let c = 0;
    const coverBounds = hero.getBoundingClientRect();
    for (let i = 1; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top <= line) c = i;
    }
    entrances?.(barBottom, sections[destination]);
    camera.update(coverBounds);
    if (c === destination) {
      destination = null;
      clearTimeout(releaseTimer);
    }
    selectChapter(destination ?? c);
    mast.classList.toggle('pinned', scrollY > 80);
    mast.style.setProperty(
      '--progress',
      Math.min(
        1,
        Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)),
      ),
    );
  }
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(refresh);
  }
  // Keep long jumps locked to one label even while the page passes other sections.
  function followChapter(hash) {
    const i = links.findIndex((link) => link.hash === hash);
    if (i === -1) return;
    destination = i;
    selectChapter(i);
    clearTimeout(releaseTimer);
    // A canceled fragment navigation must never leave scroll tracking locked.
    releaseTimer = setTimeout(release, 3500);
    queue();
  }
  document.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    const a = event.target.closest('a[href^="#"]');
    if (a) followChapter(a.hash);
  });
  window.addEventListener('wheel', release, { passive: true });
  for (const type of ['touchstart', 'pointerdown'])
    window.addEventListener(
      type,
      (event) => {
        if (!event.target.closest?.('a[href^="#"]')) release();
      },
      { passive: true },
    );
  // Fragment navigation itself emits popstate. Only unlock for a different history target.
  window.addEventListener('popstate', () => {
    if (destination !== null && links[destination].hash !== location.hash) release();
  });
  window.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp', ' '].includes(event.key))
      release();
  });
  window.addEventListener('scroll', queue, { passive: true });
  let reflow = 0;
  function resizeGlass() {
    if (reflow) return;
    reflow = requestAnimationFrame(() => {
      reflow = 0;
      layoutGlass();
      queue();
    });
  }
  window.addEventListener('resize', resizeGlass);
  window.addEventListener('pageshow', resizeGlass);
  if ('ResizeObserver' in window) {
    const sizes = new ResizeObserver(resizeGlass);
    sizes.observe(mast);
    sizes.observe(rail);
    new ResizeObserver(queue).observe(document.body);
  }
  document.fonts?.ready.then(resizeGlass);
  const camera = setupCoverCamera();
  const entrances = setupEntrances();
  if (location.hash) followChapter(location.hash);
  refresh();
  layoutGlass();
  function setCover(n) {
    cover = (n + slides.length) % slides.length;
    hero.dataset.slide = cover;
    camera.prepare();
    slides.forEach((el, i) => el.classList.toggle('here', i === cover));
    dots.forEach((el, i) => el.setAttribute('aria-pressed', String(i === cover)));
    find('.cover-caption').setAttribute('data-cover', dots[cover].getAttribute('aria-label'));
  }
  dots.forEach((el, i) => el.addEventListener('click', () => setCover(i)));
  all('[data-step]').forEach((el) =>
    el.addEventListener('click', () => setCover(cover + Number(el.dataset.step))),
  );
  document.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      current !== 0 ||
      find('dialog[open]') ||
      !(e.target === document.body || hero.contains(e.target))
    )
      return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setCover(cover + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  let start = null;
  hero.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 && !e.target.closest('button,a') ? e.touches[0] : null;
    },
    { passive: true },
  );
  hero.addEventListener(
    'touchend',
    (e) => {
      if (!start) return;
      let dx = e.changedTouches[0].clientX - start.clientX,
        dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) setCover(cover + (dx < 0 ? 1 : -1));
      start = null;
    },
    { passive: true },
  );

  function setupEntrances() {
    if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

    // Re-arm beyond the viewport, leaving enough room for the entire entry
    // movement. Small scroll reversals at the edge won't replay an animation.
    const cues = new WeakMap();
    const waiting = new Set();
    const playing = new Map();
    const proximity = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) waiting.add(target);
          else {
            waiting.delete(target);
            playing.get(target)?.cancel();
            if (!target.isConnected) proximity.unobserve(target);
          }
        }
        if (waiting.size) queue();
      },
      { rootMargin: '80px 0px' },
    );

    function watch(selector, kind, stagger = 0, columns = 1) {
      for (const el of all(selector)) {
        const index = [...el.parentElement.children].indexOf(el);
        const delay = (index % columns) * stagger;
        cues.set(el, { kind, delay, side: index % 2 ? 1 : -1, page: el.closest('section,footer') });
        proximity.observe(el);
      }
    }

    watch('.slides, .end-face, .end-field, .end-print', 'panorama');
    watch('.cover-caption, .cover-foot, .end-credits, .interlude, .quote, .sheet-en', 'rise');
    watch('.bio > *', 'rise', 35, 7);
    watch('.banner, .lettering, .cast-word, .model-sheets h3, .end-logo', 'title');
    watch('#turntable, .anatomy, .identity, .ensemble, .plush, .fabric-details, .apex-art, .legend-stage', 'art');
    watch('.view-shot', 'pop', 55, 4);
    watch('#gallery .art', 'art', 80, 2);
    watch('.motion-frame', 'pop', 65, 5);
    watch('.moods .art, .objects .art', 'pop', 65, 3);
    watch('.legends button', 'rise', 48, 5);
    watch('.costume', 'strip', 35, 3);
    watch('.knit', 'pop');
    watch('.fabric-copy p, .cross-lockup, .legend-copy, .roster-heading, .concept-note', 'rise');

    // The gallery mounts a new set of pictures each time it is expanded.
    find('#other-scenes').addEventListener('click', () => watch('#extra-scenes .art', 'art', 80, 2));

    const glide = 'cubic-bezier(.18,.72,.22,1)';
    const lift = 'cubic-bezier(.22,.54,.3,1)';
    const settle = 'cubic-bezier(.38,0,.28,1)';
    function play(el, { kind, side, delay }, direction) {
      const unit = Math.min(1, 0.45 + 0.55 * (innerWidth / 650));
      const y = direction * unit;
      const position = (x, h) => `${x * unit}px ${h * y}px`;
      let frames, duration;
      if (kind === 'panorama') {
        duration = 1120;
        frames = [
          { scale: 1.055, opacity: 0.76, easing: glide },
          { scale: 1, opacity: 1 },
        ];
      } else if (kind === 'title' || kind === 'pop') {
        const pop = kind === 'pop';
        duration = pop ? 710 : 840;
        frames = [
          {
            translate: position(0, pop ? 34 : 40),
            scale: pop ? 0.84 : 0.925,
            rotate: `${pop ? side * 2.8 : 0}deg`,
            opacity: 0.16,
            easing: lift,
          },
          {
            offset: 0.64,
            translate: position(0, pop ? -4 : -2),
            scale: pop ? 1.035 : 1.012,
            rotate: '0deg',
            opacity: 1,
            easing: settle,
          },
          { translate: '0 0', scale: 1, rotate: '0deg', opacity: 1 },
        ];
      } else {
        const strip = kind === 'strip',
          art = kind === 'art';
        duration = art ? 830 : strip ? 730 : 620;
        frames = [
          {
            translate: position(strip ? side * 44 : 0, strip ? 12 : art ? 36 : 22),
            scale: art ? 0.953 : 1,
            opacity: 0.18,
            easing: glide,
          },
          { translate: '0 0', scale: 1, opacity: 1 },
        ];
      }
      // Individual transform properties compose with the artwork's permanent
      // rotations and hover styles. Nothing stays hidden after playback.
      const animation = el.animate(frames, {
        id: 'chapter-entrance', duration, delay, fill: 'backwards',
      });
      playing.set(el, animation);
      animation.onfinish = animation.oncancel = () => {
        if (playing.get(el) === animation) playing.delete(el);
      };
    }

    reduced.addEventListener?.('change', () => {
      if (reduced.matches) for (const animation of playing.values()) animation.cancel();
    });
    let lastY = scrollY,
      direction = 1;
    return (top, target) => {
      // Observer and resize updates can arrive one frame after the scroll.
      if (scrollY !== lastY) direction = Math.sign(scrollY - lastY);
      lastY = scrollY;
      const batch = [];
      for (const el of waiting) {
        const rect = el.getBoundingClientRect();
        // Ignore thin slivers behind the glass or at the bottom of the screen.
        const inset = Math.min(28, rect.height * 0.22);
        if (!rect.height || rect.top >= innerHeight - inset || rect.bottom <= top + inset) continue;
        // Mark passing artwork as seen during an anchor jump so it won't
        // suddenly animate when the navigation lock releases.
        waiting.delete(el);
        if (target && cues.get(el).page !== target) continue;
        if (!reduced.matches && !el.closest('dialog')) batch.push(el);
      }
      for (const el of batch) play(el, cues.get(el), direction);
    };
  }
})();
