const PACK = "greek-drama";
const flag = (s, key) => s?.packs?.[PACK]?.flags?.[key] === true;
const marked = (record, id) => Boolean(record) && (id === undefined ? Object.keys(record).length > 0 : Object.hasOwn(record, id));
export const lawSeen = (s, id) => marked(s?.burialLaw?.seen, id) || (id === undefined && flag(s, "greek-burial-seen"));
export const lawJudged = (s, id) => marked(s?.burialLaw?.judged, id) ||
  (flag(s, "greek-antigone-taken") && (id === undefined || id === "greek-antigone"));
