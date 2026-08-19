const express = require("express");
const fetch = require("node-fetch");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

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

app.get("/proxy", async (req, res) => {
  const targetUrl = normalizeTargetUrl(req.query.url);

  if (!targetUrl) {
    return res.status(400).send("Missing or invalid url parameter");
  }

  if (!isAllowedUrl(targetUrl)) {
    return res.status(403).send("URL is not allowed by the local proxy");
  }

  try {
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
    return res.status(500).send(error.stack || error.message);
  }
});

app.listen(PORT, () => {
  console.log(`Server started: http://localhost:${PORT}/dashboard.html`);
  console.log(`Proxy: http://localhost:${PORT}/proxy?url=`);
});
