require('dotenv').config();
const config = require('./config/config');
const GateTracker = require('./src/exchanges/gate');

/**
 * Simple test to compare token volume vs USDT volume
 */

async function testVolumeComparison() {
  console.log('='.repeat(80));
  console.log('Volume Comparison Test: Token Volume vs USDT Volume');
  console.log('='.repeat(80));

  const gateTracker = new GateTracker(
    config.exchanges.gate,
    config.coinMarketCap.apiKey,
    config.timeframe
  );

  // Test multiple symbols
  const testSymbols = [
    'BTC/USDT',
    'ETH/USDT',
    'RVV/USDT',
    'U/USDT',
    'PEPE/USDT'
  ];

  console.log(`\n📊 Fetching data for ${testSymbols.length} symbols...\n`);

  for (const symbol of testSymbols) {
    const baseToken = symbol.split('/')[0];
    const quoteToken = symbol.split('/')[1];

    console.log('='.repeat(80));
    console.log(`Symbol: ${symbol}`);
    console.log('='.repeat(80));

    try {
      const data = await gateTracker.getM15Volume(symbol);

      // Calculate percentage changes
      const tokenVolumeChange = data.comparison.volumeChangePercent;
      const usdtVolumeChange = data.comparison.volumeChangePercentUSDT;

      // Calculate absolute changes
      const tokenVolumeDiff = data.current.volume - data.previous.volume;
      const usdtVolumeDiff = data.current.volumeUSDT - data.previous.volumeUSDT;

      console.log(`\n📈 Previous Candle (Candle 1):`);
      console.log(`   ${baseToken} Volume:  ${data.previous.volume.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${baseToken}`);
      console.log(`   ${quoteToken} Volume: $${data.previous.volumeUSDT.toLocaleString('en-US', { maximumFractionDigits: 0 })}`);
      console.log(`   Price:        $${data.previous.close}`);

      console.log(`\n📈 Current Candle (Candle 2):`);
      console.log(`   ${baseToken} Volume:  ${data.current.volume.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${baseToken}`);
      console.log(`   ${quoteToken} Volume: $${data.current.volumeUSDT.toLocaleString('en-US', { maximumFractionDigits: 0 })}`);
      console.log(`   Price:        $${data.current.close}`);

      console.log(`\n📊 Volume Changes:`);
      console.log(`   ${baseToken}:  ${tokenVolumeChange >= 0 ? '+' : ''}${tokenVolumeChange.toFixed(2)}% (${tokenVolumeDiff >= 0 ? '+' : ''}${tokenVolumeDiff.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${baseToken})`);
      console.log(`   ${quoteToken}: ${usdtVolumeChange >= 0 ? '+' : ''}${usdtVolumeChange.toFixed(2)}% (${usdtVolumeDiff >= 0 ? '+$' : '-$'}${Math.abs(usdtVolumeDiff).toLocaleString('en-US', { maximumFractionDigits: 0 })})`);

      // Show why USDT might differ
      const priceDiff = data.current.close - data.previous.close;
      const priceChangePercent = (priceDiff / data.previous.close) * 100;

      console.log(`\n💡 Why the difference?`);
      console.log(`   Price Change: ${priceChangePercent >= 0 ? '+' : ''}${priceChangePercent.toFixed(2)}%`);
      if (Math.abs(tokenVolumeChange - usdtVolumeChange) > 1) {
        console.log(`   ⚠️  USDT volume accounts for price movement`);
        console.log(`   ${baseToken} volume = actual token traded`);
        console.log(`   ${quoteToken} volume = token traded × price`);
      } else {
        console.log(`   ✅ Both volumes show similar change (price stable)`);
      }

      // Alert simulation
      console.log(`\n🚨 Alert Check:`);
      if (usdtVolumeChange > 300) {
        console.log(`   🚀 WOULD TRIGGER ALERT! (${usdtVolumeChange.toFixed(2)}% > 300%)`);
      } else {
        console.log(`   ⏸️  No alert (${usdtVolumeChange.toFixed(2)}% < 300%)`);
      }

      console.log('');

      // Delay between requests
      await new Promise(resolve => setTimeout(resolve, 1000));

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}\n`);
    }
  }

  // Explanation
  console.log('\n' + '='.repeat(80));
  console.log('📚 UNDERSTANDING VOLUME METRICS');
  console.log('='.repeat(80));

  console.log(`
┌─────────────────────────────────────────────────────────────────────┐
│ Token Volume (e.g., RVV)                                             │
├─────────────────────────────────────────────────────────────────────┤
│ • Measures: Number of tokens traded                                 │
│ • Unit: Base currency (RVV, BTC, ETH, etc.)                        │
│ • Example: 1,000,000 RVV traded                                     │
│ • Use: Shows trading activity volume                                │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│ USDT Volume                                                          │
├─────────────────────────────────────────────────────────────────────┤
│ • Measures: Dollar value of tokens traded                           │
│ • Unit: USDT (US Dollar Tether)                                    │
│ • Calculation: Token Volume × Price                                 │
│ • Example: 1,000,000 RVV × $0.01 = $10,000 USDT                   │
│ • Use: Shows actual money flowing (normalized across tokens)        │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│ Why Bot Uses USDT Volume for Alerts                                 │
├─────────────────────────────────────────────────────────────────────┤
│ ✅ Normalized: Can compare across different tokens                  │
│ ✅ Money Flow: Shows actual dollar value entering/exiting           │
│ ✅ Price Impact: Accounts for price changes during volume spike     │
│                                                                      │
│ Example:                                                             │
│   • 1M RVV at $0.01 = $10k USDT                                    │
│   • 100 BTC at $100k = $10M USDT                                   │
│   Both can be compared using USDT value!                            │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│ When Do They Differ?                                                │
├─────────────────────────────────────────────────────────────────────┤
│ Token volume change = USDT volume change  →  Price is stable ✅     │
│ Token volume change ≠ USDT volume change  →  Price is moving ⚠️      │
│                                                                      │
│ Example:                                                             │
│   Previous: 1000 tokens × $1 = $1000 USDT                          │
│   Current:  2000 tokens × $1.50 = $3000 USDT                       │
│                                                                      │
│   Token Volume Change: +100% (1000 → 2000 tokens)                  │
│   USDT Volume Change:  +200% ($1000 → $3000)                       │
│   Why: Volume doubled AND price increased 50%!                      │
└─────────────────────────────────────────────────────────────────────┘
  `);

  console.log('='.repeat(80));
  console.log('✅ Test Complete!');
  console.log('='.repeat(80) + '\n');
}

// Run the test
testVolumeComparison().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
