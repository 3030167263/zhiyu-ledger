// Presentation only: no storage, native overlay, database or artificial delay.
(() => {
  const shell = document.getElementById('startup-welcome');
  const error = document.getElementById('startup-error');
  function fail() {
    if (!shell?.isConnected || !error) return;
    error.hidden = false;
    shell.setAttribute('aria-busy', 'false');
  }
  document.getElementById('startup-retry')?.addEventListener('click', () => location.reload());
  window.addEventListener('error', event => {
    if (event.error || event.target instanceof HTMLScriptElement) fail();
  }, true);
  window.addEventListener('unhandledrejection', fail);
  // A timeout exposes retry; it never delays successful startup or changes data.
  const watchdog = setTimeout(fail, 30000);
  window.addEventListener('startup-handoff', () => clearTimeout(watchdog), { once:true });
  requestAnimationFrame(() => performance.mark('welcome-html-first-frame'));
})();
