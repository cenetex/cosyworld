// Keep hyphenated names together when they fit on one line.
export function setCardLabel(el, name = "") {
  el.replaceChildren(
    ...String(name)
      .split(/(\s+)/u)
      .map((part) =>
        /\S[-‐–—]\S/u.test(part)
          ? Object.assign(document.createElement("span"), {
              className: "label-word",
              textContent: part,
            })
          : part,
      ),
  );
  return el;
}
