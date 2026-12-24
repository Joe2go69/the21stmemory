// Random song corner player on the Listen hub (Joe, 2026-12-23).
// Draws from data/soundtrack.json (fetched at runtime — updating that
// file is all a new song needs). Plays through the YouTube IFrame API:
// when a song ends it rolls into the next random one by itself, and the
// "Another one" button skips at any time. If the API cannot load, it
// falls back to a plain embed with postMessage controls (no auto-roll).
(function () {
  var card = document.querySelector('[data-song-card]');
  if (!card) return;
  var goBtn = card.querySelector('[data-song-go]');
  var countEl = card.querySelector('[data-song-count]');
  var mini = document.querySelector('[data-mini]');
  var frameHost = mini.querySelector('[data-mini-frame]');
  var nowEl = mini.querySelector('[data-mini-now]');
  var pauseBtn = mini.querySelector('[data-mini-pause]');
  var nextBtn = mini.querySelector('[data-mini-next]');
  var closeBtn = mini.querySelector('[data-mini-close]');
  var expandBtn = mini.querySelector('[data-mini-expand]');
  if (expandBtn) expandBtn.addEventListener('click', function () {
    mini.classList.toggle('mini-player--expanded');
  });
  var posterEl = mini.querySelector('[data-mini-poster]');
  var likeBtn = mini.querySelector('[data-mini-like]');
  var currentId = null;
  function setSong(s) {
    currentId = s.id;
    if (posterEl) posterEl.src = 'https://i.ytimg.com/vi/' + s.id + '/hqdefault.jpg';
  }
  if (likeBtn) likeBtn.addEventListener('click', function () {
    if (currentId) window.open('https://www.youtube.com/watch?v=' + currentId, '_blank', 'noopener');
  });

  var songs = null;
  var last = -1;
  var player = null;       // YT.Player when the API is up
  var fallbackFrame = null; // plain iframe otherwise
  var apiWanted = false;
  var playing = false;

  fetch(card.getAttribute('data-song-list'))
    .then(function (r) { return r.json(); })
    .then(function (list) {
      if (Array.isArray(list) && list.length) {
        songs = list;
        if (countEl) countEl.textContent = String(list.length);
      }
    })
    .catch(function () { /* button stays inert without the list */ });

  function pick() {
    var i;
    do { i = Math.floor(Math.random() * songs.length); } while (songs.length > 1 && i === last);
    last = i;
    return songs[i];
  }
  var btt = null;
  function show() {
    mini.hidden = false;
    document.body.classList.add('mini-open');
    btt = document.getElementById('back-to-top');
    if (btt) btt.style.display = 'none';
  }
  function setPlaying(on) {
    playing = on;
    pauseBtn.textContent = on ? '⏸' : '▶';
  }

  // --- YouTube IFrame API path ---
  window.__songPlayerReady = function () {
    player = new YT.Player(frameHost, {
      width: '100%', height: '100%',
      playerVars: { autoplay: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: function () { if (apiWanted) drawViaApi(); },
        onStateChange: function (e) {
          if (e.data === YT.PlayerState.ENDED) { draw(); }
          else if (e.data === YT.PlayerState.PLAYING) { setPlaying(true); }
          else if (e.data === YT.PlayerState.PAUSED) { setPlaying(false); }
        }
      }
    });
  };
  function drawViaApi() {
    var s = pick();
    nowEl.textContent = s.title; setSong(s);
    show();
    player.loadVideoById(s.id);
    setPlaying(true);
  }
  function ensureApi() {
    if (player) return true;
    if (!document.querySelector('script[data-yt-api]')) {
      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.setAttribute('data-yt-api', '');
      document.head.appendChild(tag);
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (prev) prev();
        window.__songPlayerReady();
      };
      // API blocked/slow: fall back after 5 s
      setTimeout(function () { if (!player && apiWanted) drawViaFallback(); }, 5000);
    }
    return false;
  }

  // --- Fallback: plain iframe + postMessage ---
  function drawViaFallback() {
    var s = pick();
    nowEl.textContent = s.title; setSong(s);
    show();
    if (!fallbackFrame) {
      fallbackFrame = document.createElement('iframe');
      fallbackFrame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
      fallbackFrame.setAttribute('allowfullscreen', '');
      fallbackFrame.setAttribute('title', 'Song player');
      fallbackFrame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
      frameHost.appendChild(fallbackFrame);
    }
    fallbackFrame.src = 'https://www.youtube-nocookie.com/embed/' + s.id + '?autoplay=1&rel=0&enablejsapi=1';
    setPlaying(true);
  }
  function cmd(func) {
    if (fallbackFrame && fallbackFrame.contentWindow) {
      try { fallbackFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: [] }), '*'); } catch (e) {}
    }
  }

  function draw() {
    if (!songs) return;
    if (player) { drawViaApi(); return; }
    if (fallbackFrame) { drawViaFallback(); return; }
    apiWanted = true;
    if (!ensureApi()) { /* API loading; onReady or the fallback timer draws */ }
  }

  goBtn.addEventListener('click', draw);
  nextBtn.addEventListener('click', draw);
  pauseBtn.addEventListener('click', function () {
    if (player) { if (playing) player.pauseVideo(); else player.playVideo(); }
    else if (fallbackFrame) { cmd(playing ? 'pauseVideo' : 'playVideo'); setPlaying(!playing); }
  });
  closeBtn.addEventListener('click', function () {
    if (player) player.stopVideo();
    if (fallbackFrame) { fallbackFrame.src = ''; }
    mini.hidden = true;
    mini.classList.remove('mini-player--expanded');
    document.body.classList.remove('mini-open');
    if (btt) { btt.style.display = ''; btt = null; }
    setPlaying(false);
  });
})();
