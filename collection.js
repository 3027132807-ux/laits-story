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
  const names = ['Mad Maggie', 'Wraith', 'Wattson', 'Alter', 'Fuse'];
  function renderCards(host, key, start = 0, end) {
    byId(host).innerHTML = collections[key].items
      .slice(start, end)
      .map(
        (
          { file, title },
          i,
        ) => `<button class="art" data-gallery="${key}" data-index="${start + i}" aria-label="查看${title}">
      <img src="assets/${file}.webp" alt="${title}" loading="lazy" decoding="async"/>
      <span>${title}</span>${key === 'cross' ? `<small>${names[i]}</small>` : ''}</button>`,
      )
      .join('');
  }
  renderCards('gallery', 'scenes', 0, 4);
  renderCards('moods', 'moods');
  renderCards('merch', 'goods');
  renderCards('legends', 'cross', 1);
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
