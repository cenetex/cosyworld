export function isEmbedPath(pathname) {
  return /^\/embed(?:\/|$)/u.test(pathname);
}

export function isEmbedPage(href) {
  return isEmbedPath(new URL(href).pathname);
}
