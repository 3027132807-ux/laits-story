/* Interactive model viewer. The renderer takes radians and normalized screen offsets. */
(() => {
  'use strict';
  const stage = document.querySelector('#turntable');
  const canvas = stage?.querySelector('canvas#model');
  if (!canvas || !window.laitsRender) return;
  const frame = stage.querySelector('.turn-art');
  const label = stage.querySelector('.stage-number');
  const shadow = stage.querySelector('.stage-shadow');
  const presetButtons = [...stage.querySelectorAll('[data-view]')];
  const presets = [0, 32, 90, 180];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rad = Math.PI / 180;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const cycle = (a) => ((a % 360) + 360) % 360;
  const origin = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 };
  const pose = { ...origin };
  const maxZoom = 3.5;
  const modal = document.createElement('dialog');
  modal.id = 'laits-model-dialog';
  modal.setAttribute('aria-label', '莱茨狗 3D 模型');
  document.body.append(modal);
  stage.setAttribute('aria-label', '莱茨狗 3D 模型，可拖动或按方向键旋转，按 Home 键复位');
  const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}" /></svg>`;
  const tools = document.createElement('div');
  tools.className = 'model-tools';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', '模型缩放与平移');
  const button = (host, name, content, className) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.title = name;
    el.setAttribute('aria-label', name);
    el.innerHTML = content;
    host.append(el);
    return el;
  };
  const expand = button(stage, '放大查看 3D 模型', icon('max'), 'model-expand circle');
  expand.setAttribute('aria-haspopup', 'dialog');
  expand.setAttribute('aria-controls', modal.id);
  stage.append(tools);
  const line = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const minus = button(tools, '缩小模型', line('M5 12h14'), 'model-minus');
  const reset = button(tools, '恢复原始大小', '100%', 'model-scale');
  const plus = button(tools, '放大模型', line('M5 12h14M12 5v14'), 'model-plus');
  const pan = button(
    tools,
    '拖动平移',
    line('M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3'),
    'model-pan',
  );
  pan.setAttribute('aria-pressed', 'false');
  const pointers = new Map();
  let saved = null,
    motion = null,
    raf = 0,
    panMode = false;
  let velocity = 0,
    lastMove = 0,
    drag = null;
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(draw);
  };
  const snap = (a, b) => {
    const delta = cycle(b - a);
    return a + (delta > 180 || (delta === 180 && b < a) ? delta - 360 : delta);
  };
  function selectPan(enabled) {
    panMode = enabled && pose.zoom > 1;
    pan.setAttribute('aria-pressed', String(panMode));
    pan.title = panMode ? '切回旋转' : '拖动平移';
    stage.classList.toggle('pan-mode', panMode);
  }
  function bounds() {
    const ratio = frame.clientWidth / Math.max(1, frame.clientHeight);
    const lx = (pose.zoom - 1) * Math.min(1, 0.906 / ratio);
    const ly = (pose.zoom - 1) * Math.min(1, ratio / 0.906);
    pose.x = clamp(pose.x, -lx, lx);
    pose.y = clamp(pose.y, -ly, ly);
  }
  function draw(now) {
    raf = 0;
    if (motion) {
      const t = reduced.matches ? 1 : clamp((now - motion.start) / motion.ms, 0, 1);
      const k = motion.glide ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      for (const key of Object.keys(origin)) {
        pose[key] = motion.from[key] + k * (motion.to[key] - motion.from[key]);
      }
      if (t < 1) schedule();
      else {
        Object.assign(pose, motion.to);
        motion = null;
      }
    }
    if (!canvas.clientHeight || !canvas.clientWidth) return;
    bounds();
    const angle = cycle(Math.round(pose.yaw));
    const number = `${angle}°`;
    if (label.textContent !== number) {
      label.textContent = number;
      canvas.setAttribute('aria-label', `莱茨狗 3D 模型，当前角度 ${number}`);
    }
    for (const [i, btn] of presetButtons.entries()) {
      const pressed = String(presets[i] === angle && Math.abs(pose.pitch) < 0.5);
      if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
    }
    if (modal.open) {
      const level = `${Math.round(pose.zoom * 100)}%`;
      if (reset.textContent !== level) reset.textContent = level;
      minus.disabled = reset.disabled = pan.disabled = pose.zoom <= 1;
      plus.disabled = pose.zoom >= maxZoom;
      if (panMode && pan.disabled) selectPan(false);
    }
    if (shadow) {
      shadow.style.opacity = String(clamp(1 - Math.abs(pose.pitch) / 22 - (pose.zoom - 1) * 12, 0, 1));
      shadow.style.bottom =
        Math.max(0, (frame.clientHeight - frame.clientWidth / 0.906) * 0.5) -
        frame.clientHeight * 0.018 +
        'px';
      shadow.style.setProperty('--model-yaw', `${Math.sin(pose.yaw * rad) ** 2}`);
    }
    window.laitsRender(cycle(pose.yaw) * rad, pose.pitch * rad, pose.zoom, pose.x, pose.y);
  }
  function animate(target, ms, glide = false) {
    const dest = { ...pose, ...target };
    if (reduced.matches || !ms) {
      motion = null;
      Object.assign(pose, dest);
    } else {
      motion = { from: { ...pose }, to: dest, start: performance.now(), ms, glide };
    }
    schedule();
  }
  function goTo(angle) {
    const yaw = snap(pose.yaw, angle);
    animate({ ...origin, yaw }, 260 + 1.8 * Math.abs(yaw - pose.yaw));
  }
  presetButtons.forEach((btn, i) => {
    // On touch screens a synthetic click just after a swipe can be suppressed.
    let finger = null,
      handled = -Infinity;
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.isPrimary)
        finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    btn.addEventListener('pointercancel', () => {
      finger = null;
    });
    btn.addEventListener('pointerup', (e) => {
      if (finger?.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < 9) {
        handled = e.timeStamp;
        goTo(presets[i]);
      }
      finger = null;
    });
    btn.addEventListener('click', (e) => {
      if (!e.detail || e.timeStamp - handled > 420) goTo(presets[i]);
    });
  });
  // Zoom about the pointer or two-finger midpoint, without losing the selected detail.
  function zoomAt(value, oldCenter, newCenter = oldCenter) {
    motion = null;
    const zoom = clamp(value, 1, maxZoom);
    const box = frame.getBoundingClientRect();
    const nx = (point) => (point ? ((point.x - box.left) * 2) / box.width - 1 : 0);
    const ny = (point) => (point ? 1 - ((point.y - box.top) * 2) / box.height : 0);
    pose.x = nx(newCenter) + ((pose.x - nx(oldCenter)) * zoom) / pose.zoom;
    pose.y = ny(newCenter) + ((pose.y - ny(oldCenter)) * zoom) / pose.zoom;
    pose.zoom = zoom;
    bounds();
    schedule();
  }
  plus.addEventListener('click', () => zoomAt(pose.zoom * 1.25));
  minus.addEventListener('click', () => zoomAt(pose.zoom / 1.25));
  reset.addEventListener('click', () => zoomAt(1));
  pan.addEventListener('click', () => selectPan(!panMode));
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!modal.open) return;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? canvas.clientHeight : 1);
      const scale = Math.exp(-clamp(delta, -240, 240) * (e.ctrlKey ? 0.008 : 0.0019));
      zoomAt(pose.zoom * scale, { x: e.clientX, y: e.clientY });
    },
    { passive: false },
  );
  const pitchLimit = () => (modal.open ? 28 : 14);
  stage.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || pointers.size) return;
    const base = motion && !motion.glide ? motion.to : pose;
    const step = e.shiftKey ? 1 : 10;
    const key = e.key;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      animate({ yaw: base.yaw + (key === 'ArrowRight' ? step : -step) }, 155);
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      animate(
        { pitch: clamp(base.pitch + (key === 'ArrowUp' ? 4 : -4), -pitchLimit(), pitchLimit()) },
        130,
      );
    } else if (key === 'Home') goTo(0);
    else if (modal.open && (key === '+' || key === '=')) zoomAt(pose.zoom * 1.25);
    else if (modal.open && key === '-') zoomAt(pose.zoom / 1.25);
    else if (modal.open && key === '0') zoomAt(1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  function pair() {
    const [a, b] = pointers.values();
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      span: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    };
  }
  function stopDrag() {
    drag = null;
    velocity = 0;
    lastMove = 0;
    for (const id of pointers.keys()) if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    pointers.clear();
    stage.classList.remove('holding');
  }
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,.views,.model-tools') || e.button !== 0) return;
    if (pointers.size >= (modal.open ? 2 : 1)) return;
    motion = null;
    velocity = 0;
    lastMove = 0;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'mouse') stage.focus({ preventScroll: true });
    stage.classList.add('holding');
    drag = {
      pan: modal.open && pose.zoom > 1 && (panMode || e.shiftKey),
      dx: 0,
      dy: 0,
      width: Math.min(frame.clientWidth, frame.clientHeight * 1.28),
      last: e.timeStamp,
    };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || !pointers.has(e.pointerId)) return;
    const old = pointers.get(e.pointerId);
    const start = pointers.size === 2 ? pair() : null;
    const point = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, point);
    if (start) {
      const end = pair();
      zoomAt((pose.zoom * end.span) / start.span, start, end);
      return;
    }
    const dx = point.x - old.x,
      dy = point.y - old.y;
    if (drag.pan || (e.shiftKey && modal.open && pose.zoom > 1)) {
      zoomAt(pose.zoom, old, point);
      return;
    }
    const elapsed = Math.max(5, e.timeStamp - drag.last);
    drag.last = e.timeStamp;
    drag.dx += dx;
    drag.dy += dy;
    const change = (-dx * 248) / Math.max(180, drag.width) / Math.sqrt(pose.zoom);
    pose.yaw += change;
    if (
      (modal.open || e.pointerType !== 'touch') &&
      Math.abs(drag.dy) > 6 &&
      Math.abs(drag.dy) > Math.abs(drag.dx) * 0.2
    ) {
      pose.pitch = clamp(
        pose.pitch + (dy * 58) / Math.max(200, frame.clientHeight),
        -pitchLimit(),
        pitchLimit(),
      );
    }
    if (dx) {
      velocity = elapsed > 70 ? 0 : clamp(velocity * 0.44 + (change / elapsed) * 0.56, -0.38, 0.38);
      lastMove = e.timeStamp;
    }
    schedule();
  });
  function finish(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      velocity = lastMove = 0;
      drag.last = e.timeStamp;
      drag.dx = drag.dy = 0;
      return;
    }
    if (
      e.type === 'pointerup' &&
      !reduced.matches &&
      e.timeStamp - lastMove < 66 &&
      Math.abs(velocity) > 0.065
    ) {
      const speed = velocity * Math.max(0, 1 - (e.timeStamp - lastMove) / 70);
      const ms = 170 + Math.abs(speed) * 475;
      if (Math.abs(speed) > 0.045) animate({ yaw: pose.yaw + (speed * ms) / 3 }, ms, true);
    }
    stopDrag();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stage.addEventListener(type, finish);
  window.addEventListener('blur', stopDrag);
  // The model and its original graphics context move together. Preserve the page layout underneath.
  function setExpanded(open) {
    const text = open ? '关闭模型大图' : '放大查看 3D 模型';
    expand.title = text;
    expand.setAttribute('aria-label', text);
    expand.setAttribute('aria-expanded', String(open));
    expand.innerHTML = icon(open ? 'close' : 'max');
  }
  function enter() {
    if (saved || document.querySelector('#viewer[open]')) return;
    stopDrag();
    motion = null;
    const slot = document.createElement('div');
    slot.className = 'turntable model-placeholder';
    slot.setAttribute('aria-hidden', 'true');
    slot.style.visibility = 'hidden';
    const root = document.documentElement;
    saved = {
      slot,
      left: scrollX,
      top: scrollY,
      overflow: root.style.overflow,
      gutter: root.style.scrollbarGutter,
    };
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    stage.before(slot);
    modal.append(stage);
    setExpanded(true);
    modal.showModal();
    expand.focus({ preventScroll: true });
    schedule();
  }
  function exit() {
    if (!saved) return;
    const { slot, left, top, overflow, gutter } = saved;
    saved = null;
    stopDrag();
    motion = null;
    if (modal.open) modal.close();
    slot.replaceWith(stage);
    document.documentElement.style.overflow = overflow;
    document.documentElement.style.scrollbarGutter = gutter;
    setExpanded(false);
    selectPan(false);
    Object.assign(pose, { pitch: clamp(pose.pitch, -pitchLimit(), pitchLimit()), zoom: 1, x: 0, y: 0 });
    expand.focus({ preventScroll: true });
    if (scrollY !== top || scrollX !== left) window.scrollTo({ left, top, behavior: 'instant' });
    schedule();
  }
  expand.addEventListener('click', () => (modal.open ? exit() : enter()));
  modal.addEventListener('cancel', (e) => {
    e.preventDefault();
    exit();
  });
  modal.addEventListener('close', () => {
    if (!modal.open) exit();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) exit();
  });
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(canvas);
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  canvas.addEventListener('webglcontextrestored', schedule);
  setExpanded(false);
  schedule();
})();
