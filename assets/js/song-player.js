// Random song corner player on the Listen hub (Joe, 2026-12-23;
// playlists, 2026-12-29). Two cards share the one corner player: the
// first draws from the full Soundtrack playlist on YouTube, the second
// from the 432 Hz playlist. The player reads the playlists themselves
// through the YouTube IFrame API, so a song joins the draw by being
// added to the playlist — nothing on the site needs updating. A press
// jumps to a random song in that card's playlist and the player keeps
// rolling through it shuffled; "Another one" skips at any time. If the
// API cannot load, it falls back to a plain playlist embed (which rolls
// on by itself, in playlist order).
(function () {
  var cards = document.querySelectorAll('[data-song-card]');
  if (!cards.length) return;
  var mini = document.querySelector('[data-mini]');
  var frameHost = mini.querySelector('[data-mini-frame]');
  var nowEl = mini.querySelector('[data-mini-now]');
  var pauseBtn = mini.querySelector('[data-mini-pause]');
  var nextBtn = mini.querySelector('[data-mini-next]');
  var closeBtn = mini.querySelector('[data-mini-close]');
  mini.querySelectorAll('[data-mini-expand]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      mini.classList.toggle('mini-player--expanded');
    });
  });
  var posterEl = mini.querySelector('[data-mini-poster]');
  function setSong(id, title) {
    if (posterEl && id) posterEl.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
    if (title) nowEl.textContent = title;
  }

  var player = null;       // YT.Player when the API is up
  var fallbackFrame = null; // plain iframe otherwise
  var activeList = null;   // playlist id loaded (or loading) right now
  var wantedList = null;   // playlist id asked for before the API was ready
  var pendingJump = false; // jump to a random song once the list is cued
  var playing = false;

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

  function jumpRandom() {
    var list = player.getPlaylist();
    if (list && list.length) {
      player.playVideoAt(Math.floor(Math.random() * list.length));
    }
  }

  // --- YouTube IFrame API path ---
  window.__songPlayerReady = function () {
    player = new YT.Player(frameHost, {
      width: '100%', height: '100%',
      playerVars: { autoplay: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: function () {
          if (wantedList) {
            activeList = wantedList;
            wantedList = null;
            pendingJump = true;
            player.cuePlaylist({ listType: 'playlist', list: activeList });
          }
        },
        onStateChange: function (e) {
          if (e.data === YT.PlayerState.CUED) {
            if (pendingJump) {
              pendingJump = false;
              player.setShuffle(true);
              player.setLoop(true);
              jumpRandom();
            }
          }
          else if (e.data === YT.PlayerState.PLAYING) {
            var d = player.getVideoData();
            if (d) setSong(d.video_id, d.title);
            setPlaying(true);
          }
          else if (e.data === YT.PlayerState.PAUSED) { setPlaying(false); }
          else if (e.data === YT.PlayerState.ENDED) { player.nextVideo(); }
        }
      }
    });
  };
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
      setTimeout(function () { if (!player && (wantedList || activeList)) drawViaFallback(wantedList || activeList); }, 5000);
    }
    return false;
  }

  // --- Fallback: plain playlist iframe + postMessage ---
  function drawViaFallback(listId) {
    show();
    if (!fallbackFrame) {
      fallbackFrame = document.createElement('iframe');
      fallbackFrame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
      fallbackFrame.setAttribute('allowfullscreen', '');
      fallbackFrame.setAttribute('title', 'Song player');
      fallbackFrame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
      frameHost.appendChild(fallbackFrame);
    }
    activeList = listId;
    nowEl.textContent = 'Soundtrack playlist';
    fallbackFrame.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=' + listId + '&autoplay=1&rel=0&enablejsapi=1';
    setPlaying(true);
  }
  function cmd(func) {
    if (fallbackFrame && fallbackFrame.contentWindow) {
      try { fallbackFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: [] }), '*'); } catch (e) {}
    }
  }

  function draw(listId) {
    if (!listId) return;
    show();
    if (fallbackFrame) { drawViaFallback(listId); return; }
    if (player) {
      if (listId !== activeList) {
        activeList = listId;
        pendingJump = true;
        player.cuePlaylist({ listType: 'playlist', list: listId });
      } else {
        jumpRandom();
      }
      return;
    }
    wantedList = listId;
    ensureApi();
  }

  cards.forEach(function (card) {
    var btn = card.querySelector('[data-song-go]');
    if (btn) btn.addEventListener('click', function () { draw(card.getAttribute('data-song-playlist')); });
  });
  nextBtn.addEventListener('click', function () {
    if (player) { player.nextVideo(); }
    else if (fallbackFrame) { cmd('nextVideo'); }
  });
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
