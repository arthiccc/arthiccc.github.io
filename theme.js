// paper or gray, remembered
(function () {
  var root = document.documentElement;
  try { if (localStorage.theme === 'gray') root.classList.add('gray'); } catch (e) {}
  addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('theme');
    function label() { b.textContent = root.classList.contains('gray') ? 'paper' : 'gray'; }
    function change() {
      var gray = root.classList.toggle('gray');
      try { localStorage.theme = gray ? 'gray' : 'paper'; } catch (e) {}
      label();
    }
    b.onclick = function () { window.spread ? spread(b, change) : change(); };
    // a page kept by the back button may still have the old color
    addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      try { root.classList.toggle('gray', localStorage.theme === 'gray'); } catch (x) {}
      label();
    });
    label();
  });
})();
