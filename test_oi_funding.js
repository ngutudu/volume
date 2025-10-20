require('dotenv').config();
const config = require('./config/config');
const GateTracker = require('./src/exchanges/gate');
const BybitTracker = require('./src/exchanges/bybit');

/**
 * Test script to verify OI and Funding Rate fetching from Gate.io and Bybit
 */

async function testExchangeData() {
  console.log('='.repeat(70));
  console.log('Testing OI and Funding Rate Data from Exchanges');
  console.log('='.repeat(70));

  // Test symbols
  const testSymbols = [
    'BTC/USDT',
    'ETH/USDT',
    'RVV/USDT'
  ];

  // Initialize Gate.io tracker
  console.log('\n🟢 Initializing Gate.io Tracker...\n');
  const gateTracker = new GateTracker(
    config.exchanges.gate,
    config.coinMarketCap.apiKey,
    config.timeframe
  );

  // Initialize Bybit tracker
  console.log('🟣 Initializing Bybit Tracker...\n');
  const bybitTracker = new BybitTracker(
    { apiKey: '', secret: '' }, // No API keys needed for public data
    config.coinMarketCap.apiKey,
    config.timeframe
  );

  // Test each symbol
  for (const symbol of testSymbols) {
    console.log('\n' + '='.repeat(70));
    console.log(`Testing Symbol: ${symbol}`);
    console.log('='.repeat(70));

    // Test Gate.io
    console.log('\n📊 Gate.io Data:');
    console.log('-'.repeat(70));
    try {
      const gateData = await gateTracker.getM15Volume(symbol);

      console.log(`✅ Exchange: ${gateData.exchange}`);
      console.log(`✅ Symbol: ${gateData.symbol}`);
      console.log(`✅ Timeframe: ${gateData.timeframe}`);

      console.log('\n💰 Current Candle:');
      console.log(`   Price: $${gateData.current.close}`);
      console.log(`   Volume: ${gateData.current.volume.toLocaleString()} ${symbol.split('/')[0]}`);
      console.log(`   Volume USDT: $${gateData.current.volumeUSDT.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`);

      if (gateData.current.openInterest !== null) {
        console.log(`   Open Interest: ${gateData.current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts`);
      } else {
        console.log(`   Open Interest: No futures market available`);
      }

      if (gateData.fundingRate !== null) {
        const fundingRatePercent = (gateData.fundingRate * 100).toFixed(4);
        console.log(`   Funding Rate: ${fundingRatePercent}%`);
      } else {
        console.log(`   Funding Rate: No futures market available`);
      }

      if (gateData.indicators) {
        console.log('\n📈 Technical Indicators:');
        if (gateData.indicators.rsi !== null) {
          console.log(`   RSI(14): ${gateData.indicators.rsi.toFixed(2)}`);
        }
        if (gateData.indicators.macd && gateData.indicators.macd.macd !== null) {
          console.log(`   MACD: ${gateData.indicators.macd.macd.toFixed(6)}`);
        }
      }

    } catch (error) {
      console.error(`❌ Gate.io Error for ${symbol}: ${error.message}`);
    }

    // Test Bybit
    console.log('\n📊 Bybit Data:');
    console.log('-'.repeat(70));
    try {
      const bybitData = await bybitTracker.getM15Volume(symbol);

      console.log(`✅ Exchange: ${bybitData.exchange}`);
      console.log(`✅ Symbol: ${bybitData.symbol}`);
      console.log(`✅ Timeframe: ${bybitData.timeframe}`);

      console.log('\n💰 Current Candle:');
      console.log(`   Price: $${bybitData.current.close}`);
      console.log(`   Volume: ${bybitData.current.volume.toLocaleString()} ${symbol.split('/')[0]}`);
      console.log(`   Volume USDT: $${bybitData.current.volumeUSDT.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`);

      if (bybitData.current.openInterest !== null) {
        console.log(`   Open Interest: ${bybitData.current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts`);
      } else {
        console.log(`   Open Interest: No futures market available`);
      }

      if (bybitData.fundingRate !== null) {
        const fundingRatePercent = (bybitData.fundingRate * 100).toFixed(4);
        console.log(`   Funding Rate: ${fundingRatePercent}%`);
      } else {
        console.log(`   Funding Rate: No futures market available`);
      }

      if (bybitData.indicators) {
        console.log('\n📈 Technical Indicators:');
        if (bybitData.indicators.rsi !== null) {
          console.log(`   RSI(14): ${bybitData.indicators.rsi.toFixed(2)}`);
        }
        if (bybitData.indicators.macd && bybitData.indicators.macd.macd !== null) {
          console.log(`   MACD: ${bybitData.indicators.macd.macd.toFixed(6)}`);
        }
      }

    } catch (error) {
      console.error(`❌ Bybit Error for ${symbol}: ${error.message}`);
    }

    // Small delay between symbols to avoid rate limiting
    if (testSymbols.indexOf(symbol) < testSymbols.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('✅ Test Complete!');
  console.log('='.repeat(70));
  console.log('\n📝 Summary:');
  console.log('- OI data should show number of open contracts');
  console.log('- Funding Rate should be in percentage (e.g., 0.01% = slightly bullish)');
  console.log('- RSI should be between 0-100');
  console.log('- MACD can be positive (bullish) or negative (bearish)');
  console.log('='.repeat(70) + '\n');
}

// Run the test
testExchangeData().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
