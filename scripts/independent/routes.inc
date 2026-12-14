export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const matched = path.match(/^\/api\/korean\/(availability|status|claim|checkout|portal|webhook|words)$/);
    if (!matched) return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    return onRequestPost({ request, env, params: { action: matched[1] } });
  }
};
