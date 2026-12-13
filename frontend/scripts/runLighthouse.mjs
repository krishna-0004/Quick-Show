import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const targetUrl = process.env.LH_URL || "http://127.0.0.1:4173";
const chromePath =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function audit(formFactor) {
  const chrome = await chromeLauncher.launch({
    chromePath,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });

  try {
    const flags = {
      logLevel: "error",
      output: "json",
      port: chrome.port,
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    };

    const config =
      formFactor === "desktop"
        ? {
            extends: "lighthouse:default",
            settings: {
              formFactor: "desktop",
              screenEmulation: {
                mobile: false,
                width: 1350,
                height: 940,
                deviceScaleFactor: 1,
                disabled: false,
              },
              throttlingMethod: "simulate",
              throttling: {
                rttMs: 40,
                throughputKbps: 10240,
                cpuSlowdownMultiplier: 1,
                requestLatencyMs: 0,
                downloadThroughputKbps: 0,
                uploadThroughputKbps: 0,
              },
            },
          }
        : undefined;

    const runnerResult = await lighthouse(targetUrl, flags, config);
    const lhr = runnerResult.lhr;

    const score = (id) =>
      lhr.categories[id]?.score !== null && lhr.categories[id]?.score !== undefined
        ? Math.round(lhr.categories[id].score * 100)
        : null;

    const auditVal = (id) => ({
      displayValue: lhr.audits[id]?.displayValue || null,
      numericValueMsOrUnit:
        typeof lhr.audits[id]?.numericValue === "number"
          ? Number(lhr.audits[id].numericValue.toFixed(2))
          : null,
    });

    return {
      formFactor,
      finalUrl: lhr.finalDisplayedUrl,
      runtimeError: lhr.runtimeError || null,
      scores: {
        performance: score("performance"),
        accessibility: score("accessibility"),
        bestPractices: score("best-practices"),
        seo: score("seo"),
      },
      metrics: {
        firstContentfulPaint: auditVal("first-contentful-paint"),
        largestContentfulPaint: auditVal("largest-contentful-paint"),
        totalBlockingTime: auditVal("total-blocking-time"),
        cumulativeLayoutShift: auditVal("cumulative-layout-shift"),
        speedIndex: auditVal("speed-index"),
      },
    };
  } finally {
    await chrome.kill();
  }
}

async function main() {
  const mobile = await audit("mobile");
  const desktop = await audit("desktop");
  console.log(JSON.stringify({ targetUrl, mobile, desktop }, null, 2));
}

main().catch((err) => {
  console.error("Lighthouse failed:", err);
  process.exit(1);
});
