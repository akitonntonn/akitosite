// 旧URL（akitosite.pages.dev）で開かれたら、独自ドメイン akitosite.com へ転送する。
// 検索エンジンの評価を1つのURLにまとめるため。API（/api/）とブランチのプレビューURL（*.akitosite.pages.dev）は転送しない。
const OLD_HOST = "akitosite.pages.dev";
const NEW_ORIGIN = "https://akitosite.com";

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === OLD_HOST && !url.pathname.startsWith("/api/")) {
    return Response.redirect(NEW_ORIGIN + url.pathname + url.search + url.hash, 301);
  }
  return next();
}
