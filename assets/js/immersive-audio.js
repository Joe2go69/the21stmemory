// Immersive Audio: play IN the card's cover window, in place.
// Nothing from Rumble loads until Play is tapped; then the cover
// button is replaced by the vertical player at the same size.
(function () {
  function markListened(title) {
    try {
      var key = '21m-immersive-listened';
      var list = JSON.parse(localStorage.getItem(key) || '[]');
      if (title && list.indexOf(title) === -1) {
        list.push(title);
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch (e) { /* private mode etc. — listening still works */ }
  }
  document.querySelectorAll('[data-immersive-play]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var card = btn.closest('.immersive-card, .immersive-hub-card');
      if (!card || card.querySelector('.immersive-inline-player')) return;
      var embed = btn.getAttribute('data-embed');
      var title = btn.getAttribute('data-title') || 'Immersive Audio';
      var sep = embed.indexOf('?') === -1 ? '?' : '&';
      var wrap = card.querySelector('.immersive-card__cover-wrap');
      var frame = document.createElement('div');
      frame.className = 'immersive-inline-player';
      frame.innerHTML =
        '<iframe src="' + embed + sep + 'autoplay=1" title="' + title.replace(/"/g, '&quot;') +
        '" frameborder="0" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen"></iframe>';
      if (card.classList.contains('hub-row')) {
        // Compact row: player opens full-width under the row, cover stays.
        card.appendChild(frame);
      } else if (wrap) {
        frame.style.width = wrap.offsetWidth + 'px';
        wrap.replaceWith(frame);
      } else {
        card.appendChild(frame);
      }
      card.querySelectorAll('.immersive-card__cta, .hub-row__play').forEach(function (el) { el.hidden = true; });
      markListened(title);
    });
  });
})();
