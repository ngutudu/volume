# SIGNAL-BOT Creation Prompt

Copy this entire prompt to recreate SIGNAL-BOT in a new repository.

---

## 🎯 PROMPT START

I need you to create a **SIGNAL-BOT** - a cryptocurrency technical analysis bot that monitors trading pairs and sends Telegram alerts when STRONG uptrend signals are detected.

### 📋 Requirements

**Technology Stack:**
- Node.js
- CCXT library for exchange data
- Telegram Bot API
- dotenv for configuration

**Architecture:**
- Modular design with separate files for monitoring, indicators, and Telegram
- Event-driven architecture using EventEmitter
- Configurable via .env file

---

### 🎯 Core Functionality

#### 1. **Technical Indicators Module** (`src/utils/technicalIndicators.js`)

Create a module that calculates:

**EMA (Exponential Moving Average):**
- Support periods: 9, 21, 50, 200
- Formula: EMA = (Price - EMA_prev) × Multiplier + EMA_prev
- Multiplier = 2 / (period + 1)

**RSI (Relative Strength Index):**
- Default period: 14
- Range: 0-100
- Calculate average gains vs losses using smoothed moving average

**MACD (Moving Average Convergence Divergence):**
- Fast EMA: 12 periods
- Slow EMA: 26 periods
- Signal line: 9-period EMA of MACD
- Histogram: MACD - Signal
- Return: { macd, signal, histogram, isBullish, isRising }

**Uptrend Detection Algorithm:**

Create a `detectUptrend(closes, options)` function that analyzes price data and returns:

```javascript
{
  isUptrend: boolean,
  confidence: number (0-100),
  strength: 'STRONG' | 'MODERATE' | 'WEAK',
  signals: {
    emaAlignment: boolean,      // EMA(9) > EMA(21) > EMA(50)
    priceAboveEMA9: boolean,     // Price > EMA(9)
    priceAboveEMA21: boolean,    // Price > EMA(21)
    priceAboveEMA50: boolean,    // Price > EMA(50)
    rsiBullish: boolean,         // RSI between 50-70
    rsiNotOverbought: boolean,   // RSI < 70
    macdBullish: boolean,        // MACD histogram > 0
    macdRising: boolean,         // MACD is increasing
    higherLows: boolean          // Price making higher lows (last 10 candles)
  },
  indicators: {
    ema9, ema21, ema50, ema200,
    rsi, macd, macdSignal, macdHistogram,
    currentPrice
  }
}
```

**Confidence Score Calculation:**
- EMA Alignment: 15 points
- Price above EMA9: 10 points
- Price above EMA21: 10 points
- Price above EMA50: 5 points
- RSI in bullish range (50-70): 15 points
- RSI not overbought (<70): 10 points
- MACD bullish: 15 points
- MACD rising: 10 points
- Higher lows: 10 points

**Total: 100 points**
- ≥70% = STRONG uptrend
- 50-69% = MODERATE uptrend
- <50% = WEAK/no uptrend

---

#### 2. **Exchange Data Fetcher** (`src/exchanges/gate.js` and `src/exchanges/bybit.js`)

Create exchange tracker classes that:

**Fetch OHLCV data:**
- Use CCXT to fetch 200 candles for the configured timeframe
- Support timeframes: 5m, 15m, 1h
- Extract closing prices for indicator calculations

**Return data structure:**
```javascript
{
  exchange: 'Gate.io' | 'Bybit',
  symbol: 'BTC/USDT',
  timeframe: '15m',

  previous: {
    timestamp, datetime, open, high, low, close, volume, volumeUSDT
  },

  current: {
    timestamp, datetime, open, high, low, close, volume, volumeUSDT
  },

  indicators: {
    rsi: number,
    macd: { macd, signal, histogram, isBullish, isRising },
    ema9: number,
    ema21: number,
    ema50: number,
    ema200: number
  },

  uptrend: {
    isUptrend, confidence, strength, signals, indicators
  },

  marketCap: number (optional, from CoinMarketCap API),
  fundingRate: { rate, interval } (optional, for futures)
}
```

---

#### 3. **Signal Monitor** (`src/utils/signalMonitor.js`)

Create a monitor class using EventEmitter that:

