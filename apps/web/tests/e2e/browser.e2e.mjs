import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "../..");
const repoRoot = path.resolve(webRoot, "../..");
const apiEntry = path.join(repoRoot, "apps/api/dist/index.js");

const CHROME_PATH =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const API_PORT = 3101;
const WEB_PORT = 3100;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;

async function waitForHttp(url, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startProcess(cmd, args, cwd, env) {
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let logs = "";
  child.stdout.on("data", (chunk) => {
    logs += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    logs += chunk.toString();
  });

  return {
    child,
    getLogs: () => logs,
    stop: async () => {
      if (child.killed || child.exitCode !== null) return;
      child.kill("SIGTERM");
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 3000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

async function run() {
  if (!existsSync(CHROME_PATH)) {
    throw new Error(`Google Chrome binary not found at ${CHROME_PATH}`);
  }
  if (!existsSync(apiEntry)) {
    throw new Error(`API build missing at ${apiEntry}; run pnpm build first`);
  }

  const apiProc = startProcess("node", [apiEntry], path.join(repoRoot, "apps/api"), {
    PORT: String(API_PORT),
    CORS_ORIGIN: WEB_URL,
    NODE_ENV: "production",
    ALLOW_DEV_OAUTH_DEMO: "true",
  });

  const webProc = startProcess(
    "pnpm",
    ["exec", "next", "start", "-p", String(WEB_PORT), "-H", "127.0.0.1"],
    webRoot,
    {
      API_URL,
      NODE_ENV: "production",
    },
  );

  let browser;
  try {
    await waitForHttp(`${API_URL}/api/v1/health`);
    await waitForHttp(WEB_URL);

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    // Inject Web Vitals observers before navigation
    await page.addInitScript(() => {
      window.__webVitals = { lcp: null, fcp: null, cls: 0 };
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) window.__webVitals.lcp = last.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.name === "first-contentful-paint") {
            window.__webVitals.fcp = entry.startTime;
          }
        }
      }).observe({ type: "paint", buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__webVitals.cls += entry.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto(WEB_URL, { waitUntil: "networkidle" });

    // Verify SSR hero heading & catalog count (>10,000 films) rendered
    const heading = page.getByRole("heading", { name: /daily movie mystery/i });
    await heading.waitFor({ state: "visible" });
    const headerText = await page.locator("header").innerText();
    assert.match(headerText, /19,089|\d{2},\d{3}/);

    // Measure Web Vitals
    await page.waitForTimeout(300);
    const vitals = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        ...window.__webVitals,
        ttfb: nav ? nav.responseStart - nav.requestStart : null,
      };
    });
    console.log("Real Chrome Web Vitals:", vitals);
    assert.ok(vitals.lcp !== null && vitals.lcp < 2500, `Expected LCP < 2500ms, got ${vitals.lcp}`);
    assert.ok(vitals.cls < 0.1, `Expected CLS < 0.1, got ${vitals.cls}`);

    // Run real-browser axe-core accessibility audit (including computed color contrast)
    const axePath = require.resolve("axe-core/axe.min.js");
    await page.addScriptTag({ path: axePath });
    const initialAxe = await page.evaluate(() => window.axe.run());
    assert.deepEqual(
      initialAxe.violations,
      [],
      `Accessibility violations found: ${JSON.stringify(initialAxe.violations, null, 2)}`,
    );

    // Track actual network search requests fired from browser
    const searchNetworkCalls = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/v1/movies/search")) {
        searchNetworkCalls.push(req.url());
      }
    });

    // Type query, wait for REST results (<50ms API), then test LRU/prefix cache
    const combobox = page.getByRole("combobox", { name: /search a movie title/i });
    await combobox.click();
    await combobox.fill("in");
    await page.getByRole("option", { name: /inception/i }).waitFor({ state: "visible" });

    assert.equal(searchNetworkCalls.length, 1, "Expected 1 REST call for 'in'");

    // Refine with prefix/backspacing — observe badge and verify cached paths work
    await combobox.fill("inter");
    await page.getByRole("option", { name: /interstellar/i }).waitFor({ state: "visible" });
    await combobox.fill("in");
    const badgeText = await page.getByTestId("search-source-badge").innerText();
    assert.match(badgeText, /cache hit/i);

    // Search a Bollywood film ("dangal") & verify poster image actually loads
    await combobox.fill("dangal");
    const dangalOption = page.getByRole("option", { name: /dangal/i }).first();
    await dangalOption.waitFor({ state: "visible" });
    const bollywoodTagCount = await dangalOption.getByText(/bollywood/i).count();
    assert.ok(bollywoodTagCount >= 1, "Expected Bollywood tag on Dangal search result");

    const posterLoaded = await dangalOption.evaluate((el) => {
      const img = el.querySelector("img");
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    assert.equal(posterLoaded, true, "Expected movie poster thumbnail to load with naturalWidth > 0");

    // Test progressive hint button before guessing
    await page.getByRole("button", { name: /reveal hint/i }).click();
    await page.getByText(/Hint 1 ·/i).waitFor({ state: "visible" });

    // Submit a non-target catalog movie so today's DB stats remain unmodified
    await combobox.fill("silent horizon");
    const firstOption = page.getByRole("option", { name: /silent horizon/i }).first();
    await firstOption.waitFor({ state: "visible" });

    const [guessRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes("/api/v1/guesses") && res.request().method() === "POST",
      ),
      combobox.press("Enter"),
    ]);
    assert.equal(guessRes.status(), 200, "Expected POST /api/v1/guesses to return 200");

    await page
      .getByTestId("guess-counter")
      .filter({ hasText: "1/10" })
      .waitFor({ state: "visible" });
    const counterText = await page.getByTestId("guess-counter").innerText();
    assert.equal(counterText, "1/10");

    // Verify localStorage persistence across full page reload
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.getByTestId("guess-counter").innerText(), "1/10");

    // Audit accessibility again with populated guess grid & clue summary bar
    await page.addScriptTag({ path: axePath });
    const boardAxe = await page.evaluate(() => window.axe.run());
    assert.deepEqual(
      boardAxe.violations,
      [],
      `Board accessibility violations found: ${JSON.stringify(boardAxe.violations, null, 2)}`,
    );

    // Verify desktop layout has no horizontal overflow
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(desktopOverflow, false, "Desktop horizontal overflow detected");

    // Verify mobile 375px layout renders cards cleanly with zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(mobileOverflow, false, "Mobile 375px horizontal overflow detected");

    // Open Cache Telemetry modal and verify metrics render
    await page.getByRole("button", { name: /^cache$/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ state: "visible" });
    const dialogText = await dialog.innerText();
    assert.match(dialogText, /19,089|\d{2},\d{3}/);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    // Open Rules modal via click + Escape
    await page.getByRole("button", { name: /^rules$/i }).click();
    await page.getByRole("dialog").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });

    // Reset back to desktop viewport for Dashboard + Leaderboard flows
    await page.setViewportSize({ width: 1280, height: 800 });

    // Sign in with local fallback Google OAuth flow
    await page.getByRole("button", { name: /sign in/i }).first().click();
    await page.getByRole("dialog").waitFor({ state: "visible" });
    await page
      .getByRole("button", { name: /continue with google \(local fallback\)/i })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });

    // Switch to Dashboard view & inspect streak calendar + badges + axe a11y
    await page.getByRole("button", { name: /^dashboard$/i }).click();
    await page.getByText(/daily puzzle calendar/i).waitFor({ state: "visible" });
    await page.getByText(/30-day cinephile/i).waitFor({ state: "visible" });
    await page.getByText(/365-day legend/i).waitFor({ state: "visible" });
    await page.addScriptTag({ path: axePath });
    const dashboardAxe = await page.evaluate(() => window.axe.run());
    assert.deepEqual(
      dashboardAxe.violations,
      [],
      `Dashboard a11y violations: ${JSON.stringify(dashboardAxe.violations, null, 2)}`,
    );

    // Switch to Leaderboard view & verify Hint tie-breaker + standings + axe a11y
    await page.getByRole("button", { name: /^leaderboard$/i }).click();
    await page
      .getByRole("heading", { name: /global cinephile leaderboard/i })
      .waitFor({ state: "visible" });
    await page.getByText(/avg hints/i).first().waitFor({ state: "visible" });
    await page.addScriptTag({ path: axePath });
    const leaderboardAxe = await page.evaluate(() => window.axe.run());
    assert.deepEqual(
      leaderboardAxe.violations,
      [],
      `Leaderboard a11y violations: ${JSON.stringify(leaderboardAxe.violations, null, 2)}`,
    );

    // Sign out cleanly at end of E2E session
    await page.getByRole("button", { name: /^dashboard$/i }).click();
    await page.getByRole("button", { name: /sign out/i }).click();

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join("; ")}`);
    assert.deepEqual(failedResponses, [], `Server 5xx errors: ${failedResponses.join("; ")}`);

    console.log("Browser E2E, Web Vitals LCP, Responsive & Axe A11y Audit PASSED!");
  } catch (err) {
    console.error("API logs:\n", apiProc.getLogs());
    console.error("Web logs:\n", webProc.getLogs());
    throw err;
  } finally {
    if (browser) await browser.close();
    await webProc.stop();
    await apiProc.stop();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
