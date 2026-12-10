(() => {
  const measurementId = document.currentScript?.dataset.ga4Id;
  if (!measurementId || window.location.hostname !== "akitosite.com") return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());

  const googleTag = document.createElement("script");
  googleTag.async = true;
  googleTag.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(measurementId)}`;
  document.head.append(googleTag);

  function record(name, parameters) {
    window.gtag("event", name, { ...parameters, send_to: measurementId });
  }

  for (const link of document.querySelectorAll("[data-business-destination]")) {
    link.addEventListener("click", () => {
      record("business_link_click", {
        business_destination: link.dataset.businessDestination,
        entry_point: link.dataset.businessEntry,
      });
    });
  }

  document.getElementById("inquiry-email-link")?.addEventListener("click", () => {
    record("inquiry_intent", { contact_method: "email_link" });
  });

  document.getElementById("form")?.addEventListener("inquiry-draft-open", () => {
    record("inquiry_intent", { contact_method: "email_draft" });
  });
})();
