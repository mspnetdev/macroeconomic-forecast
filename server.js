const express = require("express");
const { chromium } = require("playwright");
const fetch = require("node-fetch");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
let browserInstance;

app.use(express.static(__dirname));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return next();
});

async function getBrowser() {
  if (!browserInstance) {
    browserInstance = await chromium.launch({ headless: true });
  }
  return browserInstance;
}

// API 1: Scarica TradingEconomics emulando un vero browser Chrome
app.get("/api/tradingeconomics", async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) return res.status(400).send("URL mancante");
  try {
    const browser = await getBrowser();
    const context = await browser.newContext({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      locale: "it-IT"
    });
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: "networkidle", timeout: 30000 });
    const content = await page.content();
    await context.close();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(content);
  } catch (error) {
    console.error("Errore TradingEconomics:", error.message);
    return res.status(502).send(error.message);
  }
});

// API 2: Scarica il CSV pubblico di FRED, già compatibile con il parser della dashboard
app.get("/api/fred", async (req, res) => {
  const seriesId = req.query.id;
  if (!seriesId) return res.status(400).send("ID Serie mancante");
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(seriesId)) return res.status(400).send("ID Serie non valido");
    const response = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`, {
      headers: { "User-Agent": "macro-dashboard/1.0" },
      timeout: 30000
    });
    if (!response.ok) throw new Error(`FRED HTTP ${response.status}`);
    const csv = await response.text();
    if (!csv.includes("observation_date") && !csv.startsWith("DATE,")) {
      throw new Error("Risposta FRED non valida");
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    return res.status(200).send(csv);
  } catch (error) {
    console.error("Errore FRED API:", error.message);
    return res.status(502).send(error.message);
  }
});

app.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(` Server attivo! Digita questo indirizzo nel tuo browser:`);
  console.log(` http://localhost:${PORT}/dashboard.html`);
  console.log(`================================================================`);
});
