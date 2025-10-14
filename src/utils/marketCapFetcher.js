const axios = require('axios');

class MarketCapFetcher {
  constructor(apiKey) {
    this.cache = new Map();
    this.cacheDuration = 5 * 60 * 1000; // Cache for 5 minutes
    this.cmcApiKey = apiKey;
    this.cmcBaseUrl = 'https://pro-api.coinmarketcap.com/v2';

    // Map common trading symbols to CoinMarketCap symbols
    this.symbolMap = {
      'BTC': 'BTC',
      'ETH': 'ETH',
      'BNB': 'BNB',
      'XRP': 'XRP',
      'SOL': 'SOL',
      'ADA': 'ADA',
      'DOGE': 'DOGE',
      'TRX': 'TRX',
      'MATIC': 'MATIC',
      'DOT': 'DOT',
      'AVAX': 'AVAX',
      'LINK': 'LINK',
      'UNI': 'UNI',
      'ATOM': 'ATOM',
      'LTC': 'LTC',
      'BCH': 'BCH',
      'XLM': 'XLM',
      'ALGO': 'ALGO',
      'FIL': 'FIL',
      'NEAR': 'NEAR',
      'ARB': 'ARB',
      'OP': 'OP',
      'SUI': 'SUI',
      'APT': 'APT',
      'PEPE': 'PEPE',
      'SHIB': 'SHIB',
      'WIF': 'WIF',
      'BONK': 'BONK',
      'TON': 'TON',
      'INJ': 'INJ',
      'HBAR': 'HBAR',
      'IMX': 'IMX',
      'STX': 'STX',
      'TAO': 'TAO',
      'FET': 'FET',
      'GRT': 'GRT',
      'RUNE': 'RUNE',
      'AAVE': 'AAVE',
      'MKR': 'MKR',
      'SNX': 'SNX'
    };
  }

  /**
   * Extract base token from symbol (e.g., BTC/USDT -> BTC)
   * @param {string} symbol - Trading pair
   * @returns {string} Base token
   */
  extractBaseToken(symbol) {
    // Remove :USDT suffix for futures
    const cleanSymbol = symbol.replace(':USDT', '');
    // Extract base currency
    return cleanSymbol.split('/')[0];
  }

  /**
   * Get CoinMarketCap symbol from trading pair
   * @param {string} baseToken - Base token symbol (e.g., BTC)
   * @returns {string|null} CoinMarketCap symbol
   */
  getCMCSymbol(baseToken) {
    return this.symbolMap[baseToken.toUpperCase()] || baseToken.toUpperCase();
  }

  /**
   * Fetch market cap from CoinMarketCap
   * @param {string} symbol - Trading pair (e.g., BTC/USDT)
   * @returns {Promise<number|null>} Market cap in USD
   */
  async fetchMarketCap(symbol) {
    try {
      const baseToken = this.extractBaseToken(symbol);
      const cmcSymbol = this.getCMCSymbol(baseToken);

      if (!cmcSymbol) {
        console.log(`[MarketCap] No CMC symbol found for ${baseToken}`);
        return null;
      }

      // Check cache first
      const cacheKey = cmcSymbol;
      const cached = this.cache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < this.cacheDuration) {
        console.log(`[MarketCap] Using cached data for ${baseToken}: $${(cached.marketCap / 1000000000).toFixed(2)}B`);
        return cached.marketCap;
      }

      // Fetch from CoinMarketCap
      const url = `${this.cmcBaseUrl}/cryptocurrency/quotes/latest`;

      const response = await axios.get(url, {
        timeout: 5000,
        headers: {
          'X-CMC_PRO_API_KEY': this.cmcApiKey,
          'Accept': 'application/json'
        },
        params: {
          symbol: cmcSymbol,
          convert: 'USD'
        }
      });

      // CoinMarketCap API returns data in a specific format
      const data = response.data?.data?.[cmcSymbol];

      if (data && data.length > 0) {
        // If multiple coins with same symbol, take the first (usually most popular)
        const coinData = Array.isArray(data) ? data[0] : data;
        const marketCap = coinData?.quote?.USD?.market_cap || null;

        if (marketCap) {
          // Cache the result
          this.cache.set(cacheKey, {
            marketCap,
            timestamp: Date.now()
          });

          console.log(`[MarketCap] Fetched ${baseToken}: $${(marketCap / 1000000000).toFixed(2)}B`);
          return marketCap;
        }
      }

      return null;
    } catch (error) {
      if (error.response?.status === 401) {
        console.log(`[MarketCap] Invalid API key for CoinMarketCap`);
      } else if (error.response?.status === 429) {
        console.log(`[MarketCap] Rate limit exceeded for CoinMarketCap`);
      } else {
        console.log(`[MarketCap] Error fetching market cap for ${symbol}: ${error.message}`);
      }
      return null;
    }
  }

  /**
   * Batch fetch market caps for multiple symbols
   * @param {Array<string>} symbols - Array of trading pairs
   * @returns {Promise<Object>} Map of symbol to market cap
   */
  async fetchMultipleMarketCaps(symbols) {
    try {
      const baseTokens = symbols.map(s => this.extractBaseToken(s));
      const cmcSymbols = baseTokens.map(t => this.getCMCSymbol(t)).filter(s => s);

      // Remove duplicates
      const uniqueSymbols = [...new Set(cmcSymbols)];

      if (uniqueSymbols.length === 0) return {};

      // CoinMarketCap allows up to 120 symbols per request
      const url = `${this.cmcBaseUrl}/cryptocurrency/quotes/latest`;

      const response = await axios.get(url, {
        timeout: 10000,
        headers: {
          'X-CMC_PRO_API_KEY': this.cmcApiKey,
          'Accept': 'application/json'
        },
        params: {
          symbol: uniqueSymbols.join(','),
          convert: 'USD'
        }
      });

      const results = {};
      const data = response.data?.data;

      if (data) {
        for (const [symbol, coinData] of Object.entries(data)) {
          const coin = Array.isArray(coinData) ? coinData[0] : coinData;
          const marketCap = coin?.quote?.USD?.market_cap;

          if (marketCap) {
            results[symbol] = marketCap;

            // Cache individual results
            this.cache.set(symbol, {
              marketCap,
              timestamp: Date.now()
            });
          }
        }
      }

      console.log(`[MarketCap] Batch fetched ${Object.keys(results).length} market caps from CoinMarketCap`);
      return results;
    } catch (error) {
      console.log(`[MarketCap] Error in batch fetch: ${error.message}`);
      return {};
    }
  }

  /**
   * Clean expired cache entries
   */
  cleanCache() {
    const now = Date.now();
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp >= this.cacheDuration) {
        this.cache.delete(key);
      }
    }
  }
}

module.exports = MarketCapFetcher;
