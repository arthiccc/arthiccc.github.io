// every click moves instead of cutting.
//   blog page to blog page: the link you clicked turns into the next page's title,
//     and this page's title turns into the link back
//   blog to srtplayer: the drawn player turns into the real one
//   other sites, the resume, email: the link hops, and opens in a new tab so the blog stays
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
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== 'hidden';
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

  /* clicks */
  function isPage(a) { return a.origin === location.origin && (/\.html$|^\/$/.test(a.pathname) || isApp(a.href)); }
  addEventListener('DOMContentLoaded', function () {
    [].forEach.call(document.links, function (a) {
      if (/^https?:$/.test(a.protocol) && !isPage(a)) { a.target = '_blank'; a.rel = 'noopener'; }
    });
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    last = a;
    if (!isPage(a)) {   // this page stays open, so the link only hops
      if (!still && a.animate) a.animate([{ translate: '0 0' }, { translate: '0 -0.35em', rotate: '-3deg' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
      return;
    }
    if (blends || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (a.hash && path(a.href) === path(location.href)) return;
    e.preventDefault();
    root.classList.add('left');
    setTimeout(function () { location.href = a.href; }, 200);
  });
  addEventListener('pageshow', function () { root.classList.remove('left'); });   // back button

  /* "posts" at the top of a page drops down every post. the list is read from posts.html, so that's the only place to add one */
  addEventListener('DOMContentLoaded', function () {
    var box = document.querySelector('.posts');
    if (!box) return;
    var link = box.querySelector('a'), warmed = false;
    fetch(link.href).then(function (r) { if (!r.ok) throw r; return r.text(); }).then(function (html) {
      var from = new DOMParser().parseFromString(html, 'text/html'), list = document.createElement('div');
      list.className = 'list';
      [].forEach.call(from.querySelectorAll('h2'), function (h) {
        var group = document.createElement('div');
        group.append(document.importNode(h, true), document.importNode(h.nextElementSibling, true));
        list.append(group);
      });
      [].forEach.call(list.querySelectorAll('a'), function (a) {
        if (path(a.href) === path(location.href)) { a.removeAttribute('href'); a.setAttribute('aria-current', 'page'); }
      });
      box.append(list);
      function warm() {   // get the posts ready once the list is opened
        if (warmed || (navigator.connection && navigator.connection.saveData)) return;
        warmed = true;
        [].forEach.call(list.querySelectorAll('a[href]'), function (a) {
          var l = document.createElement('link');
          l.rel = 'prefetch'; l.href = a.href;
          document.head.append(l);
        });
      }
      function open(yes) { box.classList.toggle('open', yes); link.setAttribute('aria-expanded', yes); if (yes) warm(); }
      open(false);
      box.addEventListener('pointerenter', warm);
      box.addEventListener('focusin', warm);
      link.addEventListener('click', function (e) {   // no hover on a phone, so a tap opens it
        if (!matchMedia('(hover: none)').matches) return;
        e.preventDefault(); open(!box.classList.contains('open'));
      });
      document.addEventListener('click', function (e) { if (!box.contains(e.target)) open(false); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { open(false); if (box.contains(document.activeElement)) document.activeElement.blur(); }
      });
      addEventListener('pageshow', function (e) { if (e.persisted) open(false); });
    }).catch(function () {});   // still a plain link to the posts page
  });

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
