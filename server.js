const express = require("express");
const fetch = require("node-fetch");
const { chromium } = require("playwright");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
let fredBrowserPromise;

const ALLOWED_PREFIXES = [
  "https://it.tradingeconomics.com/",
  "https://fred.stlouisfed.org/",
  "https://api.stlouisfed.org/"
];

app.use(express.static(__dirname));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  return next();
});

function normalizeTargetUrl(rawUrl) {
  const targetUrl = String(rawUrl || "").trim();

  if (!targetUrl) {
    return null;
  }

  try {
    return new URL(targetUrl).href;
  } catch {
    try {
      return new URL(decodeURIComponent(targetUrl)).href;
    } catch {
      return null;
    }
  }
}

function isAllowedUrl(targetUrl) {
  return ALLOWED_PREFIXES.some((allowedPrefix) => targetUrl.startsWith(allowedPrefix));
}

function getRequestHeaders(targetUrl) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    "Accept-Language": "it-IT,it;q=0.9,en;q=0.8"
  };

  if (targetUrl.includes("fred.stlouisfed.org/graph/fredgraph.csv")) {
    headers.Accept = "text/csv,*/*;q=0.8";
    return headers;
  }

  if (targetUrl.includes("api.stlouisfed.org/fred/series/observations")) {
    headers.Accept = "application/json,text/plain,*/*;q=0.8";
    return headers;
  }

  headers.Accept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
  return headers;
}

async function getFredBrowser() {
  if (!fredBrowserPromise) {
    fredBrowserPromise = chromium.launch({ headless: true });
  }
  return fredBrowserPromise;
}

async function fetchFredCsv(targetUrl) {
  const browser = await getFredBrowser();
  const context = await browser.newContext({
    acceptDownloads: true,
    locale: "en-US",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  });
  const page = await context.newPage();

  try {
    const downloadPromise = page.waitForEvent("download", { timeout: 12000 });
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 12000 }).catch(() => {});
    const download = await downloadPromise;
    const stream = await download.createReadStream();

    if (!stream) {
      throw new Error("FRED download stream unavailable");
    }

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    await context.close();
  }
}

app.get("/proxy", async (req, res) => {
  const targetUrl = normalizeTargetUrl(req.query.url);

  if (!targetUrl) {
    return res.status(400).send("Missing or invalid url parameter");
  }

  if (!isAllowedUrl(targetUrl)) {
    return res.status(403).send("URL is not allowed by the local proxy");
  }

  try {
    const isFredCsv = targetUrl.includes("fred.stlouisfed.org/graph/fredgraph.csv");
    if (isFredCsv) {
      const body = await fetchFredCsv(targetUrl);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(body);
    }

    const response = await fetch(targetUrl, {
      method: "GET",
      headers: getRequestHeaders(targetUrl),
      timeout: 15000
    });

    const body = await response.text();
    const contentType = response.headers.get("content-type") || "text/plain; charset=utf-8";

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "no-store");

    return res.status(response.status).send(body);
  } catch (error) {
    console.error("Proxy error:", error);
    const status = targetUrl.includes("fred.stlouisfed.org/") ? 504 : 502;
    return res.status(status).send(`Upstream request failed: ${error.message}`);
  }
});

app.listen(PORT, () => {
  console.log(`Server started: http://localhost:${PORT}/dashboard.html`);
  console.log(`Proxy: http://localhost:${PORT}/proxy?url=`);
});
