// Fills the status block from the health check and repeats it while the page is
// visible. If anything goes wrong, the page says "Status unavailable", as it does
// without JavaScript.
(function () {
  const INTERVAL_MS = 45000;
  const HISTORY = 30;
  const element = (id) => document.getElementById(id);
  const message = element("status-message");
  const latencies = [];
  let checkedAt = 0;
  let checking = false;
  let timer;

  // The pill is in a live region, so unchanged text is not written again.
  function announce(state, text) {
    message.className = `pill ${state}`;
    if (message.textContent !== text) {
      message.textContent = text;
    }
  }

  function showOptional(name, value) {
    element(`status-${name}`).textContent = value;
    element(`status-${name}-card`).hidden = !value;
  }

  // x-vercel-id is "edge::function::request-id"; the request id is left out.
  function regions(id) {
    return (id || "").split("::").slice(0, -1).filter((part) => /^[a-z]{3}\d$/.test(part)).join(" → ");
  }

  function drawTrend() {
    element("status-trend").hidden = latencies.length < 2;
    if (latencies.length < 2) {
      return;
    }
    const highest = Math.max(...latencies, 1);
    element("status-trend-peak").textContent = `${highest} ms`;
    const points = latencies.map((ms, i) => {
      const x = (i / (latencies.length - 1)) * 100;
      return `${x.toFixed(1)},${(22 - (ms / highest) * 20).toFixed(1)}`;
    });
    element("status-trend-line").setAttribute("points", points.join(" "));
  }

  function show({ status, version, environment, maintenance }, vercelId, elapsed) {
    if (status !== "ok" || typeof version !== "string" || typeof maintenance !== "boolean") {
      throw new Error("Unexpected health check response");
    }
    announce(maintenance ? "is-warn" : "is-ok", maintenance ? "Maintenance" : "Operational");
    element("status-note").hidden = !maintenance;
    element("status-version").textContent = version;
    element("status-latency").textContent = `${elapsed} ms`;
    showOptional("environment", typeof environment === "string" ? environment : "");
    showOptional("region", regions(vercelId));
    latencies.push(elapsed);
    latencies.splice(0, latencies.length - HISTORY);
    drawTrend();
    element("status-details").hidden = false;
  }

  function showUnavailable() {
    announce("is-down", "Status unavailable.");
    element("status-note").hidden = true;
    element("status-details").hidden = true;
  }

  async function check() {
    checking = true;
    const started = performance.now();
    try {
      const response = await fetch("/api/index", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      const elapsed = Math.round(performance.now() - started);
      if (!response.ok) {
        throw new Error("Health check failed");
      }
      show(await response.json(), response.headers.get("x-vercel-id"), elapsed);
    } catch {
      showUnavailable();
    }
    checking = false;
    checkedAt = Date.now();
    element("status-checked").textContent = `Last checked ${new Date().toLocaleTimeString()}`;
    element("status-checked").hidden = false;
    schedule();
  }

  function schedule() {
    clearTimeout(timer);
    if (document.visibilityState === "visible" && !checking) {
      timer = setTimeout(check, Math.max(0, checkedAt + INTERVAL_MS - Date.now()));
    }
  }

  document.addEventListener("visibilitychange", schedule);
  message.textContent = "Checking status…";
  check();
})();
