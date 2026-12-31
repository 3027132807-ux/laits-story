(() => {
  'use strict';
  const dialog = document.querySelector('#viewer');
  if (!dialog) return;
  const get = (selector) => dialog.querySelector(selector);
  const viewport = get('#viewport');
  const title = get('#viewer-title');
  const tag = get('#viewer-tag');
  const count = get('#count');
  const foot = get('.viewer-foot');
  const close = get('.close');
  const plus = get('.zoom');
  const pad = (n) => String(n).padStart(2, '0');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const films = {
    journey: { name: '莱茨狗奇幻之旅', duration: '00:44', cover: 'film' },
    cloud: { name: '云端漫游', duration: '00:15', cover: 'cloud' },
  };
  // Chapter positions in the original 2160 × 40585 artwork, before slicing and scaling.
  const posterHeight = 40585;
  const chapters = [
    ['home', '封面', 0],
    ['profile', '角色故事', 2280],
    ['details', '身份与细节', 3420],
    ['views', '四视图', 6220],
    ['scenes', '场景延展', 7930],
    ['action', '动作延展', 10530],
    ['moods', '表情延展', 12360],
    ['series', '云阶群像', 15070],
    ['looks', '形象延展', 18070],
    ['materials', '材质延展', 21920],
    ['goods', '衍生周边', 26530],
    ['cross', '跨界企划', 31080],
    ['legends', '手办图鉴', 34680],
    ['finale', '尾页', 37290],
  ];
  const menu = document.createElement('div');
  menu.className = 'poster-menu';
  const chapter = document.createElement('select');
  chapter.setAttribute('aria-label', '跳转到长图章节');
  chapter.setAttribute('aria-controls', viewport.id);
  chapters.forEach(([slug, name], i) => chapter.add(new Option(`${pad(i + 1)} ${name}`, slug)));
  menu.append(chapter);
  title.parentElement.after(menu);
  const zoomSteps = [1, 1.5, 2, 3, 4];
  const makeButton = (label, cls) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = cls;
    el.setAttribute('aria-label', label);
    el.title = label;
    return el;
  };
  const minus = makeButton('缩小作品', 'circle zoom-out');
  minus.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7.2"/><path d="m16 16 5 5M7 10h6"/></svg>';
  const reset = makeButton('恢复初始大小', 'zoom-reset');
  plus.before(minus, reset);
  plus.title = '放大作品';
  close.title = '关闭';
  title.setAttribute('aria-live', 'polite');
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-labelledby', 'viewer-title');

  let session,
    gesture,
    suppressClick = 0;

  function unload() {
    const video = viewport.querySelector('video');
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    gesture = null;
    suppressClick = 0;
    viewport.replaceChildren();
    viewport.classList.remove('pending', 'dragging', 'enlarged');
    viewport.scrollLeft = viewport.scrollTop = 0;
  }

  function begin(mode, origin, extra = {}) {
    if (session) dismiss();
    const root = document.documentElement;
    const saved = {
      origin: origin || document.activeElement,
      x: scrollX,
      y: scrollY,
      overflow: root.style.overflow,
      gutter: root.style.scrollbarGutter,
    };
    session = { mode, saved, level: 0, ...extra };
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    dialog.dataset.mode = mode;
    dialog.dataset.film = mode === 'film' ? extra.key : '';
    [minus, reset, plus].forEach((el) => {
      el.hidden = mode === 'film';
    });
    foot.hidden = mode !== 'gallery' || extra.items.length < 2;
    viewport.tabIndex = mode === 'film' ? -1 : 0;
    count.textContent = '';
    title.textContent = extra.name || '';
    tag.textContent = extra.tag || '';
    dialog.showModal();
    close.focus({ preventScroll: true });
  }

  function dismiss() {
    if (!session) return;
    const { saved } = session;
    session = null;
    unload();
    if (dialog.open) dialog.close();
    const root = document.documentElement;
    root.style.overflow = saved.overflow;
    root.style.scrollbarGutter = saved.gutter;
    if (saved.origin?.isConnected) saved.origin.focus({ preventScroll: true });
    if (scrollX !== saved.x || scrollY !== saved.y) {
      window.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
    }
    delete dialog.dataset.mode;
    delete dialog.dataset.film;
  }

  function updateTools() {
    const level = session.level;
    minus.disabled = reset.disabled = level === 0;
    plus.disabled = level === zoomSteps.length - 1;
    reset.textContent = `${Math.round(zoomSteps[level] * 100)}%`;
    viewport.classList.toggle('enlarged', level > 0);
  }

  // In the long poster, keep the current reading line steady when changing magnification.
  function readingLine() {
    if (viewport.scrollTop <= 0) return 0;
    if (viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1)
      return viewport.clientHeight;
    return Math.min(48, viewport.clientHeight * 0.1);
  }

  function measure(x, y) {
    const box = session.art.getBoundingClientRect();
    const area = viewport.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const cx = x ?? area.left + viewport.clientWidth / 2;
    const cy = y ?? area.top + (session.mode === 'poster' ? readingLine() : viewport.clientHeight / 2);
    return {
      cx,
      cy,
      u: clamp((cx - box.left) / box.width, 0, 1),
      v: clamp((cy - box.top) / box.height, 0, 1),
    };
  }

  function sizeArt(anchor) {
    if (!session?.art) return;
    const { art, mode, level } = session;
    const w = viewport.clientWidth,
      h = viewport.clientHeight;
    if (!w || !h || (mode === 'gallery' && !art.naturalWidth)) return;
    const fit =
      mode === 'poster' ? Math.min(w, 850) : Math.min(w, (h * art.naturalWidth) / art.naturalHeight);
    art.style.width = `${Math.max(1, Math.floor(fit * zoomSteps[level]))}px`;
    if (!anchor) {
      viewport.scrollLeft = viewport.scrollTop = 0;
      return;
    }
    const box = art.getBoundingClientRect();
    viewport.scrollLeft += box.left + anchor.u * box.width - anchor.cx;
    viewport.scrollTop += box.top + anchor.v * box.height - anchor.cy;
    if (mode === 'poster') syncChapter();
  }

  function zoom(level, x, y) {
    if (!session?.art || session.level === level) return;
    const anchor = measure(x, y);
    session.level = clamp(level, 0, zoomSteps.length - 1);
    updateTools();
    sizeArt(anchor);
  }

  function mountArt(art) {
    const canvas = document.createElement('div');
    canvas.className = 'viewer-canvas';
    canvas.append(art);
    viewport.replaceChildren(canvas);
    session.art = art;
    session.level = 0;
    updateTools();
  }

  function display(index) {
    const { items } = session;
    unload();
    session.index = ((index % items.length) + items.length) % items.length;
    const item = items[session.index];
    title.textContent = item.title;
    count.textContent = `${pad(session.index + 1)}  /  ${pad(items.length)}`;
    const img = new Image();
    img.alt = item.title;
    img.draggable = false;
    img.className = 'viewer-art';
    viewport.classList.add('pending');
    mountArt(img);
    img.onload = () => {
      if (session?.art !== img) return;
      sizeArt();
      viewport.classList.remove('pending');
    };
    img.onerror = () => {
      if (session?.art !== img) return;
      viewport.classList.remove('pending');
      viewport.textContent = '图片暂时无法显示';
    };
    img.src = `assets/${item.file}.webp`;
  }

  function openGallery(key, index = 0, origin) {
    const group = window.collections?.[key];
    if (!group?.items?.length) return;
    begin('gallery', origin, { tag: group.title, items: group.items });
    display(Number.parseInt(index, 10) || 0);
  }
  window.openGallery = openGallery;

  function syncChapter() {
    if (session?.mode !== 'poster' || !session.art) return;
    const height = session.art.getBoundingClientRect().height;
    if (!height) return;
    const y = ((viewport.scrollTop + readingLine()) / height) * posterHeight;
    let index = 0;
    while (index + 1 < chapters.length && y >= chapters[index + 1][2]) index++;
    if (chapter.selectedIndex !== index) chapter.selectedIndex = index;
    const range = viewport.scrollHeight - viewport.clientHeight;
    menu.style.setProperty('--progress', range > 0 ? clamp(viewport.scrollTop / range, 0, 1) : 1);
  }

  function goToChapter(slug) {
    if (session?.mode !== 'poster') return;
    const [, , y] = chapters.find(([id]) => id === slug) || chapters[0];
    const height = session.art.getBoundingClientRect().height;
    viewport.scrollTop = (y / posterHeight) * height;
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
    syncChapter();
  }

  chapter.addEventListener('change', () => goToChapter(chapter.value));
  viewport.addEventListener('scroll', syncChapter, { passive: true });

  function openPoster(origin) {
    begin('poster', origin, { name: '作品总览', tag: 'LAITS DOG' });
    const strip = document.createElement('div');
    strip.className = 'poster-strip';
    strip.setAttribute('role', 'img');
    strip.setAttribute(
      'aria-label',
      '莱茨狗完整设计长图，含角色设定、场景、动作、表情、形象、周边及跨界企划',
    );
    for (let i = 0; i < 16; i++) {
      const tile = new Image(1620, i === 15 ? 1279 : 1944);
      tile.alt = '';
      tile.draggable = false;
      tile.loading = i < 2 || i === 15 ? 'eager' : 'lazy';
      tile.decoding = 'async';
      tile.src = `assets/poster/${i}.webp`;
      strip.append(tile);
    }
    mountArt(strip);
    sizeArt();
    goToChapter(origin?.dataset.poster);
    viewport.focus({ preventScroll: true });
  }

  function playFilm(key, origin) {
    const film = films[key];
    if (!film) return;
    begin('film', origin, { key, name: film.name, tag: `动画短片  ·  ${film.duration}` });
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.poster = `assets/${film.cover}.webp`;
    video.setAttribute('aria-label', film.name);
    video.src = `assets/${key}.mp4`;
    viewport.append(video);
    video.play().catch(() => {
      /* Native controls remain available if autoplay is blocked. */
    });
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-poster],[data-film],[data-gallery]');
    if (!trigger || dialog.contains(trigger) || trigger === dialog || event.defaultPrevented) return;
    if (trigger.hasAttribute('data-poster')) openPoster(trigger);
    else if (trigger.dataset.film) playFilm(trigger.dataset.film, trigger);
    else openGallery(trigger.dataset.gallery, trigger.dataset.index, trigger);
  });

  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (!session) return;
    const move = event.target.closest('[data-move]');
    if (move && session.mode === 'gallery') display(session.index + Number(move.dataset.move));
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dismiss();
    }
  });
  minus.addEventListener('click', () => zoom(session.level - 1));
  plus.addEventListener('click', () => zoom(session.level + 1));
  reset.addEventListener('click', () => zoom(0));
  dialog.addEventListener('keydown', (event) => {
    if (!session || session.mode === 'film' || event.target === chapter) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    if (session.mode === 'gallery' && ['ArrowRight', 'ArrowLeft'].includes(key)) {
      display(session.index + (key === 'ArrowRight' ? 1 : -1));
    } else if (key === '+' || key === '=') zoom(session.level + 1);
    else if (key === '-') zoom(session.level - 1);
    else if (key === '0') zoom(0);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  viewport.addEventListener('pointerdown', (event) => {
    if (!session?.art || event.button !== 0 || !event.isPrimary) {
      gesture = null;
      return;
    }
    if (event.target === viewport) return;
    const pan = session.level > 0 || session.mode === 'poster';
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
      pan,
      moved: false,
    };
    if (pan && event.pointerType === 'mouse') {
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('dragging');
    }
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x,
      dy = event.clientY - gesture.y;
    if (Math.hypot(dx, dy) > 5) gesture.moved = true;
    if (gesture.pan && event.pointerType === 'mouse') {
      viewport.scrollLeft = gesture.left - dx;
      viewport.scrollTop = gesture.top - dy;
    }
  });
  viewport.addEventListener('pointercancel', () => {
    gesture = null;
    viewport.classList.remove('dragging');
  });
  viewport.addEventListener('pointerup', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const { x, y, moved, pan } = gesture;
    gesture = null;
    viewport.classList.remove('dragging');
    const dx = event.clientX - x,
      dy = event.clientY - y;
    if (
      !pan &&
      session?.mode === 'gallery' &&
      session.items.length > 1 &&
      Math.abs(dx) > 40 &&
      Math.abs(dx) > Math.abs(dy) * 1.5
    ) {
      display(session.index + (dx < 0 ? 1 : -1));
    }
    if (moved || Math.hypot(dx, dy) > 5) suppressClick = performance.now() + 350;
  });
  viewport.addEventListener('click', (event) => {
    if (!session?.art || performance.now() < suppressClick) return;
    const r = session.art.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      return;
    if (session.mode === 'gallery') zoom(session.level ? 0 : 2, event.clientX, event.clientY);
  });

  const resize = () => {
    if (session?.art) sizeArt(measure());
  };
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(viewport);
  else window.addEventListener('resize', resize);
})();
