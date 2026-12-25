// Random-pick card on the hub pages (Joe, 2026-12-23).
// Audio hubs (Listen/Radio/News): pick a random episode, open its series
// group if collapsed, scroll to it, highlight it, and start it playing in
// place via the existing immersive-audio handler. Comics hub: open a
// random comic. Rows hidden by the hub filter are never picked.
(function () {
  var card = document.querySelector('[data-random-card]');
  if (!card) return;
  var btn = card.querySelector('[data-random-go]');
  if (!btn) return;
  var mode = card.getAttribute('data-random-mode');

  function filterHidden(el) {
    var n = el;
    while (n && n !== document.body) {
      if (n.style && n.style.display === 'none') return true;
      n = n.parentElement;
    }
    return false;
  }
  function pick(list) {
    var open = list.filter(function (el) { return !filterHidden(el); });
    var pool = open.length ? open : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  btn.addEventListener('click', function () {
    if (mode === 'comic') {
      var links = Array.prototype.slice.call(document.querySelectorAll('a[data-comic-slug]'));
      if (!links.length) return;
      window.location.href = pick(links).href;
      return;
    }
    var plays = Array.prototype.slice.call(document.querySelectorAll('[data-immersive-play]'));
    if (!plays.length) return;
    var target = pick(plays);
    var group = target.closest('details');
    if (group) group.open = true;
    var host = target.closest('.hub-row, .hub-featured') || target;
    host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    host.classList.add('hub-picked');
    setTimeout(function () { target.click(); }, 650);
    setTimeout(function () { host.classList.remove('hub-picked'); }, 4000);
  });

  var recentBtn = document.querySelector('[data-recent-go]');
  if (recentBtn) {
    recentBtn.addEventListener('click', function () {
      var embed = recentBtn.getAttribute('data-recent-embed');
      var target = document.querySelector('[data-immersive-play][data-embed="' + embed + '"]');
      if (!target) return;
      var group = target.closest('details');
      if (group) group.open = true;
      var host = target.closest('.hub-row, .hub-featured') || target;
      host.scrollIntoView({ behavior: 'smooth', block: 'center' });
      host.classList.add('hub-picked');
      setTimeout(function () { target.click(); }, 650);
      setTimeout(function () { host.classList.remove('hub-picked'); }, 4000);
    });
  }
})();
