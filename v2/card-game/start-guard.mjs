{
  const KEY = "cosyworld.start-guard";
  const started = () => document.documentElement.dataset.starting === "true";
  setTimeout(() => {
    try {
      const tries = Number(sessionStorage.getItem(KEY)) || 0;
      if (started()) return sessionStorage.removeItem(KEY);
      if (tries >= 3) return;
      sessionStorage.setItem(KEY, String(tries + 1));
    } catch {
      return;
    }
    location.reload();
  }, 15_000);
}
