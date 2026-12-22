// Listen hub: ✓ Listened marks + progress, from localStorage
// (set by immersive-audio.js when a topic's player is opened).
(function () {
  var list = [];
  try { list = JSON.parse(localStorage.getItem('21m-immersive-listened') || '[]'); } catch (e) {}
  var cards = document.querySelectorAll('[data-immersive-title]');
  var done = 0;
  cards.forEach(function (card) {
    if (list.indexOf(card.getAttribute('data-immersive-title')) !== -1) {
      done++;
      var mark = card.querySelector('.immersive-listened-mark');
      if (mark) mark.style.display = 'inline-flex';
      card.style.opacity = '0.75';
    }
  });
  var progress = document.getElementById('listen-progress');
  if (progress && cards.length) {
    progress.textContent = "You've listened to " + done + ' of ' + cards.length + ' — saved on this device, no account.';
  }
})();
