require('dotenv').config();
const GateTracker = require('./src/exchanges/gate');

async function testHasFutures() {
  console.log('=== Testing Gate.io Futures Check ===\n');

  const config = {
    apiKey: process.env.GATE_API_KEY || '',
    secret: process.env.GATE_SECRET || ''
  };

  const gateTracker = new GateTracker(config);

  // Test symbols - common pairs that should have futures
  const testSymbols = [
    'BTC/USDT',
    'ETH/USDT',
    'SOL/USDT',
    'DOGE/USDT',
    'XRP/USDT'
  ];

  console.log('Testing common pairs for futures availability:\n');

  for (const symbol of testSymbols) {
    try {
      const hasFutures = await gateTracker.hasFutures(symbol);
      console.log(`${symbol.padEnd(15)} -> ${hasFutures ? '✓ Has futures' : '✗ No futures'}`);
    } catch (error) {
      console.log(`${symbol.padEnd(15)} -> Error: ${error.message}`);
    }
  }

  console.log('\n=== Test Complete ===');
}

// Run the test
testHasFutures().catch(console.error);
