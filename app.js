(() => {
  'use strict';
  const find = (s) => document.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const mast = find('.mast'),
    directory = find('#directory'),
    opener = find('.index-switch'),
    menuName = find('.menu-name');
  const links = all('.index-links a'),
    sections = links.map((a) => find(a.hash));
  const hero = find('.hero'),
    slides = all('.slide'),
    dots = all('[data-art]');
  let current = -1,
    cover = 0,
    queued = false;
  function refresh() {
    queued = false;
    const line = innerHeight * 0.32;
    let c = 0;
    sections.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= line) c = i;
    });
    if (current !== c) {
      current = c;
      links.forEach((a, i) =>
        i === c ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'),
      );
      menuName.textContent = c ? links[c].querySelector('span').textContent : '目录';
    }
    mast.classList.toggle('pinned', scrollY > 80);
    mast.style.setProperty(
      '--progress',
      Math.min(
        1,
        Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)),
      ),
    );
  }
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(refresh);
    }
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  window.addEventListener('pageshow', queue);
  if ('ResizeObserver' in window) new ResizeObserver(queue).observe(document.body);
  refresh();
  opener.addEventListener('click', () => {
    directory.showModal();
    opener.setAttribute('aria-expanded', 'true');
  });
  directory.addEventListener('close', () => opener.setAttribute('aria-expanded', 'false'));
  directory.addEventListener('click', (e) => {
    if (e.target.closest('a,button')) {
      directory.close();
      return;
    }
    if (e.target === directory) {
      const r = directory.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        directory.close();
    }
  });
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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
