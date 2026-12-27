(() => {
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  let installPrompt = null;

  const isHomePage = (() => {
    const path = window.location.pathname.replace(/\/$/, "") || "/";
    return path === "/" || path.endsWith("/index.html");
  })();

  const showInstallHelp = () => {
    const message = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? "Safari-யில் கீழே உள்ள பகிர் (Share) பொத்தானைத் தட்டி “Add to Home Screen” என்பதைத் தேர்ந்தெடுக்கவும்."
      : "உலாவியின் மெனுவைத் திறந்து “Install app” அல்லது “Add to Home screen” என்பதைத் தேர்ந்தெடுக்கவும்.";
    window.alert("பவிழிதழ் செயலியை நிறுவ\n\n" + message);
  };

  const installApp = async () => {
    if (isStandalone()) return;
    if (!installPrompt) {
      showInstallHelp();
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
  };

  const addAppFooterLink = () => {
    if (isStandalone() || document.getElementById("paviAppFooterLink")) return;
    const footer = document.querySelector("footer");
    if (!footer) return;

    if (isHomePage) {
      const feature = document.createElement("div");
      feature.id = "paviAppFooterFeature";
      Object.assign(feature.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "12px",
        flexWrap: "wrap",
        maxWidth: "720px",
        margin: "18px auto",
        padding: "14px 18px",
        border: "1px solid #b8860b",
        borderRadius: "12px",
        background: "#fffdf8",
        color: "#6b1018",
        textAlign: "center"
      });

      const logo = document.createElement("img");
      logo.src = "/images/pavizhithazh-pigeon-logo.png";
      logo.alt = "பவிழிதழ் செயலி";
      Object.assign(logo.style, { width: "42px", height: "42px", objectFit: "contain" });

      const label = document.createElement("span");
      label.textContent = "பவிழிதழ் செயலியை உங்கள் சாதனத்தில் நிறுவி எளிதாக வாசியுங்கள்.";
      Object.assign(label.style, { fontSize: "13px", fontWeight: "600" });

      const button = document.createElement("button");
      button.id = "paviAppFooterLink";
      button.type = "button";
      button.textContent = "＋ செயலியை நிறுவுக";
      Object.assign(button.style, {
        border: "1px solid #b8860b",
        borderRadius: "999px",
        padding: "8px 14px",
        background: "#6b1018",
        color: "#fffdf8",
        fontSize: "13px",
        fontWeight: "700",
        cursor: "pointer"
      });
      button.addEventListener("click", installApp);

      feature.append(logo, label, button);
      footer.insertBefore(feature, footer.firstChild);
      return;
    }

    let links = footer.querySelector(".footer-links");
    if (!links) {
      links = document.createElement("div");
      links.className = "footer-links";
      footer.insertBefore(links, footer.firstChild);
    }

    const link = document.createElement("a");
    link.id = "paviAppFooterLink";
    link.href = "#install-pavizhithazh-app";
    link.setAttribute("aria-label", "பவிழிதழ் செயலியை நிறுவுக");
    link.title = "பவிழிதழ் செயலியை நிறுவுக";
    Object.assign(link.style, {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px"
    });

    const logo = document.createElement("img");
    logo.src = "/images/pavizhithazh-pigeon-logo.png";
    logo.alt = "";
    Object.assign(logo.style, { width: "22px", height: "22px", objectFit: "contain", verticalAlign: "middle" });

    const text = document.createElement("span");
    text.textContent = "செயலியை நிறுவுக";
    link.append(logo, text);
    link.addEventListener("click", event => {
      event.preventDefault();
      installApp();
    });
    links.appendChild(link);
  };

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    const feature = document.getElementById("paviAppFooterFeature");
    if (feature) feature.remove();
    const link = document.getElementById("paviAppFooterLink");
    if (link) link.remove();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(registration => registration.update())
        .catch(error => console.warn("Pavizhithazh offline support:", error));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addAppFooterLink, { once: true });
  } else {
    addAppFooterLink();
  }
})();
