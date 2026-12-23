// Hub list filter: instant title filter for compact hub rows.
// Rows carry data-hub-search; groups are <details class="hub-group">.
(function () {
  document.querySelectorAll('[data-hub-filter]').forEach(function (wrap) {
    var input = wrap.querySelector('input');
    var clear = wrap.querySelector('button');
    var scope = wrap.closest('[data-hub-list]') || document;
    var rows = Array.prototype.slice.call(scope.querySelectorAll('[data-hub-search]'));
    var groups = Array.prototype.slice.call(scope.querySelectorAll('details.hub-group'));
    var noMatches = scope.querySelector('.hub-no-matches');
    var wasOpen = groups.map(function (g) { return g.open; });
    function apply() {
      var q = input.value.trim().toLowerCase();
      var terms = q.split(/\s+/).filter(Boolean);
      var visible = 0;
      rows.forEach(function (row) {
        var hay = row.getAttribute('data-hub-search') || '';
        var show = terms.every(function (t) { return hay.indexOf(t) !== -1; });
        row.style.display = show ? '' : 'none';
        if (show) visible++;
      });
      groups.forEach(function (g, i) {
        var any = Array.prototype.some.call(g.querySelectorAll('[data-hub-search]'), function (r) { return r.style.display !== 'none'; });
        g.style.display = any ? '' : 'none';
        g.open = q ? true : wasOpen[i];
      });
      if (noMatches) noMatches.hidden = visible !== 0;
      if (clear) clear.hidden = !q;
    }
    input.addEventListener('input', apply);
    if (clear) clear.addEventListener('click', function () { input.value = ''; apply(); input.focus(); });
  });
})();
