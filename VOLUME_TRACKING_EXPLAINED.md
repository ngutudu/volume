# Volume Tracking Logic - Complete Guide

## 📊 Which Exchanges Are Tracked?

### Currently Active:
- **Gate.io** ✅
  - Market Type: **SPOT**
  - Purpose: Primary volume tracking for alerts
  - File: `src/exchanges/gate.js`

### Available but NOT Used:
- **Bybit** ❌
  - Market Type: **FUTURES/PERPETUAL**
  - Status: Code exists but not initialized in `index.js`
  - File: `src/exchanges/bybit.js`

---

## 🎯 What Data Is Tracked?

### From Gate.io SPOT Market:
```javascript
// OHLCV Data (30 candles, 5m timeframe)
✅ Open Price
✅ High Price
✅ Low Price
✅ Close Price
✅ Volume (in base currency, e.g., RVV)
✅ Volume USDT (calculated: volume × close price)
```

### From Gate.io FUTURES Market (REST API):
```javascript
// Supplementary Data
✅ Open Interest (OI) - position_size field
✅ Funding Rate - funding_rate field
```

### Calculated Indicators:
```javascript
✅ RSI (14-period)
✅ MACD (12/26 EMA)
```

---

## 🔄 How Volume Tracking Works

### Step-by-Step Flow:

```
1. Bot Starts (index.js)
   │
   ├─> Initialize Gate.io Tracker (SPOT market)
   │   └─> Set defaultType: 'spot'
   │
   └─> Add to Volume Aggregator

2. Monitor Loop (every 60 seconds)
   │
   ├─> For each token in config:
   │    │
   │    └─> Call gateTracker.getM15Volume(symbol)
   │         │
   │         ├─> Fetch OHLCV from SPOT market
   │         │   ├─> Get 30 candles (5m each)
   │         │   ├─> Calculate volume in USDT
   │         │   └─> Calculate RSI & MACD
   │         │
   │         ├─> Fetch OI + Funding Rate from FUTURES
   │         │   └─> REST API: /api/v4/futures/usdt/contracts/{symbol}
   │         │
   │         └─> Return combined data

3. Check Alert Conditions
   │
   ├─> Volume spike > 300%? ✓
   ├─> Price change > 1%? ✓
   ├─> On Binance Alpha? ✓
   ├─> NOT on Upbit/Bithumb? ✓
   ├─> Has Gate futures pair? ✓
   │
   └─> Send Telegram Alert! 🚀
```

---

## 📈 SPOT vs FUTURES: What's the Difference?

### SPOT Market (Used for Volume Alerts):
| Feature | Description |
|---------|-------------|
| **What it is** | Immediate buy/sell of actual tokens |
| **Volume** | Real buying/selling activity |
| **Price** | Actual token price |
| **Purpose** | Detect genuine market interest |
| **Example** | Buy 1000 RVV tokens at $0.01 each |

### FUTURES Market (Used for Context):
| Feature | Description |
|---------|-------------|
| **What it is** | Contracts to buy/sell at future date |
| **Open Interest** | Total open positions (contracts) |
| **Funding Rate** | Fee longs pay shorts (or vice versa) |
| **Purpose** | Show trader sentiment & leverage |
| **Example** | Open 10,000 RVV-USDT contracts |

---

## 🤔 Why Track SPOT Volume but Require FUTURES Pair?

### SPOT Volume = Alert Trigger ✅
- **Reason**: SPOT volume shows real buying/selling
- **Indicates**: Actual money flowing into token
- **Best for**: Detecting genuine interest spikes

### FUTURES Requirement = Quality Filter ✅
- **Reason**: Only established tokens get futures listings
- **Filters out**: Very small/new tokens with low liquidity
- **Ensures**: Token has enough market interest

### The Logic:
```javascript
if (spotVolumeSpike > 300% && hasFuturesPair) {
  // This token is:
  // 1. Seeing real buying (spot volume)
  // 2. Established enough for futures (quality filter)
  sendAlert();
}
```

---

## 📊 Example: RVV/USDT

### Data Collected:
```javascript
// SPOT Market Data (Gate.io)
Exchange: Gate.io
Market: SPOT
Symbol: RVV/USDT
Timeframe: 5m

Previous Candle:
  Volume: 2,192,182 RVV
  Volume USDT: $26,828
  Close: $0.012238

Current Candle:
  Volume: 2,665,638 RVV
  Volume USDT: $33,081
  Close: $0.01241

Volume Change: +23.31%

// FUTURES Market Data (Gate.io REST API)
Open Interest: 54,886 contracts
Funding Rate: 0.0050%

// Technical Indicators
RSI(14): 68.53
MACD: 0.000663
```

---

## ⚙️ Configuration

### In `src/exchanges/gate.js`:
```javascript
this.exchange = new ccxt.gate({
  apiKey: config.apiKey,
  secret: config.secret,
  enableRateLimit: true,
  options: {
    defaultType: 'spot'  // ← SPOT market for volume
  }
});
```

### In `config/config.js`:
```javascript
volumeSpike: {
  enabled: true,
  thresholdPercent: 300,           // Volume spike %
  minVolumeUSDT: 100000,           // Min $100k volume
  minPriceChangePercent: 1,        // Min 1% price change
  requireFuturesPair: true,        // Must have futures ✅
}
```

---

## 🎯 Summary

| Aspect | Details |
|--------|---------|
| **Primary Exchange** | Gate.io |
| **Market for Volume** | SPOT |
| **Market for OI/Funding** | FUTURES |
| **Volume Source** | SPOT OHLCV candles |
| **Alert Trigger** | SPOT volume spike |
| **Quality Filter** | FUTURES pair must exist |
| **Why Both Markets** | SPOT = real activity, FUTURES = quality/context |

---

## 🧪 Test It Yourself

```bash
# See the complete volume tracking flow
node test_volume_tracking_logic.js

# Test which tokens have futures pairs
node test_gate_futures.js

# Full integration test
node test_gate_futures_integration.js
```

---

## 💡 Key Takeaway

**The bot tracks SPOT volume (real buying/selling) but requires tokens to also have a FUTURES pair (quality filter). This ensures alerts are only sent for established tokens with genuine trading activity.**

```
SPOT Volume Spike + FUTURES Pair Exists = 🚀 Telegram Alert!
```
