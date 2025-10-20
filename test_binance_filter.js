require('dotenv').config();
const CEXTokenFilter = require('./src/utils/cexTokenFilter');

/**
 * Test script to verify if bot ignores Binance Spot tokens
 */

async function testBinanceFiltering() {
  console.log('='.repeat(70));
  console.log('Testing Binance Alpha vs Binance Spot Filtering');
  console.log('='.repeat(70));

  const filter = new CEXTokenFilter();

  console.log('\n📥 Fetching exchange data...\n');

  // Force refresh all caches
  await filter.forceRefreshAll();

  console.log('✅ Data fetched!\n');

  // Test tokens
  const testTokens = [
    'BTC/USDT',   // On Binance Spot
    'ETH/USDT',   // On Binance Spot
    'SOL/USDT',   // On Binance Spot
    'RVV/USDT',   // Might be Binance Alpha only
    'U/USDT',     // Binance Alpha exclusive (from your favorites)
    'RECALL/USDT', // Binance Alpha exclusive (from your favorites)
    'ENSO/USDT',  // Binance Alpha exclusive (from your favorites)
    'CUDIS/USDT'  // Binance Alpha exclusive (from your favorites)
  ];

  console.log('🔍 Testing tokens:\n');
  console.log('='.repeat(70));

  for (const symbol of testTokens) {
    console.log(`\n📊 Token: ${symbol}`);
    console.log('-'.repeat(70));

    const baseToken = symbol.split('/')[0];

    try {
      // Check each exchange
      const [onBinanceAlpha, onBinanceSpot, onUpbit, onBithumb] = await Promise.all([
        filter.isTokenOnExchange(symbol, 'binance'),
        filter.isTokenOnExchange(symbol, 'binanceSpot'),
        filter.isTokenOnExchange(symbol, 'upbit'),
        filter.isTokenOnExchange(symbol, 'bithumb')
      ]);

      console.log(`   Binance Alpha: ${onBinanceAlpha ? '✅ YES' : '❌ NO'}`);
      console.log(`   Binance Spot:  ${onBinanceSpot ? '✅ YES' : '❌ NO'}`);
      console.log(`   Upbit:         ${onUpbit ? '✅ YES' : '❌ NO'}`);
      console.log(`   Bithumb:       ${onBithumb ? '✅ YES' : '❌ NO'}`);

      // Check if it's Binance Alpha exclusive
      const isExclusive = await filter.isBinanceAlphaExclusive(symbol);
      console.log(`\n   🎯 Binance Alpha Exclusive: ${isExclusive ? '✅ YES' : '❌ NO'}`);

      // Determine if bot will alert for this token
      const willAlert = isExclusive;

      if (willAlert) {
        console.log(`   🚀 Bot will SEND ALERT for this token`);
      } else {
        console.log(`   🚫 Bot will SKIP this token`);

        // Explain why
        if (!onBinanceAlpha) {
          console.log(`      Reason: Not on Binance Alpha`);
        } else if (onBinanceSpot) {
          console.log(`      Reason: On Binance Spot (not Alpha exclusive)`);
        } else if (onUpbit) {
          console.log(`      Reason: Listed on Upbit`);
        } else if (onBithumb) {
          console.log(`      Reason: Listed on Bithumb`);
        }
      }

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('📝 Summary');
  console.log('='.repeat(70));
  console.log('\n📌 Bot Filtering Logic:');
  console.log('   1. Token MUST be on Binance Alpha');
  console.log('   2. Token must NOT be on Upbit');
  console.log('   3. Token must NOT be on Bithumb');
  console.log('   4. Binance Spot status is NOT checked in isBinanceAlphaExclusive()');
  console.log('\n⚠️  IMPORTANT FINDING:');
  console.log('   - The bot checks "binance" (Binance Alpha API)');
  console.log('   - The bot does NOT filter out Binance Spot tokens!');
  console.log('   - If a token is on Binance Alpha (even if also on Spot), it can trigger alerts');
  console.log('   - The only exclusions are Upbit and Bithumb');
  console.log('\n' + '='.repeat(70));

  // Show cache status
  console.log('\n📊 Cache Status:');
  const status = filter.getStatus();
  console.log(JSON.stringify(status, null, 2));
  console.log('\n' + '='.repeat(70));
}

// Run the test
testBinanceFiltering().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
