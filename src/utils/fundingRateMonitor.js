const axios = require('axios');

class FundingRateMonitor {
  constructor(config) {
    this.config = config;
    this.threshold = 2.0; // 2% threshold for extreme funding rates
    this.notificationCache = new Map(); // Cache for notified tokens: symbol -> timestamp
    this.cacheDuration = 10 * 60 * 1000; // 10 minutes in milliseconds
  }


  /**
   * Check if a symbol is in cache and not expired
   */
  isInCache(symbol) {
    if (!this.notificationCache.has(symbol)) {
      return false;
    }

    const lastNotificationTime = this.notificationCache.get(symbol);
    const now = Date.now();

    // Check if cache entry is still valid (within 10 minutes)
    if (now - lastNotificationTime < this.cacheDuration) {
      return true;
    }

    // Cache expired, remove it
    this.notificationCache.delete(symbol);
    return false;
  }

  /**
   * Add symbol to notification cache
   */
  addToCache(symbol) {
    this.notificationCache.set(symbol, Date.now());
  }

  /**
   * Clean up expired cache entries
   */
  cleanupCache() {
    const now = Date.now();
    const expiredSymbols = [];

    for (const [symbol, timestamp] of this.notificationCache.entries()) {
      if (now - timestamp >= this.cacheDuration) {
        expiredSymbols.push(symbol);
      }
    }

    expiredSymbols.forEach(symbol => this.notificationCache.delete(symbol));

    if (expiredSymbols.length > 0) {
      console.log(`🧹 Cleaned up ${expiredSymbols.length} expired cache entries`);
    }
  }

