// paper or gray, remembered
(function () {
  var root = document.documentElement;
  try { if (localStorage.theme === 'gray') root.className = 'gray'; } catch (e) {}
  addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('theme');
    function label() { b.textContent = root.className ? 'paper' : 'gray'; }
    b.onclick = function () {
      root.className = root.className ? '' : 'gray';
      try { localStorage.theme = root.className || 'paper'; } catch (e) {}
      label();
    };
    label();
  });
})();
