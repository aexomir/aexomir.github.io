// aexomir.me — the little behaviour the pages need. No dependencies.
(function () {
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Project filters: a short crossfade instead of rows popping in and out.
  // Updates can run out of order when clicks overlap, so each one applies the latest choice, not its own.
  var wanted = null;
  var apply = function () {
    document.querySelectorAll('[data-filter]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === wanted)); });
    document.querySelectorAll('.proj').forEach(function (row) {
      row.hidden = wanted.dataset.filter !== 'All' && row.dataset.type !== wanted.dataset.filter;
    });
  };
  document.querySelectorAll('[data-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      wanted = b;
      if (!document.startViewTransition || reduce.matches) return apply();
      root.classList.add('vt-soft');
      var t = document.startViewTransition(apply);
      t.ready.catch(function () {}); // a quick second click skips the first transition; that's fine, not an error
      t.finished.finally(function () { root.classList.remove('vt-soft'); });
    });
  });

  // "← Projects" goes back in history when the previous entry in this tab is the list, so its scroll position comes back too.
  // Without the Navigation API we can't see the previous entry, so it stays a plain link.
  var back = document.querySelector('[data-back]');
  if (back && window.navigation && navigation.currentEntry) back.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var prev = navigation.entries()[navigation.currentEntry.index - 1];
    if (prev && prev.url === back.href) { e.preventDefault(); history.back(); }
  });
})();