**Configuration:**
- Update interval: 120000ms (2 minutes)
- Timeframe: 15m (recommended)
- Min confidence: 70% (STRONG uptrends only)
- Alert cooldown: 3600000ms (1 hour per token)

**Monitoring Logic:**
```javascript
class SignalMonitor extends EventEmitter {
  constructor(aggregator, config)

  start() {
    // Start monitoring loop
    // Check tokens every config.updateInterval
  }

  async monitor() {
    // For each token:
    // 1. Fetch OHLCV data from exchanges
    // 2. Check uptrend analysis
    // 3. Apply filters:
    //    - confidence >= minConfidence (70%)
    //    - strength === 'STRONG' (if requireStrongTrend)
    //    - RSI in range (50-70)
    //    - MACD bullish (if required)
    //    - Price above EMA9 (if required)
    // 4. Check cooldown (not alerted recently)
    // 5. Emit 'uptrendSignal' event
  }

  // Events to emit:
  // - 'uptrendSignal': { symbol, exchange, current, previous, uptrend, indicators, ... }
  // - 'signalUpdate': { symbol, data, timestamp }
  // - 'error': { message, error, timestamp }
}
```

**Alert Cooldown System:**
- Cache alerts per token per exchange
- Format: `Map<'exchange:symbol', timestamp>`
- Check if elapsed time >= cooldown before alerting
- Clean expired entries periodically

---

#### 4. **Telegram Handler** (`src/utils/signalTelegram.js`)

Create Telegram notification handler:

**Alert Format:**
```
🚀🚀🚀 UPTREND SIGNAL DETECTED! [⭐ FAVORITE]

Token: ETH/USDT
Exchange: Gate.io

📈 Price:
• Current: $3,245.67
• Previous: $3,198.42
• Change: +1.48%

💰 Market Cap:
• $389.2B

📊 Technical Analysis (M15):
• Trend: 🚀 STRONG UPTREND
• Confidence: 85%
• RSI(14): 💪 65.32 (Strong momentum)
• Price vs EMA9: ✅ +2.5%
• Price vs EMA21: ✅ +4.2%
• MACD: 🟢 Bullish (📈 Rising)

🎯 Signal Quality:
• Signals Passed: 8/9
• ✅ EMA Aligned (9>21>50)
• ✅ Price above EMA9
• ✅ RSI in bullish zone
• ✅ MACD bullish

🔗 Trading Links:
• Gate: [Spot](https://gate.io/...) | [Futures](https://gate.io/...)
• Kucoin: [Spot](https://kucoin.com/...)

⏰ 2025-01-15 14:30:00 (UTC+7)

🎯 SIGNAL-BOT: Pure technical analysis signals
```

**Methods:**
- `sendUptrendSignal(signalData)` - Send uptrend alert
- `sendStartup(config)` - Bot startup notification
- `sendError(errorMessage)` - Error notification
- `sendStatus(status)` - Status update

---

#### 5. **Configuration** (`config/signal-bot.config.js`)

```javascript
module.exports = {
  botName: 'SIGNAL-BOT',
  botType: 'uptrend-detection',

  telegram: {
    enabled: process.env.SIGNAL_TELEGRAM_ENABLED === 'true',
    botToken: process.env.SIGNAL_TELEGRAM_BOT_TOKEN,
    chatId: process.env.SIGNAL_TELEGRAM_CHAT_ID
  },

  exchanges: {
    gate: { apiKey, secret, enableRateLimit: true },
    bybit: { apiKey, secret, enableRateLimit: true }
  },

  coinMarketCap: {
    apiKey: process.env.CMC_API_KEY
  },

  updateInterval: 120000, // 2 minutes
  timeframe: '15m',

  uptrendDetection: {
    enabled: true,
    minConfidence: 70,
    requireStrongTrend: true,
    indicators: {
      rsiMin: 50,
      rsiMax: 70,
      requireMacdBullish: true,
      requireEmaAlignment: false,
      requirePriceAboveEMA9: true
    }
  },

  tokens: [
    'BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT',
    'XRP/USDT', 'ADA/USDT', 'DOGE/USDT', 'AVAX/USDT',
    'LINK/USDT', 'MATIC/USDT', 'DOT/USDT', 'UNI/USDT',
    'ATOM/USDT', 'NEAR/USDT', 'APT/USDT', 'ARB/USDT',
    'OP/USDT', 'SUI/USDT', 'TIA/USDT', 'SEI/USDT'
  ],

  alertCooldown: 3600000, // 1 hour

  filters: {
    minPrice: 0.000001,
    minVolume24h: 0,
    minMarketCap: 0,
    maxMarketCap: Infinity
  },

  blacklist: [],
  favoriteTokens: []
};
```

