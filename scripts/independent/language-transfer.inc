(() => {
  const site = document.currentScript.dataset.site;
  const pages = "https://akt-" + site + ".pages.dev";
  const legacy = "https://akitosite.com";
  const from = location.hash === "#pages" ? pages : legacy;
  const source = window.opener;
  const state = document.querySelector("#status");
  const accept = document.querySelector("#accept");
  const keys = { "haru10-v1": "韓国語", "ten-a-day-english-v1": "英語" };
  const target = "https://aktlanguages.com";
  // Older transfer tabs on akitosite.com still target the original Pages URL.
  const legacyTab = location.origin === pages && from === legacy;
  if (!source || (location.origin !== target && !legacyTab)) return;
  if (from === pages) document.querySelector("#back").href = pages + "/move/";
