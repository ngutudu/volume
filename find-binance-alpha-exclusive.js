const CEXTokenFilter = require('./src/utils/cexTokenFilter');
const fs = require('fs');
const path = require('path');

async function findBinanceAlphaExclusive() {
  console.log('🔍 Finding Binance Alpha exclusive tokens...\n');
  console.log('(Tokens on Binance Alpha but NOT on Upbit or Bithumb)\n');

  const filter = new CEXTokenFilter();

  // Fetch all exchange data
  console.log('📥 Fetching data from exchanges...');
  await filter.forceRefreshAll();

  const status = filter.getStatus();
  console.log(`\n📊 Exchange Status:`);
  console.log(`   Binance Alpha: ${status.binance.tokensCount} tokens`);
  console.log(`   Upbit: ${status.upbit.tokensCount} tokens`);
  console.log(`   Bithumb: ${status.bithumb.tokensCount} tokens`);

  // Get all tokens from each exchange
  const binanceTokens = Array.from(filter.caches.binance);
  const upbitTokens = new Set(filter.caches.upbit);
  const bithumbTokens = new Set(filter.caches.bithumb);

  // Find tokens ONLY on Binance Alpha (not on Upbit or Bithumb)
  const exclusiveTokens = binanceTokens.filter(token => {
    return !upbitTokens.has(token) && !bithumbTokens.has(token);
  });

  console.log(`\n✨ Found ${exclusiveTokens.length} Binance Alpha exclusive tokens!\n`);

  // Sort alphabetically
  exclusiveTokens.sort();

  console.log('📝 Binance Alpha Exclusive Tokens:');
  console.log('━'.repeat(60));

  // Display in columns
  const columns = 5;
  for (let i = 0; i < exclusiveTokens.length; i += columns) {
    const row = exclusiveTokens.slice(i, i + columns);
    console.log(row.map(t => t.padEnd(12)).join(' '));
  }

  console.log('\n' + '━'.repeat(60));

  // Get tokens with listing time
  const tokensWithTime = [];
  for (const token of exclusiveTokens) {
    const meta = filter.metadata.binance.get(token);
    if (meta && meta.listingTime) {
      const listingDate = new Date(meta.listingTime);
      const utc7Date = new Date(listingDate.getTime() + (7 * 60 * 60 * 1000));
      tokensWithTime.push({
        symbol: token,
        listingTime: meta.listingTime,
        listingDateUTC7: utc7Date.toLocaleString('en-US', {
          timeZone: 'Asia/Bangkok',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        })
      });
    }
  }

  // Sort by listing time (newest first)
  tokensWithTime.sort((a, b) => b.listingTime - a.listingTime);

  console.log(`\n📅 Recent Listings (with timestamps):`);
  console.log('━'.repeat(60));
  tokensWithTime.slice(0, 20).forEach((token, i) => {
    console.log(`${(i + 1).toString().padStart(2)}. ${token.symbol.padEnd(12)} Listed: ${token.listingDateUTC7} (UTC+7)`);
  });

  // Generate config format
  console.log('\n\n📋 Copy this to your config.js favoriteTokens array:');
  console.log('━'.repeat(60));
  console.log('  favoriteTokens: [');

  // Format with 8 tokens per line for readability
  const tokensPerLine = 8;
  for (let i = 0; i < exclusiveTokens.length; i += tokensPerLine) {
    const line = exclusiveTokens.slice(i, i + tokensPerLine);
    const formatted = line.map(t => `'${t}'`).join(', ');
    console.log(`    ${formatted}${i + tokensPerLine < exclusiveTokens.length ? ',' : ''}`);
  }

  console.log('  ],');
  console.log('━'.repeat(60));

  // Save to file
  const outputFile = path.join(__dirname, 'binance-alpha-exclusive-tokens.txt');
  const fileContent = `Binance Alpha Exclusive Tokens (${exclusiveTokens.length} total)
Generated: ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' })} (UTC+7)

Tokens on Binance Alpha but NOT on Upbit or Bithumb:
${exclusiveTokens.join(', ')}

Config format:
favoriteTokens: [
${exclusiveTokens.map(t => `  '${t}'`).join(',\n')}
],

Recent listings with timestamps:
${tokensWithTime.slice(0, 20).map((t, i) => `${i + 1}. ${t.symbol} - ${t.listingDateUTC7} (UTC+7)`).join('\n')}
`;

  fs.writeFileSync(outputFile, fileContent);
  console.log(`\n💾 Full list saved to: ${outputFile}\n`);

  return exclusiveTokens;
}

findBinanceAlphaExclusive().catch(console.error);
