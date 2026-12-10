(() => {
  const measurementId = document.currentScript?.dataset.ga4Id;
  if (!measurementId) return;

  function record(name, parameters) {
    if (typeof window.gtag === "function") {
      window.gtag("event", name, { ...parameters, send_to: measurementId });
    }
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
