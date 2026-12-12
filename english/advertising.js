(async () => {
  if(location.origin !== "https://akitosite.com") return;

  const stored = englishMembership.read();
  const member = await englishMembership.refresh();
  // Give an existing member the benefit of their cached status during an outage.
  if(englishMembership.active(member) || (stored.active && member.checkedAt === stored.checkedAt)) return;

  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7692472736078099";
  document.head.append(script);
})();
