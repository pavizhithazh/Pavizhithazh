(() => {
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const DISMISS_KEY = "pavizhithazh-app-prompt-dismissed";
  let installPrompt = null;

  const clearDismissalOnFreshVisit = () => {
    try {
      const referrer = document.referrer;
      if (!referrer || new URL(referrer).origin !== window.location.origin) {
        sessionStorage.removeItem(DISMISS_KEY);
      }
    } catch (_) {}
  };

  const hidePrompt = (remember = false) => {
    const banner = document.getElementById("paviAppInstallBanner");
    if (banner) banner.remove();
    if (remember) {
      try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch (_) {}
    }
  };

  const showInstallHelp = () => {
    const message = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? "Safari-யில் பகிர் (Share) பொத்தானைத் தட்டி “Add to Home Screen” என்பதைத் தேர்ந்தெடுக்கவும்."
      : "உங்கள் உலாவியின் மெனுவைத் திறந்து “Install app” அல்லது “Add to Home screen” என்பதைத் தேர்ந்தெடுக்கவும்.";
    window.alert("பவிழிதழ் செயலியை நிறுவ\n\n" + message);
  };

  const addInstallBanner = () => {
    if (isStandalone() || document.getElementById("paviAppInstallBanner")) return;
    try { if (sessionStorage.getItem(DISMISS_KEY) === "1") return; } catch (_) {}

    const banner = document.createElement("aside");
    banner.id = "paviAppInstallBanner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "பவிழிதழ் செயலியை நிறுவுக");
    Object.assign(banner.style, {
      position: "fixed",
      left: "50%",
      bottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
      transform: "translateX(-50%)",
      width: "min(440px, calc(100vw - 24px))",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      border: "1px solid rgba(184,134,11,.45)",
      borderRadius: "16px",
      background: "#fffdf8",
      color: "#321b18",
      boxShadow: "0 5px 24px rgba(35,18,12,.18)",
      zIndex: "9997",
      fontFamily: "system-ui, sans-serif"
    });

    const logo = document.createElement("img");
    logo.src = "/images/pavizhithazh-pigeon-logo.png";
    logo.alt = "பவிழிதழ் புறா லோகோ";
    Object.assign(logo.style, {
      width: "42px", height: "42px", objectFit: "contain", flex: "0 0 42px",
      borderRadius: "9px"
    });

    const copy = document.createElement("div");
    Object.assign(copy.style, { minWidth: "0", flex: "1", lineHeight: "1.35" });
    const title = document.createElement("strong");
    title.textContent = "பவிழிதழ் செயலி";
    Object.assign(title.style, { display: "block", fontSize: "14px", color: "#6b1018" });
    const subtitle = document.createElement("span");
    subtitle.textContent = "மொபைலில் எளிதாக வாசிக்க நிறுவிக்கொள்ளுங்கள்";
    Object.assign(subtitle.style, { display: "block", fontSize: "11px", color: "#665b56", marginTop: "2px" });
    copy.append(title, subtitle);

    const install = document.createElement("button");
    install.type = "button";
    install.textContent = "நிறுவுக";
    Object.assign(install.style, {
      border: "0", borderRadius: "999px", padding: "9px 13px",
      background: "#6b1018", color: "#fff", fontSize: "12px",
      fontWeight: "700", whiteSpace: "nowrap", cursor: "pointer"
    });
    install.addEventListener("click", async () => {
      if (!installPrompt) {
        showInstallHelp();
        hidePrompt(true);
        return;
      }
      const promptEvent = installPrompt;
      installPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted") hidePrompt(true);
        else hidePrompt(true);
      } catch (_) {
        showInstallHelp();
        hidePrompt(true);
      }
    });

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "மூடு");
    Object.assign(close.style, {
      border: "0", background: "transparent", color: "#746762",
      fontSize: "22px", lineHeight: "1", padding: "2px 3px",
      cursor: "pointer", flex: "0 0 auto"
    });
    close.addEventListener("click", () => hidePrompt(true));

    banner.append(logo, copy, install, close);
    document.body.appendChild(banner);
  };

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    hidePrompt(true);
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" })
        .catch(error => console.warn("Pavizhithazh offline support:", error));
    });
  }

  clearDismissalOnFreshVisit();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addInstallBanner, { once: true });
  } else {
    addInstallBanner();
  }
})();
