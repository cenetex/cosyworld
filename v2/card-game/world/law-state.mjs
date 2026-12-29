const PACK = "greek-drama";
const flag = (s, key) => s?.packs?.[PACK]?.flags?.[key] === true;
export const LEGACY_CASE = { dead: "greek-polynices-shade", place: "greek-polynices-hollow", realm: "greek-creons-thebes" };
export const lawCases = (s) => {
  const law = s?.burialLaw;
  if (!law) return [];
  return Array.isArray(law.cases) ? law.cases : [{ ...LEGACY_CASE, ...law }];
};
const marked = (record, id) => Boolean(record) && (id === undefined ? Object.keys(record).length > 0 : Object.hasOwn(record, id));
export const lawSeen = (s, id) => lawCases(s).some((c) => marked(c.seen, id)) || (id === undefined && flag(s, "greek-burial-seen"));
export const judgedIn = (s, id) => lawCases(s).filter((c) => marked(c.judged, id)).map((c) => c.realm);
export const lawJudged = (s, id) => lawCases(s).some((c) => marked(c.judged, id)) ||
  (flag(s, "greek-antigone-taken") && (id === undefined || id === "greek-antigone"));