---

#### 6. **Main Entry Point** (`signal-bot.js`)

```javascript
#!/usr/bin/env node

const config = require('./config/signal-bot.config');
const VolumeAggregator = require('./src/utils/volumeAggregator');
const SignalMonitor = require('./src/utils/signalMonitor');
const SignalTelegram = require('./src/utils/signalTelegram');
const GateTracker = require('./src/exchanges/gate');
const BybitTracker = require('./src/exchanges/bybit');

// Initialize trackers
const gateTracker = new GateTracker(config.exchanges.gate, config.coinMarketCap.apiKey, config.timeframe);
const bybitTracker = new BybitTracker(config.exchanges.bybit, config.coinMarketCap.apiKey, config.timeframe);

// Initialize aggregator
const aggregator = new VolumeAggregator([gateTracker, bybitTracker]);

// Initialize Telegram
const telegram = new SignalTelegram(config);

// Initialize monitor
const monitor = new SignalMonitor(aggregator, config);

// Handle uptrend signals
monitor.on('uptrendSignal', async (signalData) => {
  console.log(`🚀 Uptrend signal: ${signalData.symbol} (${signalData.uptrend.confidence}%)`);
  if (telegram.enabled) {
    await telegram.sendUptrendSignal(signalData);
  }
});

// Handle errors
monitor.on('error', async (errorData) => {
  console.error(`❌ Error: ${errorData.error}`);
  if (telegram.enabled) {
    await telegram.sendError(errorData.error);
  }
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down...');
  monitor.stop();
  if (telegram.enabled) {
    await telegram.sendStatus('🛑 SIGNAL-BOT stopped');
  }
  process.exit(0);
});

// Start bot
async function main() {
  console.log('🎯 SIGNAL-BOT - Technical Analysis Signal Bot');
  console.log(`📊 Monitoring ${config.tokens.length} tokens`);
  console.log(`⏱️  Timeframe: ${config.timeframe}`);
  console.log(`🎚️  Min Confidence: ${config.uptrendDetection.minConfidence}%`);

  if (telegram.enabled) {
    await telegram.sendStartup(config);
  }

  monitor.start();
  console.log('✅ SIGNAL-BOT is running');
}

main().catch(console.error);
```

---

#### 7. **Environment Variables** (`.env.signal-bot`)

```bash
# Telegram Configuration
SIGNAL_TELEGRAM_ENABLED=true
SIGNAL_TELEGRAM_BOT_TOKEN=your_bot_token
SIGNAL_TELEGRAM_CHAT_ID=your_chat_id

# Exchange API Keys
GATE_API_KEY=
GATE_SECRET=
BYBIT_API_KEY=
BYBIT_SECRET=

# CoinMarketCap API
CMC_API_KEY=

# Monitoring Settings
SIGNAL_UPDATE_INTERVAL=120000     # 2 minutes
SIGNAL_TIMEFRAME=15m              # Recommended
SIGNAL_MIN_CONFIDENCE=70          # STRONG uptrends only
SIGNAL_REQUIRE_STRONG=true
SIGNAL_ALERT_COOLDOWN=3600000     # 1 hour

# Token List (comma-separated)
SIGNAL_TOKENS=BTC/USDT,ETH/USDT,SOL/USDT

# Filters
SIGNAL_MIN_PRICE=0.000001
SIGNAL_MIN_VOLUME_24H=0
SIGNAL_MIN_MARKET_CAP=0

# Blacklist (comma-separated)
SIGNAL_BLACKLIST=

# Favorites (comma-separated)
SIGNAL_FAVORITES=BTC,ETH,SOL
```

---

### 📊 Key Features to Implement

