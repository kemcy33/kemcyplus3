/* Interface : visualizer chargé au clic, barre d'écoute mobile.
   Aucun appel à Analytics ici : le suivi des clics reste dans consent.js. */
(function () {
  'use strict';

  // Visualizer : aucune requête vers YouTube avant le clic du visiteur.
  document.querySelectorAll('[data-video]').forEach(function (button) {
    button.addEventListener('click', function () {
      const frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(button.dataset.video) + '?autoplay=1&rel=0';
      frame.title = button.dataset.title || 'Visualizer';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      const box = button.parentElement;
      button.remove();
      box.classList.add('is-playing');
      box.appendChild(frame);
      frame.focus();
    }, { once: true });
  });

  // Barre d'écoute : visible seulement une fois les boutons principaux dépassés,
  // masquée tant que le panneau de consentement est ouvert.
  const dock = document.getElementById('dock');
  const target = document.getElementById('ecouter');
  const panel = document.getElementById('analytics-panel');
  if (!dock || !target || !panel || !('IntersectionObserver' in window)) return;
  let past = false;
  function render() {
    const on = past && panel.hidden;
    dock.classList.toggle('is-on', on);
    dock.inert = !on;
  }
  const watcher = new IntersectionObserver(function (entries) {
    const e = entries[0];
    past = !e.isIntersecting && e.boundingClientRect.top < 0;
    render();
  });
  watcher.observe(target);
  const panelWatcher = new MutationObserver(render);
  panelWatcher.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  render();
})();
