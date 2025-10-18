# Binance Alpha Features

## Overview
The bot now only tracks tokens that are listed on Binance Alpha but NOT on Upbit or Bithumb, and displays comprehensive Binance Alpha information in Telegram alerts.

## Key Features

### 1. Binance Alpha Exclusive Filtering
- **Only tracks Binance Alpha exclusive tokens**: Tokens must be on Binance Alpha AND not on Upbit/Bithumb
- **Automatic checking**: Each volume spike is verified against all three exchanges
- **Clear skip reasons**: Console logs show why tokens are skipped (e.g., "Listed on Upbit")

### 2. Rich Binance Alpha Information Display

When a token triggers a volume spike alert, the Telegram message now includes:

#### Basic Information
- Token name and symbol
- Blockchain (BSC, Ethereum, Solana, Base, etc.)
- Alpha ID

#### Listing Details
- Listing date and time (UTC+7)
- CEX listing status (if also listed on Binance spot/futures)
- Binance Exclusive tag (🔥 if exclusive to Binance)
- Hot tag (🔥 if marked as hot on Binance Alpha)

#### Market Data from Binance Alpha
- Current price
- 24h price change percentage
- 24h high/low prices
- Market cap
- Fully Diluted Valuation (FDV)
- Liquidity
- 24h volume on Binance Alpha
- Number of holders

## Implementation Details

### Files Modified

1. **src/utils/cexTokenFilter.js**
   - Enhanced `fetchBinanceTokens()` to store comprehensive metadata
   - Added `getBinanceAlphaInfo(symbol)` method to retrieve token details
   - Added `isBinanceAlphaExclusive(symbol)` helper method

2. **src/utils/monitor.js**
   - Updated alert logic to check if token is Binance Alpha exclusive
   - Provides specific skip reasons for non-exclusive tokens

3. **src/utils/telegram.js**
   - Retrieves Binance Alpha info using `getBinanceAlphaInfo()`
   - Formats and displays comprehensive token information
   - Shows special tags (BN Exclusive, Hot, CEX Listed)

4. **config/config.js**
   - Updated comments to clarify filtering behavior

## Test Scripts

### Test Binance Alpha Info Display
```bash
node test-binance-alpha-info.js
```
Shows how Binance Alpha information is displayed for various tokens.

### Test Filtering Logic
```bash
node test-binance-alpha-filter.js
```
Tests which tokens are considered Binance Alpha exclusive.

### Find All Binance Alpha Exclusive Tokens
```bash
node find-binance-alpha-exclusive.js
```
Generates a list of all tokens on Binance Alpha but not on Upbit/Bithumb.

## Telegram Alert Format

```
🚀 VOLUME SPIKE ALERT! [🟡 BINANCE ALPHA]

Token: `ENSO/USDT`

🟡 Binance Alpha Info: 🔥
• Listed: 10/14/2025, 21:00 (UTC+7)
• Chain: BSC
• Holders: 9,997 (CEX: ENSO)
• Market Cap: $39.13M
• FDV: $241.99M
• Liquidity: $656.36K
• 24h Vol (BA): $0.58M
• 24h Change (BA): -13.58%

📊 Volume (M5 Candles):
• Previous: $100,000
• Current: $450,000
• Change: +350% ✅

📈 Price Change:
• Previous: $1.850000
• Current: $1.900355
• Change: +2.72%

⚙️ Alert Conditions Met:
✅ Volume spike: ≥300%
✅ Price change: >1%

🔗 Gate: Spot | Futures
🔗 Kucoin: Spot

⏰ 10/18/2025, 14:30:00 (UTC+7)
```

## Configuration

The bot automatically filters tokens based on:
- Must be on Binance Alpha
- Must NOT be on Upbit
- Must NOT be on Bithumb
- Must meet volume spike criteria (>300% volume increase, >1% price change)

No additional configuration needed - the filtering is automatic!

## Benefits

1. **Focus on early opportunities**: Track new tokens before they hit major Korean exchanges
2. **Rich context**: Full Binance Alpha data helps with decision making
3. **Automatic filtering**: No manual maintenance of token lists needed
4. **Clear visibility**: See exactly why tokens are tracked or skipped
5. **Multiple data sources**: Compare Binance Alpha data with Gate.io trading data
