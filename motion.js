// every click moves instead of cutting.
//   blog page to blog page: the link you clicked turns into the next page's title,
//     and this page's title turns into the link back
//   blog to srtplayer: the drawn player turns into the real one
//   other sites, the resume, email: the link lifts off the page, then opens
//   paper / gray: the new color spreads out from the button
// browsers that can't blend pages, or have motion turned off, get a short fade
(function () {
  var root = document.documentElement;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var blends = 'onpagereveal' in window && !still;
  var last = null;   // the link that was just clicked
  if (!blends) root.classList.add('fades');

  function path(u) { return new URL(u, location.href).pathname.replace(/index\.html$/, ''); }
  function isApp(u) { return path(u) === '/srtplayer/'; }
  function onScreen(el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  }

  /* page to page */
  function linkTo(url) {
    var all = [].filter.call(document.links, function (a) {
      return a.origin === location.origin && path(a.href) === path(url) && onScreen(a) && a.getClientRects().length === 1;
    });
    return all.indexOf(last) >= 0 ? last : all[0];
  }
  function name(el, n) { if (el && onScreen(el)) { el.style.viewTransitionName = n; el.setAttribute('data-moves', ''); } }
  function clear() {
    root.classList.remove('app');
    [].forEach.call(document.querySelectorAll('[data-moves]'), function (el) {
      el.style.viewTransitionName = ''; el.removeAttribute('data-moves');
    });
  }
  // both pages run this about each other, so the names meet in the middle
  function pair(other, titleName, linkName) {
    clear();
    if (isApp(other)) {
      root.classList.add('app');
      if (!document.querySelector('.vt-title')) name(linkTo(other), 'title');
      return;
    }
    name(document.querySelector('h1'), titleName);
    name(linkTo(other), linkName);
  }
  addEventListener('pageswap', function (e) {
    if (!e.viewTransition || !e.activation || !e.activation.entry.url) return;
    pair(e.activation.entry.url, 'leaving', 'arriving');
    e.viewTransition.finished.then(clear, clear);
  });
  addEventListener('pagereveal', function (e) {
    clear();
    var from = window.navigation && navigation.activation && navigation.activation.from;
    if (!e.viewTransition || !from || !from.url) return;
    pair(from.url, 'arriving', 'leaving');
    e.viewTransition.finished.then(clear, clear);
  });

  /* everything that leaves the blog */
  var lifted = null, timer;
  function putBack() {
    clearTimeout(timer);
    root.classList.remove('left');
    if (lifted) { lifted.remove(); lifted = null; }
  }
  function lift(a) {
    putBack();
    var r = a.getBoundingClientRect(), s = getComputedStyle(a), c = a.cloneNode(true);
    if (still || a.getClientRects().length !== 1) return;
    c.className += ' lifted';
    c.removeAttribute('href');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;font:' + s.font + ';word-spacing:' + s.wordSpacing + ';color:' + s.color + ';text-decoration:' + s.textDecoration;
    root.appendChild(lifted = c);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    last = a;
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    if (a.protocol === 'mailto:') {   // the page stays, so the link only hops
      if (!still && a.animate) a.animate([{ translate: '0 0' }, { translate: '0 -0.35em', rotate: '-3deg' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
      return;
    }
    if (!/^https?:$/.test(a.protocol)) return;
    var here = a.origin === location.origin;
    if (here && a.hash && path(a.href) === path(location.href)) return;
    var page = here && (/\.html$|^\/$/.test(a.pathname) || isApp(a.href));
    if (page && blends) return;
    e.preventDefault();
    if (!page) lift(a);
    root.classList.add('left');
    setTimeout(function () { location.href = a.href; }, page ? 200 : 280);
    timer = setTimeout(putBack, /\.pdf$/.test(a.pathname) ? 1500 : 5000);   // a phone may download it and stay here
  });
  addEventListener('pageshow', putBack);   // back button

  /* paper / gray. theme.js calls this */
  window.spread = function (button, change) {
    if (still || !document.startViewTransition) return change();
    var r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('spreading');
    var t = document.startViewTransition(change);
    t.ready.then(function () {
      root.animate({ clipPath: ['circle(0 at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 600, easing: 'cubic-bezier(0.3, 0, 0.1, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
    function done() { root.classList.remove('spreading'); }
    t.finished.then(done, done);
  };

  /* have every click ready before it happens */
  addEventListener('load', function () {
    var pages = [], files = [], sites = [];
    function add(list, x) { if (list.indexOf(x) < 0) list.push(x); }
    [].forEach.call(document.links, function (a) {
      if (!/^https?:$/.test(a.protocol)) return;
      var url = a.href.split('#')[0];
      if (a.origin !== location.origin) add(sites, a.origin);
      else if (path(url) === path(location.href)) return;
      else if (/\.html$|\/$/.test(a.pathname)) add(pages, url);
      else add(files, url);
    });
    function hint(rel, href) {
      var l = document.createElement('link');
      l.rel = rel; l.href = href;
      document.head.appendChild(l);
    }
    var saving = navigator.connection && navigator.connection.saveData;
    function get(url) { fetch(url, { priority: 'low' }).catch(function () {}); }
    if (!saving) {
      if (HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
        var s = document.createElement('script');
        s.type = 'speculationrules';
        s.textContent = JSON.stringify({ prefetch: [{ urls: pages, eagerness: 'immediate' }] });
        document.head.appendChild(s);
      } else pages.forEach(get);
      files.forEach(get);   // the resume
    }
    // other sites: look up the address now, connect when the link is pointed at or touched
    sites.forEach(function (o) { hint('dns-prefetch', o); });
    var warm = [];
    function connect(e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || sites.indexOf(a.origin) < 0 || warm.indexOf(a.origin) >= 0) return;
      warm.push(a.origin); hint('preconnect', a.origin);
    }
    document.addEventListener('pointerover', connect);
    document.addEventListener('pointerdown', connect);
  });
})();
