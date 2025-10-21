const axios = require('axios');

async function checkTopFundingRates() {
  try {
    const response = await axios.get('https://api.gateio.ws/api/v4/futures/usdt/contracts');

    const sorted = response.data
      .filter(c => !c.in_delisting && c.type === 'direct')
      .map(c => ({
        symbol: c.name,
        rate: parseFloat(c.funding_rate) * 100
      }))
      .sort((a, b) => Math.abs(b.rate) - Math.abs(a.rate))
      .slice(0, 20);

    console.log('\nTop 20 highest funding rates on Gate.io:\n');
    sorted.forEach((s, i) => {
      const emoji = s.rate > 0 ? '📈' : '📉';
      console.log(`${i + 1}. ${emoji} ${s.symbol}: ${s.rate.toFixed(4)}%`);
    });

    console.log('\nPairs with |funding rate| >= 2.0%:\n');
    const extreme = sorted.filter(s => Math.abs(s.rate) >= 2.0);
    if (extreme.length === 0) {
      console.log('None found');
    } else {
      extreme.forEach((s, i) => {
        const emoji = s.rate > 0 ? '📈' : '📉';
        console.log(`${i + 1}. ${emoji} ${s.symbol}: ${s.rate.toFixed(4)}%`);
      });
    }
  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkTopFundingRates();
