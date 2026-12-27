(() => {
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  // Dismissal lasts only until this page is refreshed.
  let dismissedThisPage = false;
  let installPrompt = null;

  const currentPath = window.location.pathname.replace(/\\/$/, "") || "/";
  const isHomePage = currentPath === "/" || currentPath.endsWith("/index.html");

  const hideInstallOption = () => {
    dismissedThisPage = true;
    const option = document.getElementById("paviAppInstallOption");
    if (option) option.remove();
  };

  const showInstallHelp = () => {
    const message = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? "Safari-யில் பகிர் (Share) பொத்தானைத் தட்டி “Add to Home Screen” என்பதைத் தேர்ந்தெடுக்கவும்."
      : "உங்கள் உலாவியின் மெனுவைத் திறந்து “Install app” அல்லது “Add to Home screen” என்பதைத் தேர்ந்தெடுக்கவும்.";
    window.alert("பவிழிதழ் செயலியை நிறுவ\n\n" + message);
  };

  const addInstallOption = () => {
    if (isStandalone() || dismissedThisPage || document.getElementById("paviAppInstallOption")) return;
    if (!isHomePage) return;

    const header = document.querySelector("header .header-top");
    if (!header) return;

    const option = document.createElement("div");
    option.id = "paviAppInstallOption";
    option.setAttribute("role", "group");
    option.setAttribute("aria-label", "பவிழிதழ் செயலியை நிறுவுக");
    Object.assign(option.style, {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      margin: "6px 8px 6px auto",
      flex: "0 0 auto",
      fontFamily: "system-ui, sans-serif"
    });

    const install = document.createElement("button");
    install.type = "button";
    install.textContent = "＋ செயலியை நிறுவுக";
    Object.assign(install.style, {
      border: "1px solid #b8860b",
      borderRadius: "999px",
      padding: "6px 10px",
      background: "#fffdf8",
      color: "#6b1018",
      fontSize: "12px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      cursor: "pointer"
    });

    install.addEventListener("click", async () => {
      if (!installPrompt) {
        showInstallHelp();
        hideInstallOption();
        return;
      }
      const promptEvent = installPrompt;
      installPrompt = null;
      try {
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } catch (_) {
        showInstallHelp();
      }
      hideInstallOption();
    });

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "செயலி நிறுவல் இணைப்பை மறை");
    Object.assign(close.style, {
      border: "0",
      background: "transparent",
      color: "#746762",
      fontSize: "18px",
      lineHeight: "1",
      padding: "2px 3px",
      cursor: "pointer"
    });
    close.addEventListener("click", hideInstallOption);

    option.append(install, close);
    header.appendChild(option);
  };

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    hideInstallOption();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then(registration => registration.update())
        .catch(error => console.warn("Pavizhithazh offline support:", error));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addInstallOption, { once: true });
  } else {
    addInstallOption();
  }
})();
