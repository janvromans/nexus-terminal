# NEXUS://TERMINAL
### Crypto Intelligence Dashboard

Live multi-source crypto prices · 6 technical indicators · AI news sentiment · Composite BUY/SELL signals

---

## 🚀 Deploy to Vercel (easiest — 5 minutes)

### Step 1 — Install Node.js
Download from https://nodejs.org (choose the LTS version)

### Step 2 — Upload to GitHub
1. Go to https://github.com and create a free account if you don't have one
2. Click **"New repository"** → name it `nexus-terminal` → click **Create**
3. Upload all these files by dragging them into the GitHub interface, or use:
```bash
git init
git add .
git commit -m "Initial deploy"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/nexus-terminal.git
git push -u origin main
```

### Step 3 — Deploy on Vercel
1. Go to https://vercel.com and sign up with your GitHub account
2. Click **"Add New Project"**
3. Import your `nexus-terminal` repository
4. Leave all settings as default — Vercel auto-detects React
5. Click **Deploy**

✅ Done! You'll get a free URL like `nexus-terminal.vercel.app` that stays live forever.

---

## 🌐 Deploy to Netlify (alternative)

1. Go to https://netlify.com
2. Drag and drop the entire `nexus-terminal` folder onto the Netlify dashboard
3. Or connect your GitHub repo for auto-deploys

---

## 💻 Run locally

```bash
# Install dependencies (only needed once)
npm install

# Start the dev server
npm start
# Opens at http://localhost:3000
```

---

## ⚙️ Configuration

### CoinMarketCap API Key (optional, adds a 5th price source)
- Get a free key at https://pro.coinmarketcap.com/signup
- Enter it in the dashboard Settings panel (⚙ button top right)
- Free tier: 10,000 calls/month

### Anthropic API Key (for AI News feature)
The AI News feature calls the Anthropic API directly from the browser.
- It works out of the box in Claude.ai artifacts
- For a hosted site, the API key is **not** included — you need to add it

To add your key securely:
1. Create a `.env` file in the project root:
```
REACT_APP_ANTHROPIC_KEY=sk-ant-your-key-here
```
2. In `src/App.js`, find the fetch call to `api.anthropic.com` and add the header:
```js
headers: {
  "Content-Type": "application/json",
  "x-api-key": process.env.REACT_APP_ANTHROPIC_KEY,
  "anthropic-version": "2023-06-01",
  "anthropic-dangerous-direct-browser-access": "true"
}
```
3. ⚠️ Never commit your `.env` file — it's in `.gitignore` already

---

## 📦 Project Structure

```
nexus-terminal/
├── public/
│   └── index.html          # HTML shell
├── src/
│   ├── index.js            # React entry point
│   └── App.js              # Full dashboard (all-in-one)
├── package.json            # Dependencies & scripts
├── vercel.json             # Vercel config
├── netlify.toml            # Netlify config
├── .gitignore
└── README.md
```

---

## 💡 Features

- **Live prices** aggregated from CoinGecko, Kraken, Binance, CoinPaprika (+ CoinMarketCap with API key)
- **6 technical indicators**: RSI, MACD, Bollinger Bands, EMA Trend, Stochastic, Momentum
- **Urgency levels**: HIGH / MED / LOW per indicator with visual alert banners
- **AI News & Rumors**: Live Claude-powered news search with sentiment scoring
- **Composite signal**: 60% technical + 40% news → single BUY/SELL/NEUTRAL score
- **Support & Resistance** levels + ATR volatility
- **Auto-refresh** every 30 seconds

---

*Not financial advice. For educational and informational purposes only.*
