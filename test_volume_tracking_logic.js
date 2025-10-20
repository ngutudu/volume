require('dotenv').config();
const config = require('./config/config');
const GateTracker = require('./src/exchanges/gate');
const BybitTracker = require('./src/exchanges/bybit');

/**
 * Test to show volume tracking logic:
 * - Which exchanges are tracked
 * - Whether they track SPOT or FUTURES
 * - What data is collected
 */

async function showVolumeTrackingLogic() {
  console.log('='.repeat(80));
  console.log('VOLUME TRACKING LOGIC - Exchange Configuration');
  console.log('='.repeat(80));

  // Show which exchanges are initialized in index.js
  console.log('\n📊 EXCHANGES CONFIGURED IN BOT:');
  console.log('='.repeat(80));

  console.log('\n1️⃣  Gate.io Tracker');
  console.log('-'.repeat(80));
  console.log('   File: src/exchanges/gate.js');
  console.log('   Market Type: SPOT (line 95: defaultType: "spot")');
  console.log('   Purpose: Track SPOT market volume for price/volume alerts');
  console.log('   Data Fetched:');
  console.log('      • OHLCV (Open, High, Low, Close, Volume) - 30 candles');
  console.log('      • Volume in base currency');
  console.log('      • Volume in USDT');
  console.log('      • Open Interest (OI) - fetched separately via REST API');
  console.log('      • Funding Rate - fetched separately via REST API');
  console.log('      • RSI (14-period)');
  console.log('      • MACD (12/26 EMA)');

  console.log('\n2️⃣  Bybit Tracker');
  console.log('-'.repeat(80));
  console.log('   File: src/exchanges/bybit.js');
  console.log('   Market Type: FUTURES/PERPETUAL (line 10: defaultType: "linear")');
  console.log('   Status: ❌ NOT INITIALIZED IN index.js');
  console.log('   Note: Code exists but is not currently used in production');

  // Show actual configuration
  console.log('\n\n📋 CURRENT BOT CONFIGURATION:');
  console.log('='.repeat(80));

  const gateTracker = new GateTracker(
    config.exchanges.gate,
    config.coinMarketCap.apiKey,
    config.timeframe
  );

  console.log('\n✅ Active Exchange: Gate.io');
  console.log(`   Exchange Name: ${gateTracker.name}`);
  console.log(`   Timeframe: ${gateTracker.timeframe}`);
  console.log(`   Market Type: ${gateTracker.exchange.options.defaultType.toUpperCase()}`);
  console.log(`   API Enabled: ${config.exchanges.gate.enabled}`);

  // Test volume tracking
  console.log('\n\n🧪 TEST: Volume Tracking Example');
  console.log('='.repeat(80));

  const testSymbol = 'RVV/USDT';
  console.log(`\nTesting symbol: ${testSymbol}`);
  console.log(`Fetching data from Gate.io ${gateTracker.exchange.options.defaultType.toUpperCase()} market...`);

  try {
    const volumeData = await gateTracker.getM15Volume(testSymbol);

    console.log('\n✅ Data Successfully Fetched:');
    console.log('-'.repeat(80));
    console.log(`Exchange: ${volumeData.exchange}`);
    console.log(`Symbol: ${volumeData.symbol}`);
    console.log(`Timeframe: ${volumeData.timeframe}`);

    const baseToken = testSymbol.split('/')[0];
    const quoteToken = testSymbol.split('/')[1];

    console.log('\n📊 SPOT Volume Data (from OHLCV):');
    console.log(`   Previous Candle (Candle 1):`);
    console.log(`      Volume (${baseToken}): ${volumeData.previous.volume.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${baseToken}`);
    console.log(`      Volume (${quoteToken}): $${volumeData.previous.volumeUSDT.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`);
    console.log(`      Close Price: $${volumeData.previous.close}`);

    console.log(`\n   Current Candle (Candle 2):`);
    console.log(`      Volume (${baseToken}): ${volumeData.current.volume.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${baseToken}`);
    console.log(`      Volume (${quoteToken}): $${volumeData.current.volumeUSDT.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`);
    console.log(`      Close Price: $${volumeData.current.close}`);

    console.log(`\n   📈 Volume Comparison:`);
    console.log(`      Change (${baseToken}): ${volumeData.comparison.volumeChangePercent >= 0 ? '+' : ''}${volumeData.comparison.volumeChangePercent.toFixed(2)}%`);
    console.log(`      Change (${quoteToken}): ${volumeData.comparison.volumeChangePercentUSDT >= 0 ? '+' : ''}${volumeData.comparison.volumeChangePercentUSDT.toFixed(2)}%`);

    // Show actual volume differences
    const tokenVolumeDiff = volumeData.current.volume - volumeData.previous.volume;
    const usdtVolumeDiff = volumeData.current.volumeUSDT - volumeData.previous.volumeUSDT;
    console.log(`\n   📊 Absolute Change:`);
    console.log(`      ${baseToken}: ${tokenVolumeDiff >= 0 ? '+' : ''}${tokenVolumeDiff.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${baseToken}`);
    console.log(`      ${quoteToken}: ${usdtVolumeDiff >= 0 ? '+$' : '-$'}${Math.abs(usdtVolumeDiff).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`);

    console.log('\n📈 FUTURES Data (fetched via REST API separately):');
    if (volumeData.current.openInterest !== null) {
      console.log(`   Open Interest: ${volumeData.current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts`);
    } else {
      console.log(`   Open Interest: Not available`);
    }

    if (volumeData.fundingRate !== null) {
      console.log(`   Funding Rate: ${(volumeData.fundingRate * 100).toFixed(4)}%`);
    } else {
      console.log(`   Funding Rate: Not available`);
    }

    console.log('\n📊 Technical Indicators:');
    if (volumeData.indicators) {
      if (volumeData.indicators.rsi !== null) {
        console.log(`   RSI(14): ${volumeData.indicators.rsi.toFixed(2)}`);
      }
      if (volumeData.indicators.macd && volumeData.indicators.macd.macd !== null) {
        console.log(`   MACD: ${volumeData.indicators.macd.macd.toFixed(6)}`);
      }
    }

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
  }

  // Flow diagram
  console.log('\n\n📊 VOLUME TRACKING FLOW:');
  console.log('='.repeat(80));
  console.log(`
┌─────────────────────────────────────────────────────────────────────┐
│                          VOLUME TRACKING FLOW                        │
└─────────────────────────────────────────────────────────────────────┘

1. Bot Start (index.js)
   │
   ├─> Initialize Gate.io Tracker (SPOT market)
   │
   └─> Add to Volume Aggregator

2. Monitor Loop (every ${config.updateInterval / 1000} seconds)
   │
   ├─> For each token in config.tokens:
   │    │
   │    └─> Call gateTracker.getM15Volume(symbol)
   │         │
   │         ├─> Fetch OHLCV from SPOT market (30 candles, ${config.timeframe} timeframe)
   │         │   ├─> Get candle data (OHLC + Volume)
   │         │   ├─> Calculate volume in USDT
   │         │   └─> Calculate technical indicators (RSI, MACD)
   │         │
   │         ├─> Fetch OI + Funding Rate from FUTURES market (REST API)
   │         │   ├─> GET /api/v4/futures/usdt/contracts/{symbol}
   │         │   ├─> Extract position_size (OI)
   │         │   └─> Extract funding_rate
   │         │
   │         └─> Return combined data object

3. Check Alert Conditions
   │
   ├─> Volume spike > ${config.volumeSpike.thresholdPercent}%? ✓
   ├─> Price change > ${config.volumeSpike.minPriceChangePercent}%? ✓
   ├─> On Binance Alpha? ✓
   ├─> NOT on Upbit/Bithumb? ✓
   ├─> Has Gate futures pair? ✓
   │
   └─> Send Telegram Alert! 🚀

┌─────────────────────────────────────────────────────────────────────┐
│                        KEY INFORMATION                               │
└─────────────────────────────────────────────────────────────────────┘

✅ SPOT Volume:
   - Source: Gate.io SPOT market OHLCV
   - Used for: Price and volume spike detection
   - Why: Spot volume shows actual buying/selling activity

✅ FUTURES Data (OI + Funding):
   - Source: Gate.io FUTURES market REST API
   - Used for: Additional context in alerts
   - Why: Shows trader sentiment and position data

⚠️  Important Notes:
   - Bot tracks SPOT volume for alerts
   - Futures data is supplementary information
   - Both spot AND futures must exist for alert (if requireFuturesPair=true)
  `);

  console.log('\n📋 Summary:');
  console.log('='.repeat(80));
  console.log('Primary Volume Source:    Gate.io SPOT market');
  console.log('Additional Data:          Gate.io FUTURES (OI + Funding Rate)');
  console.log('Alert Trigger:            SPOT volume spike detection');
  console.log('Futures Requirement:      Token must have futures pair');
  console.log('Why Both Markets:         Spot = actual volume, Futures = context');
  console.log('='.repeat(80) + '\n');
}

// Run the test
showVolumeTrackingLogic().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
