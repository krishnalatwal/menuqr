/** Wakes the Render free-tier backend before the suite runs.
 *
 * The backend sleeps after inactivity, so the first request can take
 * 30-60s while it spins up. Poll /health until it answers (or give up
 * after ~150s with a clear error) so the tests themselves start warm.
 */
const { apiURL } = require("./helpers/config");

module.exports = async function globalSetup() {
  const deadline = Date.now() + 150_000;
  let lastError = "";
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const res = await fetch(`${apiURL}/health`);
      if (res.ok) {
        console.log(`[global-setup] backend awake: ${apiURL}`);
        return;
      }
      lastError = `HTTP ${res.status}`;
    } catch (e) {
      lastError = e.message;
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Backend did not wake up at ${apiURL}/health within 150s (last error: ${lastError}). ` +
          "Check the Render service is live, then re-run.",
      );
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
};
