// Comic read marks: opening a reader marks it read (localStorage, no account).
// On the hub, read cards get a checkmark + dim, and a progress line updates.
(function () {
  var KEY = '21m-comics-read';
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  }
  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  var onHub = !slug || slug === 'index';
  if (!onHub && location.pathname.indexOf('/comics/') !== -1) {
    var read = load();
    if (read.indexOf(slug) === -1) { read.push(slug); save(read); }
    return;
  }
  var cards = document.querySelectorAll('[data-comic-slug]');
  if (!cards.length) return;
  var readSet = load();
  var done = 0;
  cards.forEach(function (card) {
    var id = card.getAttribute('data-comic-slug');
    card.addEventListener('click', function () {
      var list = load();
      if (list.indexOf(id) === -1) { list.push(id); save(list); }
    });
    if (readSet.indexOf(id) !== -1) {
      done++;
      card.style.opacity = '0.62';
      var mark = card.querySelector('.comic-read-mark');
      if (mark) mark.style.display = 'inline-flex';
    }
  });
  var progress = document.getElementById('comics-progress');
  if (progress) {
    progress.textContent = done === 0
      ? cards.length + ' comics — start with Alice #1.'
      : done === cards.length
        ? 'You have read all ' + cards.length + ' comics. 💜'
        : 'You have read ' + done + ' of ' + cards.length + ' comics — saved on this device.';
  }
})();
