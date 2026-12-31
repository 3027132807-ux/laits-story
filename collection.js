(() => {
  'use strict';

  const outfits = [
    ['snooze', '再睡五分钟', '每天早上按掉闹钟的你我'],
    ['fire', '气成煤气罐', '退一步越想越气，忍一时气成煤气罐'],
    ['choose', '选择困难症', '如果一定要选，那我选……再想会儿'],
    ['work', '特困提包客', '昨天刚下的班，今天又要上'],
    ['blue', '发霉的蓝毛球', '因为天天哭，常年潮湿导致长出了乌云'],
  ];

  function collection(title, entries) {
    return { title, items: entries.map(([file, title]) => ({ file, title })) };
  }

  const collections = (window.collections = {
    profile: collection('IP 介绍', [
      ['identity', '莱茨狗身份卡'],
      ['anatomy', '六处造型细节'],
    ]),
    closing: collection('尾页', [
      ['finale', 'Let’s gooooooo!'],
      ['portrait-close', '眉眼特写'],
      ['run', '蒲公英花田'],
    ]),
    design: collection('角色设定', [
      ['outline', '角色线稿'],
      ['view-1', '正面'],
      ['view-2', '斜侧'],
      ['view-3', '侧面'],
      ['view-4', '背面'],
      ['poses', '动作延展'],
      ['faces', '表情延展'],
    ]),
    action: collection('动作延展', [
      ['pose-1', '回头'],
      ['pose-2', '抬脚'],
      ['pose-3', '出拳'],
      ['pose-4', '跃起'],
      ['pose-5', '转身'],
      ['poses', '全套动作'],
    ]),
    moods: collection('表情延展', [
      ['mood-1', '有点委屈'],
      ['mood-2', '心动了'],
      ['mood-3', '笑出大牙'],
      ['mood-4', '吓我一跳'],
      ['mood-5', '泪流成河'],
      ['mood-6', '满头问号'],
    ]),
    scenes: collection('场景画廊', [
      ['sleepy', '赖床的早晨'],
      ['flower-field', '春日花园'],
      ['cosmos', '星际奇遇'],
      ['bath', '泡泡浴时间'],
      ['pool', '泳池派对'],
      ['cloud-nap', '云端午休'],
      ['clouds', '云端漫游'],
      ['golden-hour', '落日奔跑'],
    ]),
    series: collection('形象延展', [
      ['ensemble', '云阶上的五种心情'],
      ...outfits.map(([file, title]) => [file, title]),
    ]),
    looks: collection(
      '造型四视图',
      outfits.map(([file, title]) => [`${file}-turn`, title]),
    ),
    materials: collection('材质延展', [
      ['wool-detail', '毛绒细节'],
      ['wool', '掌心里的莱茨狗'],
      ['knit', '针织字标'],
    ]),
    goods: collection('衍生周边', [
      ['cup', '大头陶瓷马克杯'],
      ['keycap', '莱茨狗键帽'],
      ['stickers', '滴胶贴纸 · 圆形款'],
      ['stickers-shape', '滴胶贴纸 · 异形款'],
      ['keyring', '3D 主题挂件'],
      ['toy', '蓬蓬坐 · 毛绒挂件'],
      ['pouch', '云朵包 · 毛绒收纳包'],
    ]),
    cross: collection('跨界企划', [
      ['legends', 'Laits × APEX 英雄'],
      ['maggie', '疯玛吉'],
      ['wraith', '恶灵'],
      ['wattson', '沃特森'],
      ['alter', '变幻'],
      ['fuse', '暴雷'],
    ]),
  });

  const byId = (id) => document.getElementById(id);
  function renderCards(host, key, start = 0, end) {
    byId(host).innerHTML = collections[key].items
      .slice(start, end)
      .map(
        (
          { file, title },
          i,
        ) => `<button class="art" data-gallery="${key}" data-index="${start + i}" aria-label="查看${title}">
      <img src="assets/${file}.webp" alt="${title}" loading="lazy" decoding="async"/>
      <span>${title}</span></button>`,
      )
      .join('');
  }
  renderCards('gallery', 'scenes', 0, 4);
  renderCards('moods', 'moods');
  renderCards('merch', 'goods');
  function setupLegends() {
    const notes = {
      maggie: ['Mad Maggie', '尖刺肩甲和蓬松毛领各占一边。两枚细长的红耳坠，从莱茨狗的垂耳下露出来。'],
      wraith: ['Wraith', '黑发挽成高髻，围巾层层裹住下巴。摊开的小爪里，闪着一簇紫色电光。'],
      wattson: ['Wattson', '蓝色兜帽给两只垂耳留了位置。橙色夹克鼓鼓的，两只小爪乖乖搭在身前。'],
      alter: ['Alter', '薄荷绿的发梢间探出两只尖角，玫红色的机械尾巴一直弯到脚边。'],
      fuse: ['Fuse', '圆鼻子下多了一撇浓胡子。肩上的发射器和胸前的弹带，都缩成了迷你号。'],
    };
    const group = byId('legends');
    const chapter = byId('crossover');
    const figures = collections.cross.items.slice(1);
    const stage = chapter.querySelector('.legend-stage');
    const image = stage.querySelector('img');
    const copy = chapter.querySelector('.legend-copy');
    const counter = chapter.querySelector('.roster-controls b');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    group.innerHTML = figures.map(({ file, title }, i) => `
      <button type="button" aria-pressed="false" aria-label="${title} ${notes[file][0]}">
        <svg class="legend-plate" aria-hidden="true"><use href="#legend-plate" /></svg>
        <span class="legend-id" aria-hidden="true">${i + 1}</span>
        <span class="legend-name">${title}</span>
        <span class="legend-portrait"><img src="assets/${file}.webp" alt="" loading="lazy" decoding="async" /></span>
        <svg class="legend-pin" aria-hidden="true"><use href="#legend-pin" /></svg>
        <span class="legend-label" lang="en">${notes[file][0]}</span>
      </button>`).join('');
    const buttons = [...group.children];
    let current = -1;
    let motion = [];
    function select(index) {
      const next = (index + figures.length) % figures.length;
      if (next === current) return;
      const { file, title } = figures[next];
      const [name, text] = notes[file];
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === next)));
      counter.textContent = String(next + 1).padStart(2, '0');
      stage.dataset.index = next + 1;
      stage.setAttribute('aria-label', `放大${title}手办`);
      image.src = buttons[next].querySelector('img').src;
      image.alt = title;
      copy.querySelector('[lang="en"]').textContent = name;
      copy.querySelector('strong').textContent = title;
      copy.querySelector('p').textContent = text;
      motion.forEach((animation) => animation.cancel());
      if (current !== -1 && !reduce.matches && image.animate) {
        const timing = { duration: 360, easing: 'cubic-bezier(.2,.74,.28,1)' };
        motion = [
          image.animate([{ opacity: 0.35, scale: 0.94 }, { opacity: 1, scale: 1 }], timing),
          copy.animate([{ opacity: 0.25, translate: '-12px 0' }, { opacity: 1, translate: '0 0' }], timing),
        ];
      }
      current = next;
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    chapter.querySelectorAll('[data-pick]').forEach((button) => {
      button.addEventListener('click', () => select(current + Number(button.dataset.pick)));
    });
    chapter.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      select(current + (event.key === 'ArrowRight' ? 1 : -1));
      if (group.contains(event.target)) buttons[current].focus({ preventScroll: true });
    });
    let touch = null;
    let lastSwipe = -Infinity;
    stage.addEventListener('touchstart', (event) => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchcancel', () => { touch = null; });
    stage.addEventListener('touchend', (event) => {
      if (!touch) return;
      const dx = event.changedTouches[0].clientX - touch.clientX;
      const dy = event.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) < 42 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
      if (event.cancelable) event.preventDefault();
      lastSwipe = event.timeStamp;
      select(current + (dx < 0 ? 1 : -1));
    }, { passive: false });
    // Some touch browsers suppress the first native click immediately after a fling.
    // Handle only a stationary tap in that window and leave vertical scrolling alone.
    const roster = chapter.querySelector('.roster');
    let tap = null;
    roster.addEventListener('touchstart', (event) => {
      tap = event.timeStamp - lastSwipe < 450 && event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    roster.addEventListener('touchcancel', () => { tap = null; });
    roster.addEventListener('touchend', (event) => {
      const start = tap;
      tap = null;
      const button = event.target.closest('button');
      if (!start || !button || !event.cancelable) return;
      const end = event.changedTouches[0];
      if (Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 10) return;
      event.preventDefault();
      button.click();
    }, { passive: false });
    select(0);
  }
  setupLegends();
  const more = byId('other-scenes');
  more.addEventListener('click', () => {
    const showNext = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(showNext));
    more.firstChild.nodeValue = showNext ? '收起场景' : '更多场景';
    if (showNext) {
      const current = byId('gallery');
      const extra = document.createElement('div');
      extra.className = 'gallery additional';
      extra.id = 'extra-scenes';
      current.after(extra);
      renderCards('extra-scenes', 'scenes', 4);
      if (more.matches(':focus-visible')) extra.querySelector('button').focus({ preventScroll: true });
      extra.scrollIntoView({ block: 'center' });
    } else {
      byId('extra-scenes')?.remove();
      more.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
  more.setAttribute('aria-expanded', 'false');
  byId('look-deck').innerHTML = outfits
    .map(
      (
        [file, title, tagline],
        i,
      ) => `<article class="costume"><div class="wash"><img src="assets/${file}.webp" alt="" loading="lazy" /></div>
    <button class="art costume-image" data-gallery="series" data-index="${i + 1}" aria-label="放大${title}"><img src="assets/${file}.webp" alt="${title}" loading="lazy"/></button>
    <div class="costume-text"><p>#${tagline}</p><h3>${title}</h3><button class="sheets-link" data-gallery="looks" data-index="${i}" aria-label="${title}的四视图">四视图<svg><use href="#i-diag"/></svg></button></div>
  </article>`,
    )
    .join('');
})();
