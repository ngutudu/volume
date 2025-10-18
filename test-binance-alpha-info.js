require('dotenv').config();
const CEXTokenFilter = require('./src/utils/cexTokenFilter');

async function testBinanceAlphaInfo() {
  console.log('=== Testing Binance Alpha Info Display ===\n');

  const filter = new CEXTokenFilter();

  // Fetch Binance Alpha data
  console.log('📥 Fetching Binance Alpha data...\n');
  await filter.forceRefresh('binance');

  // Test tokens - common Binance Alpha tokens
  const testSymbols = [
    'ENSO/USDT',
    'RECALL/USDT',
    'U/USDT',
    'CUDIS/USDT',
    'BTC/USDT'  // This might not be on Binance Alpha
  ];

  console.log('Testing Binance Alpha information for tokens:\n');
  console.log('='.repeat(80));

  for (const symbol of testSymbols) {
    console.log(`\n📊 Token: ${symbol}`);
    console.log('─'.repeat(80));

    try {
      const info = await filter.getBinanceAlphaInfo(symbol);

      if (info) {
        console.log(`✓ Found on Binance Alpha!`);
        console.log(`\nBasic Info:`);
        console.log(`  Name: ${info.name || 'N/A'}`);
        console.log(`  Symbol: ${info.symbol || 'N/A'}`);
        console.log(`  Chain: ${info.chainName || 'N/A'}`);
        console.log(`  Contract: ${info.contractAddress || 'N/A'}`);
        console.log(`  Alpha ID: ${info.alphaId || 'N/A'}`);

        console.log(`\nListing Info:`);
        console.log(`  Listed: ${info.listingDate || 'N/A'} (UTC+7)`);
        console.log(`  CEX Listed: ${info.listingCex ? 'Yes (' + info.cexCoinName + ')' : 'No'}`);
        console.log(`  BN Exclusive: ${info.bnExclusiveState ? 'Yes 🔥' : 'No'}`);
        console.log(`  Hot Tag: ${info.hotTag ? 'Yes 🔥' : 'No'}`);

        console.log(`\nPrice Info:`);
        console.log(`  Current Price: $${info.price ? info.price.toFixed(8) : 'N/A'}`);
        console.log(`  24h Change: ${info.percentChange24h ? (info.percentChange24h > 0 ? '+' : '') + info.percentChange24h.toFixed(2) + '%' : 'N/A'}`);
        console.log(`  24h High: $${info.priceHigh24h ? info.priceHigh24h.toFixed(8) : 'N/A'}`);
        console.log(`  24h Low: $${info.priceLow24h ? info.priceLow24h.toFixed(8) : 'N/A'}`);

        console.log(`\nMarket Data:`);
        console.log(`  Market Cap: $${info.marketCap ? (info.marketCap / 1_000_000).toFixed(2) + 'M' : 'N/A'}`);
        console.log(`  FDV: $${info.fdv ? (info.fdv / 1_000_000).toFixed(2) + 'M' : 'N/A'}`);
        console.log(`  Liquidity: $${info.liquidity ? (info.liquidity / 1_000).toFixed(2) + 'K' : 'N/A'}`);
        console.log(`  24h Volume: $${info.volume24h ? (info.volume24h / 1_000_000).toFixed(2) + 'M' : 'N/A'}`);
        console.log(`  Holders: ${info.holders ? info.holders.toLocaleString('en-US') : 'N/A'}`);

        console.log(`\nDEX Links:`);
        // Generate DEX screener link
        const chainMap = {
          'BSC': 'bsc',
          'Ethereum': 'ethereum',
          'Base': 'base',
          'Solana': 'solana',
          'Arbitrum': 'arbitrum',
          'Polygon': 'polygon',
          'Avalanche': 'avalanche',
          'Optimism': 'optimism',
          'Sui': 'sui'
        };
        const dexChain = chainMap[info.chainName];
        if (dexChain && info.contractAddress) {
          console.log(`  DEXScreener: https://dexscreener.com/${dexChain}/${info.contractAddress}`);
        } else {
          console.log(`  DEXScreener: N/A (chain not supported or no contract)`);
        }

        console.log(`\nFormatted Telegram Section:`);
        const bnExclusiveTag = info.bnExclusiveState ? ' 🔥 *BN EXCLUSIVE*' : '';
        const hotTag = info.hotTag ? ' 🔥' : '';
        const cexListedTag = info.listingCex ? ` (CEX: ${info.cexCoinName})` : '';

        const contractAddr = info.contractAddress || 'N/A';
        const shortAddr = contractAddr !== 'N/A' && contractAddr.length > 10
          ? `${contractAddr.substring(0, 6)}...${contractAddr.substring(contractAddr.length - 4)}`
          : contractAddr;

        console.log(`
🟡 *Binance Alpha Info:*${bnExclusiveTag}${hotTag}
• Listed: ${info.listingDate || 'N/A'} (UTC+7)
• Chain: ${info.chainName || 'N/A'}
• Contract: \`${shortAddr}\`
• Holders: ${info.holders ? info.holders.toLocaleString('en-US') : 'N/A'}${cexListedTag}
• Market Cap: $${info.marketCap ? (info.marketCap / 1_000_000).toFixed(2) + 'M' : 'N/A'}
• FDV: $${info.fdv ? (info.fdv / 1_000_000).toFixed(2) + 'M' : 'N/A'}
• Liquidity: $${info.liquidity ? (info.liquidity / 1_000).toFixed(2) + 'K' : 'N/A'}
• 24h Vol (BA): $${info.volume24h ? (info.volume24h / 1_000_000).toFixed(2) + 'M' : 'N/A'}
• 24h Change (BA): ${info.percentChange24h ? (info.percentChange24h > 0 ? '+' : '') + info.percentChange24h.toFixed(2) + '%' : 'N/A'}
        `.trim());

      } else {
        console.log(`✗ Not found on Binance Alpha`);
      }
    } catch (error) {
      console.log(`✗ Error: ${error.message}`);
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log('\n=== Test Complete ===');
}

// Run the test
testBinanceAlphaInfo().catch(console.error);