  /**
   * Fetch funding rate for a specific pair on Gate.io
   */
  async fetchGateFundingRate(symbol) {
    try {
      const gateSymbol = symbol.replace('/', '_');
      const url = `https://api.gateio.ws/api/v4/futures/usdt/contracts/${gateSymbol}`;
      const response = await axios.get(url);
      const contract = response.data;

      return {
        exchange: 'Gate.io',
        symbol: symbol,
        fundingRate: (parseFloat(contract.funding_rate) * 100).toFixed(4),
        fundingInterval: contract.funding_interval ? `${contract.funding_interval / 3600}h` : '8h',
        nextFundingTime: contract.funding_next_apply ? new Date(contract.funding_next_apply * 1000).toISOString() : null,
        pairUrl: `https://www.gate.io/futures/usdt/${gateSymbol}`
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Fetch funding rate for a specific pair on Binance
   */
  async fetchBinanceFundingRate(symbol) {
    try {
      const binanceSymbol = symbol.replace('/', '');
      const url = 'https://fapi.binance.com/fapi/v1/premiumIndex';
      const response = await axios.get(url, {
        params: { symbol: binanceSymbol }
      });

      return {
        exchange: 'Binance',
        symbol: symbol,
        fundingRate: (parseFloat(response.data.lastFundingRate) * 100).toFixed(4),
        fundingInterval: '8h',
        nextFundingTime: new Date(response.data.nextFundingTime).toISOString(),
        pairUrl: `https://www.binance.com/en/futures/${binanceSymbol}`
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Fetch funding rate for a specific pair on Bybit
   */
  async fetchBybitFundingRate(symbol) {
    try {
      const bybitSymbol = symbol.replace('/', '');
      const url = 'https://api.bybit.com/v5/market/tickers';
      const response = await axios.get(url, {
        params: {
          category: 'linear',
          symbol: bybitSymbol
        }
      });

      const ticker = response.data.result.list[0];
      if (!ticker) return null;

      return {
        exchange: 'Bybit',
        symbol: symbol,
        fundingRate: (parseFloat(ticker.fundingRate) * 100).toFixed(4),
        fundingInterval: '8h',
        nextFundingTime: ticker.nextFundingTime ? new Date(parseInt(ticker.nextFundingTime)).toISOString() : null,
        pairUrl: `https://www.bybit.com/trade/usdt/${bybitSymbol}`
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Scan Gate.io for pairs with extreme funding rates
   */
  async scanGateForExtremeFundingRates() {
    try {
      const url = 'https://api.gateio.ws/api/v4/futures/usdt/contracts';
      const response = await axios.get(url);
      const contracts = response.data;

      const extremePairs = [];

      for (const contract of contracts) {
        if (contract.in_delisting || contract.type !== 'direct') continue;

        const fundingRate = parseFloat(contract.funding_rate) * 100; // Convert to percentage

        if (Math.abs(fundingRate) >= this.threshold) {
          extremePairs.push({
            symbol: contract.name.replace('_', '/'),
            fundingRate: fundingRate,
            contract: contract
          });
        }
      }

      // Sort by absolute funding rate (highest first)
      extremePairs.sort((a, b) => Math.abs(b.fundingRate) - Math.abs(a.fundingRate));

      return extremePairs;
    } catch (error) {
      console.error('Error scanning Gate.io:', error.message);
      return [];
    }
  }

  /**
   * Get funding rates from all exchanges for a specific symbol
   */
  async getFundingRatesForSymbol(symbol) {
    const [gateData, binanceData, bybitData] = await Promise.all([
      this.fetchGateFundingRate(symbol),
      this.fetchBinanceFundingRate(symbol),
      this.fetchBybitFundingRate(symbol)
    ]);

    return {
      symbol,
      exchanges: [gateData, binanceData, bybitData].filter(data => data !== null)
    };
  }

  /**
   * Main scan: Find extreme pairs on Gate and check other exchanges
   */
  async scanAllExchanges() {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`⏰ Scanning Gate.io for extreme funding rates (threshold: ±${this.threshold}%)`);
    console.log(`${'='.repeat(60)}\n`);

    const extremePairs = await this.scanGateForExtremeFundingRates();

    if (extremePairs.length === 0) {
      console.log('✅ No extreme funding rates detected on Gate.io.\n');
      return [];
    }

    console.log(`🚨 Found ${extremePairs.length} pairs with extreme funding rates on Gate.io\n`);

    const results = [];

    for (const pair of extremePairs) {
      console.log(`\n${'─'.repeat(60)}`);
      console.log(`📊 ${pair.symbol} - Gate.io Funding Rate: ${pair.fundingRate.toFixed(4)}%`);
      console.log(`${'─'.repeat(60)}`);

      const allData = await this.getFundingRatesForSymbol(pair.symbol);

      if (allData.exchanges.length === 0) {
        console.log('❌ No data available from any exchange');
        continue;
      }

      // Display data for each exchange
      for (const exchangeData of allData.exchanges) {
        const emoji = parseFloat(exchangeData.fundingRate) > 0 ? '📈' : '📉';
        console.log(`\n${emoji} ${exchangeData.exchange}:`);
        console.log(`   Funding Rate: ${exchangeData.fundingRate}%`);
        console.log(`   Settlement Interval: ${exchangeData.fundingInterval}`);
        console.log(`   Next Funding: ${exchangeData.nextFundingTime ? new Date(exchangeData.nextFundingTime).toLocaleString() : 'N/A'}`);
        console.log(`   Link: ${exchangeData.pairUrl}`);
      }

      results.push(allData);
    }

    console.log(`\n${'='.repeat(60)}\n`);
    return results;
  }

  /**
   * Start monitoring job that runs every minute
   */
  startMonitoring(telegram = null) {
    console.log('🚀 Starting funding rate monitoring job (runs every 1 minute)...\n');

    // Run immediately
    this.runScan(telegram);

    // Then run every 1 minute
    this.interval = setInterval(() => {
      this.runScan(telegram);
    }, 60000); // 60 seconds
  }

  /**
   * Run a single scan
   */
  async runScan(telegram) {
    try {
      // Clean up expired cache entries
      this.cleanupCache();

      const results = await this.scanAllExchanges();

      // Filter out cached symbols to prevent duplicate notifications
      const uncachedResults = results.filter(result => {
        const symbol = result.symbol;

        if (this.isInCache(symbol)) {
          console.log(`⏭️  Skipping ${symbol} - already notified within last 10 minutes`);
          return false;
        }

        return true;
      });

      // Send to Telegram if enabled and uncached results found
      if (telegram && uncachedResults.length > 0) {
        await telegram.sendFundingRateAlert(uncachedResults);

        // Add notified symbols to cache
        uncachedResults.forEach(result => {
          this.addToCache(result.symbol);
          console.log(`✅ Added ${result.symbol} to notification cache`);
        });
      }

      if (results.length > 0 && uncachedResults.length === 0) {
        console.log('ℹ️  All extreme funding rate pairs already notified recently (cached)');
      }
    } catch (error) {
      console.error('Error during funding rate scan:', error.message);
      if (telegram) {
        await telegram.sendError(`Funding rate scan error: ${error.message}`);
      }
    }
  }

  /**
   * Stop monitoring
   */
  stopMonitoring() {
    if (this.interval) {
      clearInterval(this.interval);
      console.log('🛑 Funding rate monitoring stopped.');
    }
  }
}

module.exports = FundingRateMonitor;
