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
    for (const link of document.querySelectorAll("[data-game-guide]")) {
      link.addEventListener("click", () => {
        const guideId = link.dataset.gameGuide;
        const parameters = { entry_point: gameEntry };
        if (guideId) parameters.guide_id = guideId;
        record("game_guide_click", parameters);
      });
    }
  }

  document.getElementById("site-cost")?.addEventListener("website-cost-calculated", event => {
    if (["light", "standard", "premium"].includes(event.detail)) {
      record("service_use", { service_id: "website_cost", recommended_plan: event.detail });
    }
  });
  document.getElementById("cost-plans")?.addEventListener("click", event => {
    const plan = event.target.closest("a[data-cost-plan]")?.dataset.costPlan;
    if (["light", "standard", "premium"].includes(plan)) {
      record("business_link_click", { business_destination: "web", entry_point: "website_cost_result", plan });
    }
  });

  document.getElementById("tax-saving")?.addEventListener("tax-saving-calculated", event => {
    if (["employee", "freelance"].includes(event.detail)) {
      record("service_use", { service_id: "tax_saving", work_style: event.detail });
    }
  });

  document.getElementById("income-walls")?.addEventListener("income-walls-checked", event => {
    if (["self", "child", "spouse"].includes(event.detail)) record("service_use", { service_id: "income_walls", dependent_role: event.detail });
  });
  document.getElementById("take-home")?.addEventListener("take-home-calculated", () => {
    record("service_use", { service_id: "take_home" });
  });
  document.getElementById("tax-return-check")?.addEventListener("tax-return-checked", event => {
    if (["required", "refund", "none"].includes(event.detail)) record("service_use", { service_id: "tax_return_check", result: event.detail });
  });

  document.getElementById("game-plan")?.addEventListener("game-plan-generated", event => {
    const { group, minutes } = event.detail || {};
    if (["two", "three_to_four"].includes(group) && [5, 10, 20].includes(minutes)) {
      record("game_plan_generate", { participant_group: group, duration_minutes: minutes });
    }
  });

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

  document.getElementById("split-bill")?.addEventListener("split-bill-calculated", event => {
    if (["equal", "drinks_separate"].includes(event.detail)) {
      record("service_use", { service_id: "split_bill", mode: event.detail });
    }
  });
  for (const link of document.querySelectorAll("[data-bill-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "split_bill", method: link.dataset.billShare });
    });
  }

  document.getElementById("chinchiro-role-check")?.addEventListener("chinchiro-role-checked", () => {
    record("service_use", { service_id: "chinchiro_role_check" });
  });
  document.querySelector("[data-chinchiro-share]")?.addEventListener("click", () => {
    record("share_click", { service_id: "chinchiro_role_check", method: "x" });
  });

  document.getElementById("team-split")?.addEventListener("teams-generated", event => {
    if (["numbers", "names"].includes(event.detail)) {
      record("service_use", { service_id: "team_split", mode: event.detail });
    }
  });
  for (const link of document.querySelectorAll("[data-team-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "team_split", method: link.dataset.teamShare });
    });
  }

  document.getElementById("party-budget")?.addEventListener("party-budget-calculated", event => {
    if (["base", "absence"].includes(event.detail)) {
      record("service_use", { service_id: "party_budget", mode: event.detail });
    }
  });
  document.getElementById("budget-options")?.addEventListener("click", event => {
    if (event.target.closest?.("[data-budget-handoff]")) {
      record("tool_handoff", { service_id: "party_budget", destination: "split_bill" });
    }
  });
  for (const link of document.querySelectorAll("[data-host-step]")) {
    link.addEventListener("click", () => {
      record("host_guide_click", { step: link.dataset.hostStep, destination: link.dataset.hostTool });
    });
  }
  for (const link of document.querySelectorAll("[data-budget-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "party_budget", method: link.dataset.budgetShare });
    });
  }

  document.getElementById("life-cost-app")?.addEventListener("life-cost-calculated", event => {
    if (["hourly", "monthly"].includes(event.detail)) {
      record("service_use", { service_id: "life_cost", mode: event.detail });
    }
  });
  for (const link of document.querySelectorAll("[data-life-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "life_cost", method: link.dataset.lifeShare });
    });
  }

  document.getElementById("worth-buying-app")?.addEventListener("worth-buying-calculated", event => {
    if (["hourly", "monthly"].includes(event.detail)) {
      record("service_use", { service_id: "worth_buying", mode: event.detail });
    }
  });
  for (const link of document.querySelectorAll("[data-wb-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "worth_buying", method: link.dataset.wbShare });
    });
  }

  document.getElementById("commute-app")?.addEventListener("commute-cost-calculated", event => {
    if (["hourly", "monthly"].includes(event.detail)) {
      record("service_use", { service_id: "commute_cost", mode: event.detail });
    }
  });
  for (const link of document.querySelectorAll("[data-cm-share]")) {
    link.addEventListener("click", () => {
      record("share_click", { service_id: "commute_cost", method: link.dataset.cmShare });
    });
  }
  const calculators = [
    { id: "screen-time-app", service: "screen-time", share: "st", modes: ["standard"] },
    { id: "cook-app", service: "cook-vs-out", share: "cv", modes: ["hourly", "monthly"] },
    { id: "freelance-app", service: "freelance-rate", share: "fr", modes: ["standard"] },
  ];
  for (const { id, service, share, modes } of calculators) {
    const serviceId = service.replaceAll("-", "_");
    const calculator = document.getElementById(id);
    calculator?.addEventListener(`${service}-calculated`, event => {
      if (modes.includes(event.detail)) {
        record("service_use", { service_id: serviceId, mode: event.detail });
      }
    });
    for (const link of calculator?.querySelectorAll(`[data-${share}-share]`) ?? []) {
      link.addEventListener("click", () => {
        record("share_click", { service_id: serviceId, method: link.getAttribute(`data-${share}-share`) });
      });
    }
  }
})();
