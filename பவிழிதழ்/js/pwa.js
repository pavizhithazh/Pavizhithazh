(() => {
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  let installPrompt = null;
  const addInstallControl = () => {
    if (document.getElementById("paviInstallApp") || isStandalone()) return;
    const button = document.createElement("button");
    button.id = "paviInstallApp";
    button.type = "button";
    button.textContent = "＋ செயலியை நிறுவுக";
    button.setAttribute("aria-label", "பவிழிதழ் செயலியை நிறுவுக");
    Object.assign(button.style, {
      position: "fixed", right: "14px", bottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
      zIndex: "9998", border: "0", borderRadius: "999px", padding: "12px 17px",
      background: "#6b1018", color: "#fff", font: "600 14px sans-serif",
      boxShadow: "0 3px 14px rgba(0,0,0,.22)", cursor: "pointer", display: "none"
    });
    button.addEventListener("click", async () => {
      if (!installPrompt) {
        alert("Chrome உலாவியின் மெனுவைத் திறந்து “Install app” அல்லது “Add to Home screen” என்பதைத் தேர்ந்தெடுக்கவும்.");
        return;
      }
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      button.style.display = "none";
    });
    document.body.appendChild(button);
    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      installPrompt = event;
      button.style.display = "block";
    });
    window.addEventListener("appinstalled", () => {
      installPrompt = null;
      button.remove();
    });
  };
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js", {scope: "/"}).catch(error => console.warn("Pavizhithazh offline support:", error)));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addInstallControl);
  else addInstallControl();
})();