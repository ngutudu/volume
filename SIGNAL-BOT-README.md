# 🎯 SIGNAL-BOT - Technical Analysis Signal Bot

A separate bot that monitors technical indicators (EMA, RSI, MACD) and sends Telegram alerts when **STRONG uptrend signals** are detected (≥70% confidence).

## 🆚 Differences from Volume Bot

| Feature | **Volume Bot** (`index.js`) | **SIGNAL-BOT** (`signal-bot.js`) |
|---------|---------------------------|--------------------------------|
| **Trigger** | 300% volume spike + 1% price | STRONG uptrend (≥70% confidence) |
| **Focus** | Volume anomalies | Technical analysis |
| **Speed** | Fast (15s updates) | Slower (2min updates) |
| **Alerts** | High-frequency pumps | Trend confirmations |
| **Best For** | Catching early pumps | Entry/exit signals |

---

## 📊 What SIGNAL-BOT Detects

SIGNAL-BOT uses a **confidence scoring system (0-100%)** based on multiple technical indicators:

### ✅ Uptrend Criteria (70% Confidence Required)

- **EMA Alignment**: EMA(9) > EMA(21) > EMA(50)
- **Price Position**: Price above EMA9 and EMA21
- **RSI**: Between 50-70 (bullish but not overbought)
- **MACD**: Histogram positive and rising
- **Trend**: Making higher lows

### 🚀 Alert Example

```
🚀🚀🚀 UPTREND SIGNAL DETECTED!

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
```

---

## 🚀 Quick Start

### 1️⃣ Create Configuration File

```bash
cp .env.signal-bot.example .env.signal-bot
```

### 2️⃣ Edit `.env.signal-bot`

**Important:** Use a **different Telegram bot** than your volume bot!

```bash
# Telegram (use separate bot from volume bot)
SIGNAL_TELEGRAM_ENABLED=true
SIGNAL_TELEGRAM_BOT_TOKEN=your_signal_bot_token_here
SIGNAL_TELEGRAM_CHAT_ID=your_signal_chat_id_here

# Same API keys as volume bot
GATE_API_KEY=your_gate_api_key
GATE_SECRET=your_gate_secret
CMC_API_KEY=your_coinmarketcap_api_key

# SIGNAL-BOT Settings
SIGNAL_UPDATE_INTERVAL=120000  # 2 minutes
SIGNAL_TIMEFRAME=15m           # Recommended
SIGNAL_MIN_CONFIDENCE=70       # STRONG uptrends only
SIGNAL_ALERT_COOLDOWN=3600000  # 1 hour cooldown per token
```

### 3️⃣ Run SIGNAL-BOT

```bash
# Using npm script
npm run signal-bot

# Or directly
node signal-bot.js
```

---

## ⚙️ Configuration Options

### Confidence Thresholds

```bash
# Only STRONG uptrends (recommended)
SIGNAL_MIN_CONFIDENCE=70
SIGNAL_REQUIRE_STRONG=true

# Include MODERATE uptrends (more signals, less reliable)
SIGNAL_MIN_CONFIDENCE=50
SIGNAL_REQUIRE_STRONG=false
```

### Timeframe Recommendations

```bash
# 15m (recommended) - Best balance
SIGNAL_TIMEFRAME=15m

# 5m - Faster signals, more noise
SIGNAL_TIMEFRAME=5m

# 1h - Stronger confirmation, slower
SIGNAL_TIMEFRAME=1h
```

### Alert Cooldown

```bash
# 1 hour (recommended)
SIGNAL_ALERT_COOLDOWN=3600000

# 2 hours (less spam)
SIGNAL_ALERT_COOLDOWN=7200000

# 30 minutes (more frequent)
SIGNAL_ALERT_COOLDOWN=1800000
```

### Token Selection

```bash
# Use default list (20 popular tokens)
SIGNAL_TOKENS=

# Custom token list
SIGNAL_TOKENS=BTC/USDT,ETH/USDT,SOL/USDT,ARB/USDT

# Monitor all Binance Alpha tokens (from volume bot)
# Copy from main .env TOKENS variable
```

---

## 📱 Setting Up Separate Telegram Bot

