# Macroeconomic Forecast Dashboard

This application collects macroeconomic indicators for a set of countries and economic regions, evaluates their current conditions, estimates future trends, and produces a recession-risk score with an investment-strategy signal.

## DEMO

**[Open the DEMO](https://mspnetdev.github.io/macroeconomic-forecast/dashboard.html)**

## What the application does

- Scrapes configured indicator pages from Trading Economics.
- Tracks the latest value, previous value, reference period, unit, absolute change, and percentage change.
- Calculates a directional score for each indicator.
- Aggregates indicators by country and by macroeconomic block.
- Displays current economic state, forecasting methods, future trend, recession risk, and investment strategy.
- Downloads the detailed indicator table as a semicolon-separated CSV file.
- Uses browser local storage to cache successful HTML responses for up to six hours.
- Optionally loads historical series from FRED for the United States.
- Supports a local Express CORS proxy when direct browser requests are blocked.

## Running the application

Install dependencies and start the local server:

```bash
npm install
npm start
```

Then open:

```text
http://localhost:3000/dashboard.html
```

The dashboard can also be opened as a static HTML file, but the local server or a compatible proxy is recommended because browsers may restrict cross-origin requests.

## GitHub Pages and CORS

When the dashboard is hosted on GitHub Pages, direct requests to Trading Economics can fail with a browser CORS error:

```text
Access to fetch at 'https://macroeconomic-forecast-proxy.onrender.com/proxy?url=https%3A%2F%2Fit.tradingeconomics.com%2Fcountry-list%2Fretail-sales-mom' from origin 'https://mspnetdev.github.io' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

GitHub Pages hosts static files and cannot execute the Express proxy. The solution is to deploy `server.js` as a Render Web Service and use its public proxy URL in the dashboard's **Optional CORS proxy** field:

```text
https://macroeconomic-forecast-proxy.onrender.com/proxy?url=
```

The Render service must run with `npm install` as its build command and `npm start` as its start command. If the error persists, open the proxy URL directly and check the Render service logs to confirm that the deployment is running and that the URL is the current public service URL.

## Data sources

### Trading Economics

The configured macroeconomic indicators are retrieved from Trading Economics country-list pages. The application covers areas including:

- GDP and growth
- Inflation and prices
- Monetary policy and interest rates
- Credit and liquidity
- Labor markets
- Trade and external accounts
- Fiscal conditions
- Industry and business activity
- Consumption and households

### FRED

For the United States, the application optionally downloads historical FRED series, including GDP, industrial production, unemployment, CPI, Fed Funds, consumer sentiment, retail sales, commercial loans, the yield curve, credit spreads, payrolls, building permits, and the NBER recession indicator.

## Forecasting algorithms

### 1. Directional indicator scoring

For every successfully parsed indicator, the application compares the latest value with the previous value:

```text
change = latest - previous
```

The change is divided by a threshold. For percentage-based data the threshold is `0.5`; for other units it is the larger of `5%` of the previous value or `1`.

The result is clipped to the range `[-1, 1]`:

- `HIGH_POSITIVE`: an increase improves the score.
- `LOW_POSITIVE`: a decrease improves the score.
- `NEUTRAL`: the score is zero.

Each indicator score is multiplied by its configured weight. Missing or invalid values do not contribute to the weighted average.

### 2. Macroeconomic block aggregation

Indicators are assigned to one of ten blocks: growth, inflation, labor, monetary, credit, external, fiscal, business, consumer, or other.

For each block, the application computes a weighted average of its valid indicator scores. These block scores are then combined into two composite measures:

```text
macroScore = growth * 0.22
					 + inflation * 0.16
					 + monetary * 0.14
					 + business * 0.14
					 + consumer * 0.12
					 + labor * 0.08
					 + credit * 0.06
					 + external * 0.04
					 + fiscal * 0.04

futureScore = business * 0.25
						+ consumer * 0.20
						+ credit * 0.15
						+ monetary * 0.15
						+ inflation * 0.15
						+ growth * 0.10
```

The `macroScore` emphasizes the current economic backdrop. The `futureScore` emphasizes leading and forward-looking sectors such as business activity, consumption, credit, and monetary conditions.

### 3. Breadth and leading-indicator analysis

The model calculates:

- Positive breadth: the share of valid indicators with a score above `0.10`.
- Negative breadth: the share of valid indicators with a score below `-0.10`.
- Breadth index: positive breadth minus negative breadth.
- Leading weakness: the share of weak indicators among business, consumer, credit, and monetary blocks.
- Momentum: the average of all valid indicator scores.

The model risk score is bounded between `0` and `100`:

```text
modelRisk = clamp(
	50 - futureScore * 30 - macroScore * 20
	+ negativeBreadth * 25
	+ leadingWeakness * 25,
	0,
	100
)
```

Higher values indicate higher recession risk.

### 4. FRED historical model

For each FRED series, the application calculates a transformed observation, such as a level, three- or six-period change, or four- or twelve-period percentage change. It then calculates a z-score against a trailing sample of up to 120 observations.

The z-score is adjusted according to the expected direction of the series and converted to a bounded normalized score using:

```text
normalizedScore = tanh(zScore / 2)
```

The FRED model combines weighted normalized scores and leading-series scores. It also adds explicit recession-risk penalties for:

- A negative 10-year/2-year yield spread.
- A particularly weak BAA-to-10-year credit spread signal.
- A rise in unemployment consistent with the Sahm-style warning threshold.

When a valid FRED risk score is available, the final risk score blends both models:

```text
finalRisk = modelRisk * 0.55 + fredRisk * 0.45
```

### 5. State, trend, and strategy classification

Rule-based thresholds convert the scores into readable labels.

Current-state labels include strong expansion, moderate growth, slowdown, contraction/recession, stagflation, overheated expansion, and neutral/transition.

Future-trend labels include acceleration, improvement, sideways/uncertain, likely slowdown, recession risk, and stagflation risk.

Investment strategies are selected from the same block scores. Examples include balanced defensive, recession defensive, soft-landing, cyclical risk-on, stagflation hedge, and fiscal-risk-control strategies.

## Important limitations

- This is an analytical dashboard, not a trading system or financial advice tool.
- Indicator availability and page structure depend on external providers.
- Short-term changes can be noisy and may not represent a durable economic trend.
- The rule-based weights and thresholds are configurable assumptions, not statistically fitted parameters.
- FRED historical analysis is currently mapped to the United States only.
