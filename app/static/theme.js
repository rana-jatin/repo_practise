/* Applies the saved colour theme before first paint (loaded in <head>, no inline scripts under the CSP). */
(function () {
  var t = 'dark';
  try { t = localStorage.getItem('rp.theme') === 'light' ? 'light' : 'dark'; } catch (e) { /* storage blocked */ }
  document.documentElement.setAttribute('data-theme', t);
}());
