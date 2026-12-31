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
    const bevel = Math.min(r, h * (tab ? 0.47 : 0.38));
    const reach = bevel * (tab ? 1.24 : 1.52);
    const norm = new Float32Array(Math.ceil(bevel * 10) + 1);
    for (let i = 0; i < norm.length; i++) {
      const t = Math.min(1, i / (bevel * 10));
      const a = Math.asin(0.99 * (1 - t));
      const b = Math.asin(Math.sin(a) / 1.48);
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
    filter.querySelector('feDisplacementMap').setAttribute('scale', map.scale);
    const glass = tab ? 'saturate(156%) brightness(1.035) blur(0.7px)' : 'saturate(138%) blur(2.6px)';
    el.style.backdropFilter = `${glass} url(#${id})`;
  }

  let current = -1,
    cover = 0,
    queued = false,
    flight = null,
    destination = null;
  let releaseTimer;
  function placeSlider(animate) {
    const bounds = mast.getBoundingClientRect();
    const link = links[current].getBoundingClientRect();
    const css = getComputedStyle(mast);
    const gap = parseFloat(css.getPropertyValue('--slide-inset'));
    const measurement = document.createRange();
    measurement.selectNodeContents(links[current]);
    const text = measurement.getBoundingClientRect();
    const w = Math.min(link.width - 2 * gap, text.width + Math.min(42, link.height * 0.96));
    const h = link.height - (link.height > 40 ? 4 : 3);
    const x = link.left - bounds.left + (link.width - w) / 2;
    const y = link.top - bounds.top + (link.height - h) / 2;
    const start = slider.getBoundingClientRect();
    const dx = start.x + start.width / 2 - (link.x + link.width / 2);
    const dy = start.y + start.height / 2 - (link.y + link.height / 2);
    const distance = Math.hypot(dx, dy);
    flight?.cancel();
    flight = null;
    slider.classList.remove('is-moving');
    Object.assign(slider.style, {
      width: `${w}px`,
      height: `${h}px`,
      transform: `translate3d(${x}px,${y}px,0)`,
      visibility: 'visible',
    });
    refract(slider, 'tab-lens', w, h, h / 2, true);
    if (!animate || reduced.matches || !slider.animate || distance < 0.75 || !start.width) return;
    // Capture the in-flight position on a second click. Stretch in the direction of travel,
    // then round out again as the lens settles on the new label.
    const stretch = Math.min(0.27, distance / 700 + 0.1);
    const sx = (stretch * Math.abs(dx)) / distance,
      sy = (stretch * Math.abs(dy)) / distance;
    const frames = [];
    for (let n = 0; n <= 36; n++) {
      const t = n / 36;
      const remain = (1 - t) ** 4 * (1 + 4 * t);
      const pull = Math.sin(Math.PI * Math.min(1, t / 0.67)) ** 2;
      const recoil = t < 0.56 ? 0 : Math.sin((Math.PI * (t - 0.56)) / 0.44) ** 2;
      const scaleX = 1 + (start.width / w - 1) * remain + (sx - 0.3 * sy) * pull - 0.047 * recoil;
      const scaleY = 1 + (start.height / h - 1) * remain + (sy - 0.38 * sx) * pull + 0.045 * recoil;
      frames.push({
        transform: `translate3d(${x + dx * remain}px,${y + dy * remain}px,0) scale(${scaleX},${scaleY})`,
      });
    }
    slider.classList.add('is-moving');
    flight = slider.animate(frames, {
      duration: Math.min(565, 360 + distance * 0.34),
      easing: 'linear',
    });
    flight.onfinish = () => {
      slider.classList.remove('is-moving');
      flight = null;
    };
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
  function refresh() {
    queued = false;
    const line = Math.max(mast.getBoundingClientRect().bottom + 8, innerHeight * 0.32);
    let c = 0;
    sections.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= line) c = i;
    });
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
  if (location.hash) followChapter(location.hash);
  refresh();
  layoutGlass();
  function setCover(n) {
    cover = (n + slides.length) % slides.length;
    hero.dataset.slide = cover;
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

  if (!reduced.matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          if (item.isIntersecting) {
            item.target.classList.add('unfolded');
            observer.unobserve(item.target);
          }
        }
      },
      { threshold: 0.08 },
    );
    all('.lettering,.banner,.frames,.sheet-line,.costume,.moods,.objects .art').forEach((el) =>
      observer.observe(el),
    );
  }
})();
