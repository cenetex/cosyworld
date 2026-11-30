export function creditGuardWord(s) {
  const decree = s.items?.["greek-decree"],
    guard = s.actors?.["greek-guard"];
  if (!decree || decree.holder === "greek-guard" || !guard?.trust) return;
  const traded = (s.log || []).findLast(
    (e) => e?.verb === "trade" && e.receiveId === "greek-decree",
  )?.actorId;
  const fed = traded ?? decree.holder;
  if (Object.hasOwn(guard.trust, fed))
    guard.trust[fed] = Math.max(1, guard.trust[fed]);
}
