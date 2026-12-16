// Immersive Audio: lazy-load the vertical Rumble player on tap.
// The card carries data-embed; nothing from Rumble loads until Play.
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
      var section = btn.closest('#immersive-section') || document;
      var player = section.querySelector('.immersive-player');
      var card = section.querySelector('.immersive-card');
      if (!player) return;
      var embed = btn.getAttribute('data-embed');
      var title = btn.getAttribute('data-title') || 'Immersive Audio';
      var sep = embed.indexOf('?') === -1 ? '?' : '&';
      player.innerHTML =
        '<div class="immersive-player__frame">' +
        '<iframe src="' + embed + sep + 'autoplay=2" title="' + title.replace(/"/g, '&quot;') +
        '" frameborder="0" allowfullscreen allow="autoplay; fullscreen"></iframe></div>';
      player.hidden = false;
      if (card) card.hidden = true;
      markListened(title);
      player.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
})();
