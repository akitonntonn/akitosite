export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if(path==="/api/plans/webhook")return billingEvent(request,env);
    const purchase=path.match(/^\/api\/plans\/(availability|checkout|claim|status|portal|cancel)$/);
    if(purchase){
      if(request.method!=="POST")return sendPlan({error:"method"},405);
      return plansAPI(request,env,purchase[1]);
    }
    // Keep verification of prior subscriptions but retire the shared checkout.
    if(path==="/api/korean/checkout"||path==="/api/korean/availability")return sendPlan({plans:{month:false,year:false}},410);
    const matched = path.match(/^\/api\/korean\/(availability|status|claim|checkout|portal|webhook|words)$/);
    if (!matched) return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    return onRequestPost({ request, env, params: { action: matched[1] } });
  }
};
