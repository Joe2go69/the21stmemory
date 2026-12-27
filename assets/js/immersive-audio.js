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
  function openListenDialog(src, title, opener) {
    var dlg = document.querySelector('.listen-player-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'listen-player-dialog';
      dlg.setAttribute('aria-label', 'Audio player');
      dlg.innerHTML = '<div class="listen-player-dialog__bar"><p class="listen-player-dialog__title"></p>' +
        '<button type="button" class="listen-player-dialog__close" aria-label="Close player">&#10005;</button></div>' +
        '<div class="listen-player-dialog__stage"></div>';
      document.body.appendChild(dlg);
      dlg.querySelector('.listen-player-dialog__close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', function () {
        dlg.querySelector('.listen-player-dialog__stage').innerHTML = '';
        if (dlg._opener && document.contains(dlg._opener)) dlg._opener.focus();
      });
    }
    dlg._opener = opener;
    dlg.querySelector('.listen-player-dialog__title').textContent = title;
    var iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = title;
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    dlg.querySelector('.listen-player-dialog__stage').innerHTML = '';
    dlg.querySelector('.listen-player-dialog__stage').appendChild(iframe);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    dlg.querySelector('.listen-player-dialog__close').focus();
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
      if (card.closest('.listen-cards')) {
        // Topic-page listen cards: the cover is a wide banner, so the vertical
        // player opens in a dialog instead of stretching the card and its row.
        openListenDialog(embed + sep + 'autoplay=1', title, btn);
      } else if (card.classList.contains('hub-row')) {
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
