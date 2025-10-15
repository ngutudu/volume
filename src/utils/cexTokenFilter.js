const https = require('https');
const zlib = require('zlib');

class CEXTokenFilter {
  constructor() {
    // API endpoints for different exchanges
    this.apis = {
      binance: 'https://www.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list',
      upbit: 'https://api.upbit.com/v1/market/all',
      bithumb: 'https://api.bithumb.com/public/ticker/all'
    };

    // Separate caches for each exchange
    this.caches = {
      binance: new Set(),
      upbit: new Set(),
      bithumb: new Set()
    };

    // Store additional metadata (e.g., listing time for Binance Alpha)
    this.metadata = {
      binance: new Map(), // tokenSymbol -> { listingTime, etc. }
      upbit: new Map(),
      bithumb: new Map()
    };

    this.lastFetchTimes = {
      binance: 0,
      upbit: 0,
      bithumb: 0
    };

    this.cacheDuration = 5 * 60 * 1000; // 5 minutes
    this.isFetching = {
      binance: false,
      upbit: false,
      bithumb: false
    };
  }

  /**
   * Fetch token list from Binance Alpha API
   * @returns {Promise<void>}
   */
  async fetchBinanceTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.binance, {
        headers: {
          'Accept-Encoding': 'gzip, deflate',
          'User-Agent': 'Mozilla/5.0'
        }
      }, (response) => {
        const chunks = [];
        let stream = response;

        // Handle GZIP compression
        const encoding = response.headers['content-encoding'];
        if (encoding === 'gzip') {
          stream = response.pipe(zlib.createGunzip());
        } else if (encoding === 'deflate') {
          stream = response.pipe(zlib.createInflate());
        }

        stream.on('data', (chunk) => {
          chunks.push(chunk);
        });

        stream.on('end', () => {
          try {
            const data = Buffer.concat(chunks).toString();
            const json = JSON.parse(data);

            if (json.code === '000000' && json.data) {
              this.caches.binance.clear();
              this.metadata.binance.clear();

              json.data.forEach(token => {
                if (token.symbol) {
                  const symbolUpper = token.symbol.toUpperCase();
                  this.caches.binance.add(symbolUpper);

                  // Store metadata (listing time, etc.)
                  if (token.listingTime) {
                    this.metadata.binance.set(symbolUpper, {
                      listingTime: token.listingTime
                    });
                  }
                }
              });

              this.lastFetchTimes.binance = Date.now();
              console.log(`[CEXTokenFilter] Loaded ${this.caches.binance.size} tokens from Binance Alpha`);
              resolve();
            } else {
              reject(new Error(`Binance API error: ${json.message || 'Unknown error'}`));
            }
          } catch (error) {
            reject(new Error(`Failed to parse Binance API response: ${error.message}`));
          }
        });

        stream.on('error', (error) => {
          reject(new Error(`Stream decompression error: ${error.message}`));
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Binance API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Fetch token list from Upbit API
   * @returns {Promise<void>}
   */
  async fetchUpbitTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.upbit, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        }
      }, (response) => {
        const chunks = [];

        response.on('data', (chunk) => {
          chunks.push(chunk);
        });

        response.on('end', () => {
          try {
            const data = Buffer.concat(chunks).toString();
            const json = JSON.parse(data);

            this.caches.upbit.clear();
            json.forEach(item => {
              if (item.market) {
                const parts = item.market.split('-');
                if (parts.length === 2) {
                  this.caches.upbit.add(parts[1].toUpperCase());
                }
              }
            });

            this.lastFetchTimes.upbit = Date.now();
            console.log(`[CEXTokenFilter] Loaded ${this.caches.upbit.size} tokens from Upbit`);
            resolve();
          } catch (error) {
            reject(new Error(`Failed to parse Upbit API response: ${error.message}`));
          }
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Upbit API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Fetch token list from Bithumb API
   * @returns {Promise<void>}
   */
  async fetchBithumbTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.bithumb, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        }
      }, (response) => {
        const chunks = [];

        response.on('data', (chunk) => {
          chunks.push(chunk);
        });

        response.on('end', () => {
          try {
            const data = Buffer.concat(chunks).toString();
            const json = JSON.parse(data);

            if (json.status === '0000' && json.data) {
              this.caches.bithumb.clear();
              Object.keys(json.data).forEach(symbol => {
                if (symbol !== 'date') {
                  this.caches.bithumb.add(symbol.toUpperCase());
                }
              });

              this.lastFetchTimes.bithumb = Date.now();
              console.log(`[CEXTokenFilter] Loaded ${this.caches.bithumb.size} tokens from Bithumb`);
              resolve();
            } else {
              reject(new Error(`Bithumb API error: ${json.message || 'Unknown error'}`));
            }
          } catch (error) {
            reject(new Error(`Failed to parse Bithumb API response: ${error.message}`));
          }
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Bithumb API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Check if cache needs refresh for a specific exchange
   * @param {string} exchange - Exchange name ('binance', 'upbit', 'bithumb')
   * @returns {Promise<void>}
   */
  async ensureFreshCache(exchange) {
    const now = Date.now();
    const cacheAge = now - this.lastFetchTimes[exchange];

    // If cache is fresh, no need to fetch
    if (cacheAge < this.cacheDuration && this.caches[exchange].size > 0) {
      return;
    }

    // Prevent concurrent fetches
    if (this.isFetching[exchange]) {
      // Wait for ongoing fetch to complete
      while (this.isFetching[exchange]) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return;
    }

    try {
      this.isFetching[exchange] = true;

      switch (exchange) {
        case 'binance':
          await this.fetchBinanceTokens();
          break;
        case 'upbit':
          await this.fetchUpbitTokens();
          break;
        case 'bithumb':
          await this.fetchBithumbTokens();
          break;
      }
    } catch (error) {
      console.error(`[CEXTokenFilter] Failed to fetch ${exchange} token list: ${error.message}`);
      // Keep using old cache if fetch fails
    } finally {
      this.isFetching[exchange] = false;
    }
  }

  /**
   * Check if a token is listed on a specific exchange
   * @param {string} symbol - Trading pair (e.g., "BTC/USDT", "ETH/USDT")
   * @param {string} exchange - Exchange name ('binance', 'upbit', 'bithumb')
   * @returns {Promise<boolean>}
   */
  async isTokenOnExchange(symbol, exchange) {
    // Ensure cache is fresh
    await this.ensureFreshCache(exchange);

    // Extract base token from trading pair
    const baseToken = symbol.split('/')[0].toUpperCase();

    // Check if token is in the exchange's cache
    return this.caches[exchange].has(baseToken);
  }

  /**
   * Check which exchanges list the token and get metadata
   * @param {string} symbol - Trading pair (e.g., "BTC/USDT", "ETH/USDT")
   * @returns {Promise<Object>} - Object with exchanges array and metadata
   */
  async getTokenExchanges(symbol) {
    const exchanges = [];
    const metadata = {};

    // Check all exchanges in parallel
    const results = await Promise.allSettled([
      this.isTokenOnExchange(symbol, 'binance'),
      this.isTokenOnExchange(symbol, 'upbit'),
      this.isTokenOnExchange(symbol, 'bithumb')
    ]);

    const baseToken = symbol.split('/')[0].toUpperCase();

    if (results[0].status === 'fulfilled' && results[0].value) {
      exchanges.push('BINANCE ALPHA');

      // Get Binance Alpha metadata
      const binanceMeta = this.metadata.binance.get(baseToken);
      if (binanceMeta) {
        metadata.binanceAlpha = binanceMeta;
      }
    }
    if (results[1].status === 'fulfilled' && results[1].value) {
      exchanges.push('UPBIT');
    }
    if (results[2].status === 'fulfilled' && results[2].value) {
      exchanges.push('BITHUMB');
    }

    return { exchanges, metadata };
  }

  /**
   * Get cache status for all exchanges
   * @returns {Object}
   */
  getStatus() {
    const status = {};

    ['binance', 'upbit', 'bithumb'].forEach(exchange => {
      const cacheAge = Date.now() - this.lastFetchTimes[exchange];
      const cacheAgeMinutes = (cacheAge / 1000 / 60).toFixed(1);

      status[exchange] = {
        tokensCount: this.caches[exchange].size,
        cacheAgeMinutes: cacheAgeMinutes,
        isFresh: cacheAge < this.cacheDuration,
        isFetching: this.isFetching[exchange]
      };
    });

    return status;
  }

  /**
   * Force refresh all caches
   * @returns {Promise<void>}
   */
  async forceRefreshAll() {
    this.lastFetchTimes.binance = 0;
    this.lastFetchTimes.upbit = 0;
    this.lastFetchTimes.bithumb = 0;

    await Promise.allSettled([
      this.ensureFreshCache('binance'),
      this.ensureFreshCache('upbit'),
      this.ensureFreshCache('bithumb')
    ]);
  }

  /**
   * Force refresh a specific exchange cache
   * @param {string} exchange - Exchange name ('binance', 'upbit', 'bithumb')
   * @returns {Promise<void>}
   */
  async forceRefresh(exchange) {
    this.lastFetchTimes[exchange] = 0;
    await this.ensureFreshCache(exchange);
  }
}

module.exports = CEXTokenFilter;
