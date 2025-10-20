require('dotenv').config();
const ccxt = require('ccxt');
const axios = require('axios');

/**
 * Test script to fetch funding rate for RVV_USDT on Gate.io
 */

async function testGateFundingRate() {
  console.log('='.repeat(60));
  console.log('Testing Gate.io Funding Rate for RVV_USDT');
  console.log('='.repeat(60));

  // Method 1: Using CCXT
  console.log('\n📊 Method 1: Using CCXT Library\n');
  try {
    const exchange = new ccxt.gate({
      apiKey: process.env.GATE_API_KEY || '',
      secret: process.env.GATE_API_SECRET || '',
      enableRateLimit: true,
      options: {
        defaultType: 'swap' // Use perpetual contracts
      }
    });

    const symbol = 'RVV/USDT:USDT'; // Perpetual contract format

    console.log(`Fetching funding rate for ${symbol}...`);

    // Fetch funding rate
    const fundingRate = await exchange.fetchFundingRate(symbol);

    console.log('\n✅ Funding Rate Data (CCXT):');
    console.log(JSON.stringify(fundingRate, null, 2));

    if (fundingRate.fundingRate !== undefined) {
      const ratePercent = (fundingRate.fundingRate * 100).toFixed(4);
      console.log(`\n💰 Current Funding Rate: ${ratePercent}%`);

      if (fundingRate.fundingDatetime) {
        console.log(`📅 Next Funding Time: ${fundingRate.fundingDatetime}`);
      }
    }
  } catch (error) {
    console.error('❌ CCXT Error:', error.message);
  }

  // Method 2: Using Gate.io REST API directly
  console.log('\n\n📊 Method 2: Using Gate.io REST API Directly\n');
  try {
    const symbol = 'RVV_USDT';
    const url = `https://api.gateio.ws/api/v4/futures/usdt/contracts/${symbol}`;

    console.log(`Fetching contract info from: ${url}`);

    const response = await axios.get(url);
    const data = response.data;

    console.log('\n✅ Contract Data (REST API):');
    console.log(JSON.stringify(data, null, 2));

    if (data.funding_rate !== undefined) {
      const fundingRate = parseFloat(data.funding_rate);
      const ratePercent = (fundingRate * 100).toFixed(4);

      console.log(`\n💰 Current Funding Rate: ${ratePercent}%`);
      console.log(`📊 Funding Rate Value: ${data.funding_rate}`);

      if (data.funding_next_apply) {
        const nextFundingTime = new Date(data.funding_next_apply * 1000);
        console.log(`📅 Next Funding Time: ${nextFundingTime.toISOString()}`);
        console.log(`⏰ Next Funding Time (Local): ${nextFundingTime.toLocaleString()}`);
      }

      if (data.funding_interval) {
        console.log(`⏱️  Funding Interval: ${data.funding_interval} seconds (${data.funding_interval / 3600} hours)`);
      }

      // Additional useful info
      if (data.mark_price !== undefined) {
        console.log(`📈 Mark Price: $${data.mark_price}`);
      }

      if (data.index_price !== undefined) {
        console.log(`📊 Index Price: $${data.index_price}`);
      }

      if (data.open_interest !== undefined) {
        console.log(`📦 Open Interest: ${parseFloat(data.open_interest).toLocaleString()} contracts`);
      }

      // Funding rate analysis
      console.log('\n📈 Analysis:');
      if (fundingRate > 0.01) {
        console.log('⚠️  High positive funding rate - Longs paying shorts (Market is bullish)');
      } else if (fundingRate < -0.01) {
        console.log('⚠️  High negative funding rate - Shorts paying longs (Market is bearish)');
      } else if (fundingRate > 0) {
        console.log('✅ Low positive funding rate - Slight bullish bias');
      } else if (fundingRate < 0) {
        console.log('✅ Low negative funding rate - Slight bearish bias');
      } else {
        console.log('⚖️  Neutral funding rate');
      }
    }
  } catch (error) {
    console.error('❌ REST API Error:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
  }

  // Method 3: Fetch funding rate history
  console.log('\n\n📊 Method 3: Funding Rate History\n');
  try {
    const symbol = 'RVV_USDT';
    const url = `https://api.gateio.ws/api/v4/futures/usdt/funding_rate`;

    console.log(`Fetching funding rate history for ${symbol}...`);

    const response = await axios.get(url, {
      params: {
        contract: symbol,
        limit: 5 // Get last 5 funding rates
      }
    });

    const history = response.data;

    console.log('\n✅ Funding Rate History (Last 5):');
    console.log(JSON.stringify(history, null, 2));

    if (history && history.length > 0) {
      console.log('\n📊 Historical Funding Rates:');
      history.forEach((entry, index) => {
        const rate = parseFloat(entry.r);
        const ratePercent = (rate * 100).toFixed(4);
        const time = new Date(entry.t * 1000).toLocaleString();
        console.log(`  ${index + 1}. ${time}: ${ratePercent}%`);
      });

      // Calculate average
      const avgRate = history.reduce((sum, entry) => sum + parseFloat(entry.r), 0) / history.length;
      const avgRatePercent = (avgRate * 100).toFixed(4);
      console.log(`\n📊 Average Funding Rate: ${avgRatePercent}%`);
    }
  } catch (error) {
    console.error('❌ History API Error:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('Test Complete');
  console.log('='.repeat(60));
}

// Run the test
testGateFundingRate().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
