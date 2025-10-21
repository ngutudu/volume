require('dotenv').config();
const FundingRateMonitor = require('./src/utils/fundingRateMonitor');
const config = require('./config/config');

/**
 * Test script to scan for extreme funding rates
 * This will:
 * 1. Find all pairs on Gate.io with funding rate >= +2.0% or <= -2.0%
 * 2. For each found pair, check if it exists on Binance and Bybit
 * 3. Display funding rate and settlement interval from all exchanges
 */

async function testFundingRateMonitor() {
  console.log('\n🚀 Testing Funding Rate Monitor\n');

  const monitor = new FundingRateMonitor(config);

  // Run a single scan
  console.log('Running single scan...\n');
  const results = await monitor.scanAllExchanges();

  console.log('\n📊 Summary:');
  console.log(`Found ${results.length} pairs with extreme funding rates on Gate.io`);

  if (results.length > 0) {
    console.log('\n🔍 Detailed Results:');
    results.forEach((result, index) => {
      console.log(`\n${index + 1}. ${result.symbol}`);
      console.log(`   Available on ${result.exchanges.length} exchange(s):`);
      result.exchanges.forEach(ex => {
        console.log(`   - ${ex.exchange}: ${ex.fundingRate}% (${ex.fundingInterval})`);
      });
    });
  }

  console.log('\n✅ Test complete!\n');
}

// Run the test
testFundingRateMonitor().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