1. **Create new bot with [@BotFather](https://t.me/BotFather)**
   ```
   /newbot
   Name: My Signal Bot
   Username: my_signal_bot
   ```

2. **Get bot token** (starts with digits, e.g., `123456789:ABC...`)

3. **Get chat ID** (same as volume bot or different channel)
   - Same person: Use same chat ID
   - Different channel: Create new channel, add bot, get channel ID

4. **Add to `.env.signal-bot`**
   ```bash
   SIGNAL_TELEGRAM_BOT_TOKEN=123456789:ABC...
   SIGNAL_TELEGRAM_CHAT_ID=-1001234567890
   ```

---

## 🏃 Running Both Bots Together

### Option 1: Separate Terminal Windows

```bash
# Terminal 1 - Volume Bot
npm start

# Terminal 2 - Signal Bot
npm run signal-bot
```

### Option 2: Background Processes (Linux/Mac)

```bash
# Start volume bot in background
nohup npm start > volume-bot.log 2>&1 &

# Start signal bot in background
nohup npm run signal-bot > signal-bot.log 2>&1 &

# Check logs
tail -f volume-bot.log
tail -f signal-bot.log

# Stop bots
pkill -f "node index.js"
pkill -f "node signal-bot.js"
```

### Option 3: PM2 (Recommended for Production)

```bash
# Install PM2
npm install -g pm2

# Start both bots
pm2 start index.js --name "volume-bot"
pm2 start signal-bot.js --name "signal-bot"

# Monitor
pm2 status
pm2 logs

# Auto-restart on system reboot
pm2 startup
pm2 save

# Stop
pm2 stop all
```

---

## 🎯 Use Cases

### Volume Bot (Fast Signals)
- ✅ Catching early pumps
- ✅ High-volume events
- ✅ Scalping opportunities
- ✅ News-driven moves

### SIGNAL-BOT (Quality Signals)
- ✅ Swing trading entries
- ✅ Trend following
- ✅ Position building
- ✅ Technical confirmation

### Combined Strategy
1. **Volume Bot** alerts on 300% spike
2. Check **SIGNAL-BOT** for trend confirmation
3. If both signal → strong entry opportunity

---

## 📊 Default Token List

SIGNAL-BOT monitors 20 popular tokens by default:

```
BTC/USDT, ETH/USDT, SOL/USDT, BNB/USDT, XRP/USDT
ADA/USDT, DOGE/USDT, AVAX/USDT, LINK/USDT, MATIC/USDT
DOT/USDT, UNI/USDT, ATOM/USDT, NEAR/USDT, APT/USDT
ARB/USDT, OP/USDT, SUI/USDT, TIA/USDT, SEI/USDT
```

Customize in `.env.signal-bot`:
```bash
SIGNAL_TOKENS=BTC/USDT,ETH/USDT,YOUR/TOKENS
```

---

## 🧪 Testing

Test uptrend detection for any token:

```bash
node test_uptrend_detection.js BTC/USDT
node test_uptrend_detection.js ETH/USDT
node test_uptrend_detection.js SOL/USDT
```

---

## 🔧 Troubleshooting

### No Signals Being Sent

1. **Check confidence threshold**
   ```bash
   # Try lower threshold temporarily
   SIGNAL_MIN_CONFIDENCE=50
   ```

2. **Check timeframe**
   ```bash
   # Try 5m for more signals
   SIGNAL_TIMEFRAME=5m
   ```

3. **Check logs**
   ```
   Uptrend detected but confidence too low
   → Lower SIGNAL_MIN_CONFIDENCE

   Alert in cooldown period
   → Lower SIGNAL_ALERT_COOLDOWN
   ```

### Too Many Signals

1. **Increase confidence**
   ```bash
   SIGNAL_MIN_CONFIDENCE=80
   ```

2. **Longer cooldown**
   ```bash
   SIGNAL_ALERT_COOLDOWN=7200000  # 2 hours
   ```

3. **Reduce token list**
   ```bash
   SIGNAL_TOKENS=BTC/USDT,ETH/USDT  # Only majors
   ```

---

## 📁 File Structure

```
ultimate-bot/
├── signal-bot.js                    # SIGNAL-BOT main entry
├── index.js                         # Volume bot main entry
├── config/
│   ├── signal-bot.config.js        # SIGNAL-BOT config
│   └── config.js                   # Volume bot config
├── src/
│   ├── utils/
│   │   ├── signalMonitor.js        # SIGNAL-BOT monitor
│   │   ├── signalTelegram.js       # SIGNAL-BOT Telegram
│   │   ├── technicalIndicators.js  # Shared indicators
│   │   ├── monitor.js              # Volume bot monitor
│   │   └── telegram.js             # Volume bot Telegram
│   └── exchanges/
│       ├── gate.js                 # Shared
│       └── bybit.js                # Shared
├── .env                            # Volume bot env
└── .env.signal-bot                 # SIGNAL-BOT env
```

---

## 🎓 Understanding Confidence Score

SIGNAL-BOT calculates confidence (0-100%) from multiple signals:

| Signal | Weight | Description |
|--------|--------|-------------|
| EMA Alignment | 15% | 9 > 21 > 50 |
| Price > EMA9 | 10% | Bullish position |
| Price > EMA21 | 10% | Strong position |
| Price > EMA50 | 5% | Very strong |
| RSI 50-70 | 15% | Bullish momentum |
| RSI < 70 | 10% | Not overbought |
| MACD Bullish | 15% | Positive histogram |
| MACD Rising | 10% | Momentum building |
| Higher Lows | 10% | Trend confirmation |

**Example:**
- 9/9 signals passed = 100% confidence = 🚀 STRONG
- 7/9 signals passed = 78% confidence = 🚀 STRONG
- 5/9 signals passed = 56% confidence = 📈 MODERATE
- 3/9 signals passed = 33% confidence = ❌ No alert

---

## 💡 Pro Tips

1. **Start conservative** (70% confidence) then adjust based on results
2. **Use longer timeframe (1h)** for swing trades, shorter (5m) for scalping
3. **Combine with volume bot** for strongest signals
4. **Monitor favorites separately** using `SIGNAL_FAVORITES`
5. **Test with paper trading** before using real funds

---

## 📞 Support

For issues or questions:
- Check logs for error messages
- Verify `.env.signal-bot` configuration
- Test with `test_uptrend_detection.js`
- Compare with volume bot settings

---

**Happy Trading! 🚀📈**
