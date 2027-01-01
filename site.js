/* Near Client — сайт: навигация, появление блоков, галерея. */
(function () {
  'use strict';

  /* nav */
  var nav = document.getElementById('nav');
  var burger = document.getElementById('burger');
  if (nav && burger) {
    var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 10); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    var closeMenu = function () {
      nav.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    };
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    Array.prototype.forEach.call(nav.querySelectorAll('.nav__links a'), function (a) {
      a.addEventListener('click', closeMenu);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 860) closeMenu();
    });
  }

  /* reveal on scroll */
  var revealItems = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealItems.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    revealItems.forEach(function (el) { io.observe(el); });
  }

  /* screenshot gallery */
  var dialog = document.getElementById('lightbox');
  if (!dialog) return;
  var shots = Array.prototype.slice.call(document.querySelectorAll('.shot'));
  var img = document.getElementById('lightbox-img');
  var title = document.getElementById('lightbox-title');
  var current = 0;

  function show(index) {
    if (!shots.length) return;
    current = (index + shots.length) % shots.length;
    var shot = shots[current];
    img.src = shot.getAttribute('data-full') || '';
    img.alt = shot.getAttribute('data-caption') || '';
    title.textContent = shot.getAttribute('data-caption') || '';
  }
  function openAt(index) {
    show(index);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.body.style.overflow = 'hidden';
  }
  function close() {
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  shots.forEach(function (shot, i) {
    shot.addEventListener('click', function () { openAt(i); });
  });
  dialog.querySelector('.lightbox__close').addEventListener('click', close);
  Array.prototype.forEach.call(dialog.querySelectorAll('.lightbox__nav'), function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      show(current + (btn.getAttribute('data-dir') === 'next' ? 1 : -1));
    });
  });
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) close();
  });
  dialog.addEventListener('close', function () {
    document.body.style.overflow = '';
    img.removeAttribute('src');
  });
  document.addEventListener('keydown', function (e) {
    if (!dialog.open) return;
    if (e.key === 'ArrowRight') show(current + 1);
    if (e.key === 'ArrowLeft') show(current - 1);
  });
})();
