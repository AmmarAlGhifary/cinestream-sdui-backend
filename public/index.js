// Fills the status block from the health check. If anything goes wrong, the page
// keeps saying "Status unavailable", as it does without JavaScript.
(function () {
  const element = (id) => document.getElementById(id);
  const message = element("status-message");
  const details = element("status-details");

  function show({ status, version, maintenance }) {
    if (typeof status !== "string" || typeof version !== "string" || typeof maintenance !== "boolean") {
      throw new Error("Unexpected health check response");
    }
    element("status-service").textContent = status === "ok" ? "Running" : status;
    element("status-version").textContent = version;
    element("status-maintenance").textContent = maintenance ? "On: screens, sign-in and favorites are unavailable" : "Off";
    details.hidden = false;
    message.hidden = true;
  }

  async function check() {
    message.textContent = "Checking status…";
    try {
      const response = await fetch("/api/index", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        throw new Error("Health check failed");
      }
      show(await response.json());
    } catch {
      message.textContent = "Status unavailable.";
    }
  }

  check();
})();
