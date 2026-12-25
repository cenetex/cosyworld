export function lastTap(stage) {
  const page = stage.ownerDocument;
  let tap = null;
  const keep = (event) => {
    tap = stage.contains(event.target) ? { event, revision: stage.dataset.presentedRevision } : null;
  };
  page.addEventListener("click", keep, true);
  return () => {
    page.removeEventListener("click", keep, true);
    return tap?.revision === stage.dataset.presentedRevision ? tap?.event : null;
  };
}
