/**
 * Test script for uptrend detection with technical indicators
 *
 * This script tests:
 * 1. EMA, RSI, MACD calculations
 * 2. Uptrend detection algorithm
 * 3. Integration with exchange data fetchers
 */

require('dotenv').config();
const config = require('./config/config');
const GateTracker = require('./src/exchanges/gate');
const BybitTracker = require('./src/exchanges/bybit');
const TechnicalIndicators = require('./src/utils/technicalIndicators');

async function testUptrendDetection() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('🧪 UPTREND DETECTION TEST');
  console.log('═══════════════════════════════════════════════════════════\n');

  // Test token - you can change this to test different tokens
  const testSymbol = process.argv[2] || 'BTC/USDT';

  console.log(`📊 Testing with: ${testSymbol}`);
  console.log(`⏱️  Timeframe: ${config.timeframe}\n`);

  // Initialize trackers
  const gateTracker = new GateTracker(
    config.exchanges.gate,
    config.coinMarketCap.apiKey,
    config.timeframe
  );

  try {
    console.log('🔍 Fetching data from Gate.io...\n');
    const data = await gateTracker.getM15Volume(testSymbol);

    if (data.error) {
      console.error(`❌ Error: ${data.error}`);
      return;
    }

    console.log('✅ Data fetched successfully!\n');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📈 TECHNICAL INDICATORS');
    console.log('═══════════════════════════════════════════════════════════\n');

    // Display indicators
    if (data.indicators) {
      console.log('📊 EMAs:');
      console.log(`   • EMA(9):   ${data.indicators.ema9?.toFixed(6) || 'N/A'}`);
      console.log(`   • EMA(21):  ${data.indicators.ema21?.toFixed(6) || 'N/A'}`);
      console.log(`   • EMA(50):  ${data.indicators.ema50?.toFixed(6) || 'N/A'}`);
      console.log(`   • EMA(200): ${data.indicators.ema200?.toFixed(6) || 'N/A'}\n`);

      console.log('📊 Oscillators:');
      console.log(`   • RSI(14):  ${data.indicators.rsi?.toFixed(2) || 'N/A'}`);
      if (data.indicators.rsi) {
        const rsiStatus = data.indicators.rsi > 70
          ? '🔥 Overbought'
          : data.indicators.rsi > 50
            ? '💪 Bullish'
            : data.indicators.rsi > 30
              ? '📉 Bearish'
              : '❄️  Oversold';
        console.log(`              ${rsiStatus}\n`);
      }

      if (data.indicators.macd) {
        console.log('📊 MACD:');
        console.log(`   • MACD:      ${data.indicators.macd.macd?.toFixed(8) || 'N/A'}`);
        console.log(`   • Signal:    ${data.indicators.macd.signal?.toFixed(8) || 'N/A'}`);
        console.log(`   • Histogram: ${data.indicators.macd.histogram?.toFixed(8) || 'N/A'}`);
        if (data.indicators.macd.histogram !== null) {
          const macdStatus = data.indicators.macd.histogram > 0 ? '🟢 Bullish' : '🔴 Bearish';
          console.log(`              ${macdStatus}\n`);
        }
      }
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('🎯 UPTREND ANALYSIS');
    console.log('═══════════════════════════════════════════════════════════\n');

    // Display uptrend analysis
    if (data.uptrend) {
      const { isUptrend, confidence, strength, signals, indicators } = data.uptrend;

      const trendEmoji = isUptrend
        ? (strength === 'STRONG' ? '🚀' : '📈')
        : '📉';

      console.log(`${trendEmoji} TREND STATUS: ${isUptrend ? strength + ' UPTREND' : 'NO UPTREND'}`);
      console.log(`   Confidence: ${confidence}%\n`);

      console.log('🔍 Signal Breakdown:');
      console.log(`   ✅ EMA Alignment:       ${signals.emaAlignment ? '✓' : '✗'}`);
      console.log(`   ✅ Price > EMA(9):      ${signals.priceAboveEMA9 ? '✓' : '✗'}`);
      console.log(`   ✅ Price > EMA(21):     ${signals.priceAboveEMA21 ? '✓' : '✗'}`);
      console.log(`   ✅ Price > EMA(50):     ${signals.priceAboveEMA50 ? '✓' : '✗'}`);
      console.log(`   ✅ RSI Bullish (50-70): ${signals.rsiBullish ? '✓' : '✗'}`);
      console.log(`   ✅ RSI Not Overbought:  ${signals.rsiNotOverbought ? '✓' : '✗'}`);
      console.log(`   ✅ MACD Bullish:        ${signals.macdBullish ? '✓' : '✗'}`);
      console.log(`   ✅ MACD Rising:         ${signals.macdRising ? '✓' : '✗'}`);
      console.log(`   ✅ Higher Lows:         ${signals.higherLows ? '✓' : '✗'}\n`);

      if (indicators && indicators.currentPrice) {
        console.log('💡 Current Price Analysis:');
        console.log(`   Current Price: $${indicators.currentPrice.toFixed(6)}`);
        if (indicators.ema9) {
          const diffFromEMA9 = ((indicators.currentPrice - indicators.ema9) / indicators.ema9 * 100);
          const emaStatus = diffFromEMA9 > 0 ? '✅' : '❌';
          console.log(`   vs EMA(9):     ${emaStatus} ${diffFromEMA9 > 0 ? '+' : ''}${diffFromEMA9.toFixed(2)}%`);
        }
        if (indicators.ema21) {
          const diffFromEMA21 = ((indicators.currentPrice - indicators.ema21) / indicators.ema21 * 100);
          const emaStatus = diffFromEMA21 > 0 ? '✅' : '❌';
          console.log(`   vs EMA(21):    ${emaStatus} ${diffFromEMA21 > 0 ? '+' : ''}${diffFromEMA21.toFixed(2)}%`);
        }
        console.log();
      }

      console.log('📋 RECOMMENDATION:');
      if (isUptrend && strength === 'STRONG' && confidence >= 70) {
        console.log('   🚀 STRONG BUY SIGNAL - All systems go!');
      } else if (isUptrend && strength === 'MODERATE') {
        console.log('   📈 MODERATE BUY - Consider entry with caution');
      } else if (!isUptrend && confidence < 30) {
        console.log('   ⚠️  BEARISH - Avoid or consider short positions');
      } else {
        console.log('   ➡️  NEUTRAL - Wait for clearer signals');
      }
      console.log();
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 VOLUME & PRICE DATA');
    console.log('═══════════════════════════════════════════════════════════\n');

    console.log(`Previous Candle:`);
    console.log(`   Price:  $${data.previous.close?.toFixed(6)}`);
    console.log(`   Volume: $${data.previous.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0 })}\n`);

    console.log(`Current Candle:`);
    console.log(`   Price:  $${data.current.close?.toFixed(6)}`);
    console.log(`   Volume: $${data.current.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0 })}\n`);

    if (data.comparison) {
      const priceChange = data.current.close - data.previous.close;
      const priceChangePercent = (priceChange / data.previous.close) * 100;
      const priceEmoji = priceChangePercent > 0 ? '📈' : '📉';

      console.log(`Change:`);
      console.log(`   ${priceEmoji} Price:  ${priceChangePercent > 0 ? '+' : ''}${priceChangePercent.toFixed(2)}%`);
      console.log(`   📊 Volume: ${data.comparison.volumeChangePercentUSDT > 0 ? '+' : ''}${data.comparison.volumeChangePercentUSDT.toFixed(2)}%\n`);
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('✅ TEST COMPLETED SUCCESSFULLY');
    console.log('═══════════════════════════════════════════════════════════\n');

  } catch (error) {
    console.error(`\n❌ Error during test: ${error.message}`);
    console.error(error.stack);
  }
}

// Run test
console.log('Starting uptrend detection test...\n');
testUptrendDetection().then(() => {
  console.log('Test finished.');
  process.exit(0);
}).catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
