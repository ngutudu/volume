const https = require('https');
const zlib = require('zlib');

class CEXTokenFilter {
  constructor() {
    // API endpoints for different exchanges
    this.apis = {
      binance: 'https://www.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list',
      binanceSpot: 'https://api.binance.com/api/v3/exchangeInfo',
      upbit: 'https://api.upbit.com/v1/market/all',
      bithumb: 'https://api.bithumb.com/public/ticker/all',
      gateSpot: 'https://api.gateio.ws/api/v4/spot/currency_pairs',
      gateFutures: 'https://api.gateio.ws/api/v4/futures/usdt/contracts'
    };

    // Separate caches for each exchange
    this.caches = {
      binance: new Set(),
      binanceSpot: new Set(),
      upbit: new Set(),
      bithumb: new Set(),
      gateSpot: new Set(),
      gateFutures: new Set()
    };

    // Store additional metadata (e.g., listing time for Binance Alpha)
    this.metadata = {
      binance: new Map(), // tokenSymbol -> { listingTime, etc. }
      binanceSpot: new Map(),
      upbit: new Map(),
      bithumb: new Map(),
      gateSpot: new Map(),
      gateFutures: new Map()
    };

    this.lastFetchTimes = {
      binance: 0,
      binanceSpot: 0,
      upbit: 0,
      bithumb: 0,
      gateSpot: 0,
      gateFutures: 0
    };

    this.cacheDuration = 5 * 60 * 1000; // 5 minutes
    this.isFetching = {
      binance: false,
      binanceSpot: false,
      upbit: false,
      bithumb: false,
      gateSpot: false,
      gateFutures: false
    };

    // Cache for expensive operations (isBinanceAlphaExclusive)
    this.operationCache = new Map();
    this.operationCacheDuration = 10 * 60 * 1000; // 10 minutes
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

                  // Store comprehensive metadata from Binance Alpha
                  this.metadata.binance.set(symbolUpper, {
                    tokenId: token.tokenId,
                    alphaId: token.alphaId,
                    name: token.name,
                    symbol: token.symbol,
                    chainId: token.chainId,
                    chainName: token.chainName,
                    contractAddress: token.contractAddress,
                    price: token.price,
                    percentChange24h: token.percentChange24h,
                    volume24h: token.volume24h,
                    marketCap: token.marketCap,
                    fdv: token.fdv,
                    liquidity: token.liquidity,
                    holders: token.holders,
                    listingTime: token.listingTime,
                    listingCex: token.listingCex,
                    cexCoinName: token.cexCoinName,
                    hotTag: token.hotTag,
                    bnExclusiveState: token.bnExclusiveState,
                    priceHigh24h: token.priceHigh24h,
                    priceLow24h: token.priceLow24h
                  });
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
   * Fetch token list from Binance Spot (regular Binance)
   * @returns {Promise<void>}
   */
  async fetchBinanceSpotTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.binanceSpot, {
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

            if (json.symbols) {
              this.caches.binanceSpot.clear();

              // Extract base assets from trading pairs
              json.symbols.forEach(symbol => {
                if (symbol.status === 'TRADING' && symbol.baseAsset) {
                  this.caches.binanceSpot.add(symbol.baseAsset.toUpperCase());
                }
              });

              this.lastFetchTimes.binanceSpot = Date.now();
              console.log(`[CEXTokenFilter] Loaded ${this.caches.binanceSpot.size} tokens from Binance Spot`);
              resolve();
            } else {
              reject(new Error('Binance Spot API error: Invalid response format'));
            }
          } catch (error) {
            reject(new Error(`Failed to parse Binance Spot API response: ${error.message}`));
          }
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Binance Spot API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Fetch token list from Gate.io Spot
   * @returns {Promise<void>}
   */
  async fetchGateSpotTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.gateSpot, {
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

            if (Array.isArray(json)) {
              this.caches.gateSpot.clear();

              // Extract base currencies from trading pairs
              json.forEach(pair => {
                if (pair.trade_status === 'tradable' && pair.base) {
                  this.caches.gateSpot.add(pair.base.toUpperCase());
                }
              });

              this.lastFetchTimes.gateSpot = Date.now();
              console.log(`[CEXTokenFilter] Loaded ${this.caches.gateSpot.size} tokens from Gate Spot`);
              resolve();
            } else {
              reject(new Error('Gate Spot API error: Invalid response format'));
            }
          } catch (error) {
            reject(new Error(`Failed to parse Gate Spot API response: ${error.message}`));
          }
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Gate Spot API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Fetch token list from Gate.io Futures
   * @returns {Promise<void>}
   */
  async fetchGateFuturesTokens() {
    return new Promise((resolve, reject) => {
      const request = https.get(this.apis.gateFutures, {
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

            if (Array.isArray(json)) {
              this.caches.gateFutures.clear();

              // Extract base symbols from contract names (e.g., BTC_USDT -> BTC)
              json.forEach(contract => {
                if (contract.name) {
                  const parts = contract.name.split('_');
                  if (parts.length >= 2) {
                    this.caches.gateFutures.add(parts[0].toUpperCase());
                  }
                }
              });

              this.lastFetchTimes.gateFutures = Date.now();
              console.log(`[CEXTokenFilter] Loaded ${this.caches.gateFutures.size} tokens from Gate Futures`);
              resolve();
            } else {
              reject(new Error('Gate Futures API error: Invalid response format'));
            }
          } catch (error) {
            reject(new Error(`Failed to parse Gate Futures API response: ${error.message}`));
          }
        });
      });

      request.on('error', (error) => {
        reject(new Error(`Gate Futures API request failed: ${error.message}`));
      });

      request.end();
    });
  }

  /**
   * Check if cache needs refresh for a specific exchange
   * @param {string} exchange - Exchange name ('binance', 'binanceSpot', 'upbit', 'bithumb', 'gateSpot', 'gateFutures')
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
        case 'binanceSpot':
          await this.fetchBinanceSpotTokens();
          break;
        case 'upbit':
          await this.fetchUpbitTokens();
          break;
        case 'bithumb':
          await this.fetchBithumbTokens();
          break;
        case 'gateSpot':
          await this.fetchGateSpotTokens();
          break;
        case 'gateFutures':
          await this.fetchGateFuturesTokens();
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

    ['binance', 'binanceSpot', 'upbit', 'bithumb', 'gateSpot', 'gateFutures'].forEach(exchange => {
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
    this.lastFetchTimes.binanceSpot = 0;
    this.lastFetchTimes.upbit = 0;
    this.lastFetchTimes.bithumb = 0;
    this.lastFetchTimes.gateSpot = 0;
    this.lastFetchTimes.gateFutures = 0;

    await Promise.allSettled([
      this.ensureFreshCache('binance'),
      this.ensureFreshCache('binanceSpot'),
      this.ensureFreshCache('upbit'),
      this.ensureFreshCache('bithumb'),
      this.ensureFreshCache('gateSpot'),
      this.ensureFreshCache('gateFutures')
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

  /**
   * Check if token is Binance Alpha exclusive (on Binance but NOT on Upbit or Bithumb)
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<boolean>} True if token is Binance Alpha exclusive
   */
  async isBinanceAlphaExclusive(symbol) {
    try {
      // Check cache first
      const cacheKey = `exclusive:${symbol}`;
      const cached = this.operationCache.get(cacheKey);
      const now = Date.now();

      if (cached && (now - cached.timestamp < this.operationCacheDuration)) {
        return cached.result;
      }

      // Not in cache - perform check
      const [isOnBinance, isOnUpbit, isOnBithumb] = await Promise.all([
        this.isTokenOnExchange(symbol, 'binance'),
        this.isTokenOnExchange(symbol, 'upbit'),
        this.isTokenOnExchange(symbol, 'bithumb')
      ]);

      // Token must be on Binance Alpha AND NOT on Upbit or Bithumb
      const result = isOnBinance && !isOnUpbit && !isOnBithumb;

      // Cache result
      this.operationCache.set(cacheKey, {
        result: result,
        timestamp: now
      });

      // Clean old cache entries periodically
      if (this.operationCache.size > 1000) {
        for (const [key, value] of this.operationCache.entries()) {
          if (now - value.timestamp > this.operationCacheDuration) {
            this.operationCache.delete(key);
          }
        }
      }

      return result;
    } catch (error) {
      console.error(`[CEXTokenFilter] Error checking if ${symbol} is Binance Alpha exclusive: ${error.message}`);
      return false;
    }
  }

  /**
   * Get Binance Alpha information for a token
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<Object|null>} Binance Alpha metadata or null if not found
   */
  async getBinanceAlphaInfo(symbol) {
    try {
      // Ensure cache is fresh
      await this.ensureFreshCache('binance');

      // Extract base token from trading pair
      const baseToken = symbol.split('/')[0].toUpperCase();

      // Get metadata
      const metadata = this.metadata.binance.get(baseToken);

      if (!metadata) {
        return null;
      }

      // Format the data for display
      return {
        ...metadata,
        listingDate: metadata.listingTime ? new Date(metadata.listingTime).toLocaleString('en-US', {
          timeZone: 'Asia/Bangkok',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }) : null,
        // Parse numbers for better display
        price: metadata.price ? parseFloat(metadata.price) : null,
        percentChange24h: metadata.percentChange24h ? parseFloat(metadata.percentChange24h) : null,
        volume24h: metadata.volume24h ? parseFloat(metadata.volume24h) : null,
        marketCap: metadata.marketCap ? parseFloat(metadata.marketCap) : null,
        fdv: metadata.fdv ? parseFloat(metadata.fdv) : null,
        liquidity: metadata.liquidity ? parseFloat(metadata.liquidity) : null,
        priceHigh24h: metadata.priceHigh24h ? parseFloat(metadata.priceHigh24h) : null,
        priceLow24h: metadata.priceLow24h ? parseFloat(metadata.priceLow24h) : null
      };
    } catch (error) {
      console.error(`[CEXTokenFilter] Error getting Binance Alpha info for ${symbol}: ${error.message}`);
      return null;
    }
  }

  /**
   * Get all Binance Alpha tokens listed in a specific month
   * @param {number} month - Month number (1-12)
   * @param {number} year - Year (optional, defaults to current year)
   * @param {boolean} excludeOtherCEX - Exclude tokens listed on Binance Spot or Bithumb (default: true)
   * @param {boolean} requireGate - Only include tokens available on Gate Futures (default: true)
   * @returns {Promise<Array>} Array of tokens listed in the specified month
   */
  async getTokensByListingMonth(month, year = new Date().getFullYear(), excludeOtherCEX = true, requireGate = true) {
    try {
      // Ensure cache is fresh for Binance Alpha
      await this.ensureFreshCache('binance');

      // Fetch other exchange lists based on filters
      const fetchPromises = [];

      if (excludeOtherCEX) {
        fetchPromises.push(
          this.ensureFreshCache('binanceSpot'),
          this.ensureFreshCache('bithumb')
        );
      }

      if (requireGate) {
        fetchPromises.push(
          this.ensureFreshCache('gateFutures')
        );
      }

      await Promise.all(fetchPromises);

      const tokens = [];

      // Iterate through all Binance Alpha tokens
      for (const [symbol, metadata] of this.metadata.binance.entries()) {
        if (metadata.listingTime) {
          const listingDate = new Date(metadata.listingTime);

          // Check if listing month and year match
          if (listingDate.getMonth() + 1 === month && listingDate.getFullYear() === year) {
            const symbolUpper = symbol.toUpperCase();

            // Filter out tokens listed on Binance Spot or Bithumb
            if (excludeOtherCEX) {
              const isOnBinanceSpot = this.caches.binanceSpot.has(symbolUpper);
              const isOnBithumb = this.caches.bithumb.has(symbolUpper);

              if (isOnBinanceSpot || isOnBithumb) {
                console.log(`[CEXTokenFilter] Excluding ${symbol} - listed on ${isOnBinanceSpot ? 'Binance Spot' : ''} ${isOnBithumb ? 'Bithumb' : ''}`);
                continue; // Skip this token
              }
            }

            // Require token to be on Gate Futures (not just Spot)
            if (requireGate) {
              const isOnGateFutures = this.caches.gateFutures.has(symbolUpper);

              if (!isOnGateFutures) {
                console.log(`[CEXTokenFilter] Excluding ${symbol} - not available on Gate Futures`);
                continue; // Skip this token
              }
            }

            tokens.push({
              symbol: metadata.symbol,
              name: metadata.name,
              chainName: metadata.chainName,
              contractAddress: metadata.contractAddress,
              listingTime: metadata.listingTime,
              listingDate: listingDate.toLocaleString('en-US', {
                timeZone: 'Asia/Bangkok',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
              }),
              price: metadata.price ? parseFloat(metadata.price) : null,
              percentChange24h: metadata.percentChange24h ? parseFloat(metadata.percentChange24h) : null,
              volume24h: metadata.volume24h ? parseFloat(metadata.volume24h) : null,
              marketCap: metadata.marketCap ? parseFloat(metadata.marketCap) : null,
              fdv: metadata.fdv ? parseFloat(metadata.fdv) : null,
              liquidity: metadata.liquidity ? parseFloat(metadata.liquidity) : null
            });
          }
        }
      }

      // Sort by listing time (newest first)
      tokens.sort((a, b) => b.listingTime - a.listingTime);

      console.log(`[CEXTokenFilter] Found ${tokens.length} tokens for ${month}/${year} (excludeOtherCEX: ${excludeOtherCEX}, requireGate: ${requireGate})`);

      return tokens;
    } catch (error) {
      console.error(`[CEXTokenFilter] Error getting tokens by listing month: ${error.message}`);
      return [];
    }
  }
}

module.exports = CEXTokenFilter;
