require('dotenv').config();
const CEXTokenFilter = require('./src/utils/cexTokenFilter');

async function testBinanceAlphaFilter() {
  console.log('=== Testing Binance Alpha Exclusive Filter ===\n');

  const filter = new CEXTokenFilter();

  // Fetch data from all exchanges
  console.log('📥 Fetching data from all exchanges...\n');
  await filter.forceRefreshAll();

  const status = filter.getStatus();
  console.log('📊 Exchange Status:');
  console.log(`   Binance Alpha: ${status.binance.tokensCount} tokens`);
  console.log(`   Upbit: ${status.upbit.tokensCount} tokens`);
  console.log(`   Bithumb: ${status.bithumb.tokensCount} tokens\n`);

  // Test symbols
  const testSymbols = [
    'BTC/USDT',    // Should be on all exchanges (not exclusive)
    'ETH/USDT',    // Should be on all exchanges (not exclusive)
    'ENSO/USDT',   // Should be Binance Alpha exclusive
    'U/USDT',      // Should be Binance Alpha exclusive
    'RECALL/USDT', // Should be Binance Alpha exclusive
    'XRP/USDT',    // Likely on Upbit/Bithumb (not exclusive)
  ];

  console.log('Testing tokens for Binance Alpha exclusivity:\n');
  console.log('─'.repeat(80));

  for (const symbol of testSymbols) {
    try {
      const [isExclusive, isOnBinance, isOnUpbit, isOnBithumb] = await Promise.all([
        filter.isBinanceAlphaExclusive(symbol),
        filter.isTokenOnExchange(symbol, 'binance'),
        filter.isTokenOnExchange(symbol, 'upbit'),
        filter.isTokenOnExchange(symbol, 'bithumb')
      ]);

      const status = isExclusive ? '✓ EXCLUSIVE' : '✗ Not exclusive';
      const exchanges = [];
      if (isOnBinance) exchanges.push('Binance');
      if (isOnUpbit) exchanges.push('Upbit');
      if (isOnBithumb) exchanges.push('Bithumb');

      console.log(`${symbol.padEnd(15)} -> ${status.padEnd(20)} (${exchanges.join(', ')})`);
    } catch (error) {
      console.log(`${symbol.padEnd(15)} -> Error: ${error.message}`);
    }
  }

  console.log('─'.repeat(80));

  // Count total Binance Alpha exclusive tokens
  console.log('\n📊 Summary:');
  const binanceTokens = Array.from(filter.caches.binance);
  let exclusiveCount = 0;

  for (const token of binanceTokens) {
    const symbol = `${token}/USDT`;
    const isExclusive = await filter.isBinanceAlphaExclusive(symbol);
    if (isExclusive) {
      exclusiveCount++;
    }
  }

  console.log(`Total Binance Alpha tokens: ${binanceTokens.length}`);
  console.log(`Binance Alpha exclusive tokens: ${exclusiveCount}`);
  console.log(`Tokens also on Upbit/Bithumb: ${binanceTokens.length - exclusiveCount}`);

  console.log('\n=== Test Complete ===');
}

// Run the test
testBinanceAlphaFilter().catch(console.error);
