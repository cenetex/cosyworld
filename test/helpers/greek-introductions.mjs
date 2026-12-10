// Play the three new requests using their ordinary sources and travel cards.
export function completeIntroduction(t, stem) {
  switch (stem) {
    case "greek-story-aristophanes-assemblywomen":
      return t.move("well").take("water-jar")
        .move("piraeus").give("water-jar", "quay-host").take("bread")
        .move("assembly").give("bread", `${stem}-first`);
    case "greek-story-aeschylus-seven-thebes":
      return t.move("heracles-altar").take("ember-pot").move("seven-gates").drop("ember-pot");
    case "greek-story-euripides-heracles":
      return t.move("cithaeron-shrine").take("wool-fillets")
        .move("heracles-altar").give("wool-fillets", `${stem}-first`);
    default:
      return t;
  }
}
