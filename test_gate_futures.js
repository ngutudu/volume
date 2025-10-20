require('dotenv').config();
const CEXTokenFilter = require('./src/utils/cexTokenFilter');

/**
 * Test script to check if tokens have futures pairs on Gate.io
 * and verify that tokens without futures are ignored
 */

async function testGateFuturesFiltering() {
  console.log('='.repeat(70));
  console.log('Testing Gate.io Futures Pair Filtering');
  console.log('='.repeat(70));

  const filter = new CEXTokenFilter();

  console.log('\n📥 Fetching Gate.io data...\n');

  // Fetch Gate.io data
  await Promise.all([
    filter.ensureFreshCache('gateSpot'),
    filter.ensureFreshCache('gateFutures')
  ]);

  console.log('✅ Data fetched!\n');

  // Test tokens - mix of spot-only and futures-enabled tokens
  const testTokens = [
    // Major coins (should have futures)
    'BTC/USDT',
    'ETH/USDT',
    'SOL/USDT',
    'BNB/USDT',

    // Binance Alpha tokens
    'RVV/USDT',
    'U/USDT',
    'RECALL/USDT',
    'ENSO/USDT',
    'CUDIS/USDT',

    // Other tokens to test
    'DOGE/USDT',
    'PEPE/USDT',
    'SHIB/USDT',

    // Likely spot-only tokens
    'XYZ/USDT',
    'TEST/USDT'
  ];

  console.log('🔍 Testing tokens for Gate.io Futures availability:\n');
  console.log('='.repeat(70));

  const results = {
    hasFutures: [],
    spotOnly: [],
    notOnGate: []
  };

  for (const symbol of testTokens) {
    console.log(`\n📊 Token: ${symbol}`);
    console.log('-'.repeat(70));

    const baseToken = symbol.split('/')[0];

    try {
      const onGateSpot = await filter.isTokenOnExchange(symbol, 'gateSpot');
      const onGateFutures = await filter.isTokenOnExchange(symbol, 'gateFutures');

      console.log(`   Gate.io Spot:    ${onGateSpot ? '✅ YES' : '❌ NO'}`);
      console.log(`   Gate.io Futures: ${onGateFutures ? '✅ YES' : '❌ NO'}`);

      // Determine status
      let status = '';
      let willAlert = false;

      if (!onGateSpot && !onGateFutures) {
        status = '❌ Not available on Gate.io';
        results.notOnGate.push(symbol);
      } else if (onGateSpot && !onGateFutures) {
        status = '⚠️  SPOT ONLY - No futures pair';
        results.spotOnly.push(symbol);
      } else if (onGateFutures) {
        status = '✅ HAS FUTURES PAIR';
        willAlert = true;
        results.hasFutures.push(symbol);
      }

      console.log(`\n   Status: ${status}`);

      // Show if bot will send alert (assuming requireFuturesPair: true)
      if (willAlert) {
        console.log(`   🚀 Bot WILL send alert (has futures pair)`);
      } else {
        console.log(`   🚫 Bot will SKIP (no futures pair or not on Gate.io)`);
      }

    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
    }
  }

  // Summary
  console.log('\n' + '='.repeat(70));
  console.log('📊 SUMMARY');
  console.log('='.repeat(70));

  console.log(`\n✅ Tokens WITH Futures (${results.hasFutures.length}):`);
  if (results.hasFutures.length > 0) {
    results.hasFutures.forEach(token => {
      console.log(`   - ${token}`);
    });
  } else {
    console.log('   (none)');
  }

  console.log(`\n⚠️  Tokens SPOT ONLY - No Futures (${results.spotOnly.length}):`);
  if (results.spotOnly.length > 0) {
    results.spotOnly.forEach(token => {
      console.log(`   - ${token}`);
    });
  } else {
    console.log('   (none)');
  }

  console.log(`\n❌ Tokens NOT on Gate.io (${results.notOnGate.length}):`);
  if (results.notOnGate.length > 0) {
    results.notOnGate.forEach(token => {
      console.log(`   - ${token}`);
    });
  } else {
    console.log('   (none)');
  }

  console.log('\n' + '='.repeat(70));
  console.log('⚙️  CONFIG SETTING');
  console.log('='.repeat(70));

  const config = require('./config/config');
  const requireFutures = config.volumeSpike.requireFuturesPair;

  console.log(`\nrequireFuturesPair: ${requireFutures}`);

  if (requireFutures) {
    console.log('\n✅ Bot is configured to ONLY alert for tokens with futures pairs');
    console.log(`   - ${results.hasFutures.length} tokens will trigger alerts`);
    console.log(`   - ${results.spotOnly.length + results.notOnGate.length} tokens will be ignored`);
  } else {
    console.log('\n⚠️  Bot is configured to alert for ALL tokens (including spot-only)');
    console.log(`   - ${results.hasFutures.length + results.spotOnly.length} tokens will trigger alerts`);
  }

  console.log('\n' + '='.repeat(70));
  console.log('📝 IMPLEMENTATION STATUS');
  console.log('='.repeat(70));
  console.log('\n⚠️  Current Status:');
  console.log('   - requireFuturesPair setting exists in config ✅');
  console.log('   - Gate.io futures cache is populated ✅');
  console.log('   - Monitor does NOT yet check futures requirement ❌');
  console.log('\n💡 Next Step:');
  console.log('   - Need to add futures pair check in monitor.js');
  console.log('   - Check will be added before sending Telegram alerts');

  console.log('\n' + '='.repeat(70));

  // Show cache stats
  const status = filter.getStatus();
  console.log('\n📊 Cache Status:');
  console.log(`   Gate Spot:    ${status.gateSpot.tokensCount} tokens`);
  console.log(`   Gate Futures: ${status.gateFutures.tokensCount} tokens`);
  console.log('='.repeat(70) + '\n');
}

// Run the test
testGateFuturesFiltering().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
