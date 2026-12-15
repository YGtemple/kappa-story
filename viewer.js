(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const slides = window.STORY;
  const slide = $('#slide');
  const heading = $('h1');
  const lines = $('#lines');
  const picture = $('#picture');
  const credit = $('figcaption');
  const prev = $('#prev');
  const next = $('#next');
  const seek = $('#seek');
  const notes = $('#notes');
  const reading = $('#reading');
  const toggle = $('#script');
  const full = $('#fullscreen');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const number = n => String(n).padStart(2, '0');
  let current = -1;

  if (!Array.isArray(slides) || !slides.length) {
    lines.textContent = '未能加载故事，请刷新页面或下载 PPT。';
    return;
  }
  const count = slides.length;
  $('#total').textContent = number(count);
  seek.max = count;
  seek.disabled = next.disabled = count === 1;
  toggle.disabled = false;

  function reveal(element, dx, dy, delay = 0) {
    if (!element.animate || reduced.matches) return;
    element.getAnimations().forEach(a => a.cancel());
    element.animate([
      { opacity: 0, transform: `translate(${dx}px, ${dy}px)` },
      { opacity: 1, transform: 'none' }
    ], { duration: 390, delay, easing: 'cubic-bezier(.22,.68,.28,1)', fill: 'backwards' });
  }

  function show(index) {
    if (index === current || index < 0 || index >= count) return;
    const direction = index > current ? 1 : -1;
    current = index;
    const page = slides[index];
    slide.classList.toggle('cover', index === 0);
    heading.textContent = page.title;
    lines.replaceChildren(...page.lines.map(line => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }));
    $('.words').scrollTop = 0;
    reveal($('.heading'), 0, 9, 30);
    [...lines.children].forEach((p, i) => reveal(p, 0, 8, 100 + i * 55));

    const image = new Image();
    image.alt = `${page.title}配图`;
    image.draggable = false;
    image.decoding = 'async';
    const loading = document.createElement('div');
    loading.className = 'loading';
    loading.setAttribute('aria-hidden', 'true');
    picture.replaceChildren(loading);
    image.onload = () => {
      if (!picture.contains(loading)) return; // 翻页后才加载完，丢弃过期结果。
      picture.replaceChildren(image);
    };
    image.onerror = () => {
      if (picture.contains(loading)) picture.textContent = '图片未能加载';
    };
    image.src = page.image;
    credit.textContent = page.credit;
    reveal($('figure'), direction * 18, 0);
    slides.slice(index + 1).forEach(item => {
      const preload = new Image();
      preload.fetchPriority = 'low';
      preload.decoding = 'async';
      preload.src = item.image;
    });
    $('#notes-heading').textContent = `第 ${index + 1} 页讲稿`;
    $('#reading h3').textContent = page.title;
    $('#reading p').textContent = page.notes || '本页暂无讲稿。';
    reading.scrollTop = 0;
    if (!notes.hidden) reveal(reading, 0, 8);
    $('#current').textContent = number(index + 1);
    seek.value = index + 1;
    seek.setAttribute('aria-valuetext', `第 ${index + 1} 页，共 ${count} 页`);
    seek.style.setProperty('--progress', `${count === 1 ? 100 : index / (count - 1) * 100}%`);
    prev.disabled = index === 0;
    const last = index === count - 1;
    next.classList.toggle('last', last);
    next.title = last ? '从头再看' : '下一页 (→)';
    next.setAttribute('aria-label', last ? '从头再看' : '下一页');
    if (last) next.removeAttribute('aria-keyshortcuts');
    else next.setAttribute('aria-keyshortcuts', 'ArrowRight PageDown');
  }
  prev.onclick = () => show(current - 1);
  next.onclick = () => show((current + 1) % count);
  seek.oninput = () => show(seek.valueAsNumber - 1);

  function setNotes(open) {
    notes.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      reveal(notes, 0, 12);
      reading.focus({ preventScroll: true });
    } else {
      toggle.focus({ preventScroll: true });
    }
  }
  toggle.onclick = () => setNotes(notes.hidden);
  $('#close').onclick = () => setNotes(false);

  full.hidden = !document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement ? '退出全屏' : '全屏';
    full.title = `${label} (F)`;
    full.setAttribute('aria-label', label);
    $('#fullscreen span').textContent = label;
  });
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      const notice = $('#notice');
      notice.textContent = '浏览器未允许切换全屏。';
      notice.hidden = false;
      setTimeout(() => { notice.hidden = true; }, 3000);
    }
  };

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key.toLowerCase();
    if (key === 'escape' && !notes.hidden) setNotes(false);
    else if (key === 'n' && !event.repeat) setNotes(notes.hidden);
    else if (key === 'f' && !event.repeat && !full.hidden) full.click();
    else if (event.target === seek) return; // Preserve native range keyboard behavior.
    else if (key === 'home') show(0);
    else if (key === 'end') show(count - 1);
    else if (key === 'arrowleft' || key === 'pageup') show(current - 1);
    else if (key === 'arrowright' || key === 'pagedown') show(current + 1);
    else if (key === ' ' && !event.target.closest('button,a,#reading')) show(current + (event.shiftKey ? -1 : 1));
    else return;
    event.preventDefault();
  });

  // Reserve vertical gestures for reading, horizontal ones for page turns.
  let start;
  const stage = $('main');
  stage.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (!start || !e.cancelable) return;
    const dx = Math.abs(e.touches[0].clientX - start.clientX);
    const dy = Math.abs(e.touches[0].clientY - start.clientY);
    if (dx > 10 && dx > dy * 1.6) e.preventDefault();
  }, { passive: false });
  stage.addEventListener('touchcancel', () => { start = null; });
  stage.addEventListener('touchend', e => {
    if (!start) return;
    const end = e.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      show(current + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
  show(0);
})();