1. **Multi-timeframe support**: 5m, 15m, 1h (configurable)
2. **Multi-exchange**: Gate.io and Bybit (expandable)
3. **Alert cooldown**: Prevent spam for same token
4. **Favorite tokens**: Special emoji/priority in alerts
5. **Market cap integration**: Optional CoinMarketCap data
6. **Funding rate**: Show funding rate for futures (if available)
7. **Trading links**: Auto-generate Gate.io and Kucoin links
8. **Error handling**: Graceful error handling with Telegram notifications
9. **Graceful shutdown**: SIGINT/SIGTERM handling

---

### 🎯 Usage

```bash
# Install dependencies
npm install ccxt dotenv node-telegram-bot-api

# Configure
cp .env.signal-bot.example .env.signal-bot
nano .env.signal-bot

# Run
node signal-bot.js

# Or with npm script
npm run signal-bot
```

---

### 📋 Package.json Scripts

```json
{
  "scripts": {
    "signal-bot": "node signal-bot.js",
    "start": "node signal-bot.js"
  }
}
```

---

### ✅ Expected Behavior

1. **Startup:**
   - Load configuration from `.env.signal-bot`
   - Initialize exchange connections
   - Send startup notification to Telegram
   - Begin monitoring loop

2. **Monitoring Loop (every 2 minutes):**
   - Fetch 200 candles for each token
   - Calculate EMA, RSI, MACD
   - Run uptrend detection algorithm
   - Check if confidence ≥ 70% and strength = STRONG
   - Apply additional filters (RSI range, MACD bullish, etc.)
   - Check cooldown period
   - If all pass → Send Telegram alert

3. **Alert Cooldown:**
   - After alerting on a token, cache it for 1 hour
   - Don't alert again for same token within cooldown
   - Clean expired cache entries periodically

4. **Error Handling:**
   - Catch API errors, rate limits, network issues
   - Log errors to console
   - Send error notifications to Telegram
   - Continue monitoring other tokens

---

### 🧪 Testing

Create a test script that:
1. Fetches data for BTC/USDT
2. Calculates all indicators
3. Runs uptrend detection
4. Displays results with:
   - EMA values (9, 21, 50, 200)
   - RSI value and status
   - MACD values and status
   - Uptrend confidence and strength
   - Signal breakdown
   - Recommendation

Example output:
```
📊 Technical Indicators:
• EMA(9): 111,931.27
• EMA(21): 112,326.83
• EMA(50): 111,913.06
• RSI(14): 37.36 (Bearish)
• MACD: -214.53 (Bearish)

🎯 Uptrend Analysis:
📉 NO UPTREND (10% confidence)

Signal Breakdown:
❌ EMA Alignment
❌ Price above EMA9
❌ RSI bullish
✅ RSI not overbought
❌ MACD bullish

Recommendation: ⚠️ BEARISH - Avoid or consider short
```

---

### 📝 Important Notes

1. **Timeframe Recommendation:**
   - **15m**: Best balance (recommended)
   - **5m**: Faster signals but more noise
   - **1h**: Stronger confirmation but slower

2. **Confidence Scoring:**
   - STRONG (≥70%): High-probability uptrend
   - MODERATE (50-69%): Possible uptrend, use caution
   - WEAK (<50%): No clear trend

3. **Alert Frequency:**
   - With 20 tokens, expect 0-5 STRONG signals per day
   - Cooldown prevents duplicate alerts
   - More signals on volatile market days

4. **Best Practices:**
   - Start with 70% confidence, adjust based on results
   - Use longer cooldown (1-2 hours) to avoid spam
   - Monitor favorites separately for priority
   - Combine with volume analysis for best results

---

## 🎯 PROMPT END

---

### 📄 Additional Context

This bot is designed to work **independently** or **alongside** a volume spike bot:
- **Volume Bot**: Catches sudden pumps (300% volume + price change)
- **SIGNAL-BOT**: Confirms trends with technical analysis

**Combined Strategy:**
1. Volume bot alerts on pump
2. Check SIGNAL-BOT for uptrend confirmation
3. If both signal → high-probability trade

The bot uses a **confidence-based approach** rather than binary signals, giving you transparency into signal quality.

---

Copy everything above this line and paste into another AI assistant or repository to recreate SIGNAL-BOT.
