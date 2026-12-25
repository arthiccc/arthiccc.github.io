// for browsers that can't blend two pages together, or have motion turned off:
// fade this page out, then let srtplayer fade in
(function () {
  var blends = 'onpagereveal' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (blends) return;
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href$="/srtplayer/"]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    [].forEach.call(document.body.children, function (el) { el.style.transition = 'opacity 0.2s'; el.style.opacity = 0; });
    setTimeout(function () { location.href = a.href; }, 200);
  });
  // coming back with the back button
  addEventListener('pageshow', function () {
    [].forEach.call(document.body.children, function (el) { el.style.opacity = ''; });
  });
})();
