(() => {
  const { ga4Id: measurementId, gameEntry } = document.currentScript?.dataset || {};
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

  if (gameEntry) {
    for (const link of document.querySelectorAll("[data-game-id]")) {
      link.addEventListener("click", () => {
        record("game_open_click", { game_id: link.dataset.gameId, entry_point: gameEntry });
      });
    }
    document.querySelector("[data-game-guide]")?.addEventListener("click", () => {
      record("game_guide_click", { entry_point: gameEntry });
    });
  }

  document.getElementById("inquiry-email-link")?.addEventListener("click", () => {
    record("inquiry_intent", { contact_method: "email_link" });
  });

  document.getElementById("form")?.addEventListener("inquiry-draft-open", () => {
    record("inquiry_intent", { contact_method: "email_draft" });
  });

  const calculator = document.getElementById("calculator");
  if (calculator) {
    calculator.addEventListener("drink-cost-calculated", event => {
      record("service_use", { service_id: "drink_cost", mode: event.detail === "compare" ? "compare" : "single" });
    });
    document.querySelector('[data-share="x"]')?.addEventListener("click", () => {
      record("share_click", { service_id: "drink_cost", method: "x", content_type: "tool", item_id: "drink_cost" });
    });
  }

  document.getElementById("conversation-tool")?.addEventListener("conversation-topic-drawn", event => {
    if (["first_meeting", "friends", "gathering"].includes(event.detail)) {
      record("service_use", { service_id: "conversation_topics", mode: event.detail });
    }
  });

  for (const link of document.querySelectorAll("[data-topic-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "conversation_topics", method: link.dataset.topicShare });
    });
  }
})();
