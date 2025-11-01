const ccxt = require('ccxt');
const MarketCapFetcher = require('../utils/marketCapFetcher');
const TechnicalIndicators = require('../utils/technicalIndicators');

class GateTracker {
  constructor(config, cmcApiKey, timeframe = '5m') {
    this.exchange = new ccxt.gate({
      apiKey: config.apiKey,
      secret: config.secret,
      enableRateLimit: true,
      options: {
        defaultType: 'spot'
      }
    });
    this.name = 'Gate.io';
    this.timeframe = timeframe; // Configurable timeframe
    this.oiCache = new Map(); // Cache for OI to compare with previous values
    this.marketCapFetcher = cmcApiKey ? new MarketCapFetcher(cmcApiKey) : null;
    this.futuresExistCache = new Map(); // Cache to track if futures exist for a symbol (avoid repeated failed API calls)
    this.futuresCacheDuration = 3600000; // Cache for 1 hour (futures don't change frequently)
  }

  /**
   * Get volume for a specific token
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<Object>} Volume data with current and previous candles
   */
  async getM15Volume(symbol) {
    try {
      // Fetch OHLCV data for configured timeframe (50 candles - sufficient for RSI(14), EMA(9,21,50), MACD(12,26,9))
      // 50 candles = enough for indicators + some history buffer
      const ohlcv = await this.exchange.fetchOHLCV(symbol, this.timeframe, undefined, 50);

      if (!ohlcv || ohlcv.length < 2) {
        throw new Error(`Insufficient data available for ${symbol}`);
      }

      // Get last two candles: [-2] = previous (completed), [-1] = current (latest)
      const candle1 = ohlcv[ohlcv.length - 2]; // Previous completed candle
      const candle2 = ohlcv[ohlcv.length - 1]; // Current/latest candle

      // Compare candle 1 vs candle 2
      const candle1Volume = candle1[5];
      const candle2Volume = candle2[5];
      const candle1VolumeUSDT = candle1Volume * candle1[4];
      const candle2VolumeUSDT = candle2Volume * candle2[4];

      // Calculate volume change percentage (candle 1 vs candle 2)
      const volumeChange = candle2Volume - candle1Volume;
      const volumeChangePercent = candle1Volume > 0
        ? ((candle2Volume - candle1Volume) / candle1Volume) * 100
        : 0;

      const volumeChangeUSDT = candle2VolumeUSDT - candle1VolumeUSDT;
      const volumeChangePercentUSDT = candle1VolumeUSDT > 0
        ? ((candle2VolumeUSDT - candle1VolumeUSDT) / candle1VolumeUSDT) * 100
        : 0;

      // Try to fetch Open Interest data (for futures/perpetual contracts)
      let previousOI = this.oiCache.get(symbol) || null;
      let currentOI = null;
      let oiChange = null;
      let oiChangePercent = null;

      // Check cache to see if futures exist for this symbol
      const cacheKey = `futures:${symbol}`;
      const cachedData = this.futuresExistCache.get(cacheKey);
      const now = Date.now();

      if (cachedData && (now - cachedData.timestamp < this.futuresCacheDuration)) {
        // Use cached result - if futures don't exist, skip API call
        if (!cachedData.exists) {
          // Skip API call - we know futures don't exist
        } else {
          // Futures exist - make API call
          try {
            const gateSymbol = symbol.replace('/', '_');
            const axios = require('axios');
            const contractRes = await axios.get(`https://api.gateio.ws/api/v4/futures/usdt/contracts/${gateSymbol}`);

            if (contractRes && contractRes.data) {
              currentOI = contractRes.data.position_size ? parseFloat(contractRes.data.position_size) : null;

              if (currentOI) {
                if (previousOI) {
                  oiChange = currentOI - previousOI;
                  oiChangePercent = previousOI > 0 ? ((oiChange / previousOI) * 100) : 0;
                  console.log(`[${this.name}] ${symbol} OI: Previous=${previousOI}, Current=${currentOI}, Change=${oiChangePercent.toFixed(2)}%`);
                } else {
                  console.log(`[${this.name}] ${symbol} OI: Current=${currentOI} (first fetch, no previous data)`);
                }
                this.oiCache.set(symbol, currentOI);
              }
            }
          } catch (oiError) {
            // Silently ignore errors for known futures
          }
        }
      } else {
        // No cache or expired - make API call and cache result
        try {
          const gateSymbol = symbol.replace('/', '_');
          const axios = require('axios');
          const contractRes = await axios.get(`https://api.gateio.ws/api/v4/futures/usdt/contracts/${gateSymbol}`);

          if (contractRes && contractRes.data) {
            // Cache that futures exist
            this.futuresExistCache.set(cacheKey, { exists: true, timestamp: now });

            currentOI = contractRes.data.position_size ? parseFloat(contractRes.data.position_size) : null;

            if (currentOI) {
              if (previousOI) {
                oiChange = currentOI - previousOI;
                oiChangePercent = previousOI > 0 ? ((oiChange / previousOI) * 100) : 0;
                console.log(`[${this.name}] ${symbol} OI: Previous=${previousOI}, Current=${currentOI}, Change=${oiChangePercent.toFixed(2)}%`);
              } else {
                console.log(`[${this.name}] ${symbol} OI: Current=${currentOI} (first fetch, no previous data)`);
              }
              this.oiCache.set(symbol, currentOI);
            }
          }
        } catch (oiError) {
          // Cache that futures don't exist (404 or not found)
          if (oiError.response?.status === 404 || oiError.message.includes('not found')) {
            this.futuresExistCache.set(cacheKey, { exists: false, timestamp: now });
          }
        }
      }

      // Fetch market cap from CoinMarketCap
      let marketCap = null;
      if (this.marketCapFetcher) {
        marketCap = await this.marketCapFetcher.fetchMarketCap(symbol);
      }

      // Calculate technical indicators
      const closes = ohlcv.map(candle => candle[4]);
      const rsi = TechnicalIndicators.calculateRSI(closes, 14);
      const macd = TechnicalIndicators.calculateMACD(closes);
      const emas = TechnicalIndicators.calculateEMAs(closes, [9, 21, 50, 200]);
      const uptrendAnalysis = TechnicalIndicators.detectUptrend(closes);

      return {
        exchange: this.name,
        symbol: symbol,
        timeframe: this.timeframe,

        // Candle 1 data (previous candle)
        candle1: {
          timestamp: candle1[0],
          datetime: new Date(candle1[0]).toISOString(),
          open: candle1[1],
          high: candle1[2],
          low: candle1[3],
          close: candle1[4],
          volume: candle1Volume,
          volumeUSDT: candle1VolumeUSDT,
          openInterest: previousOI
        },

        // Candle 2 data (current/latest)
        candle2: {
          timestamp: candle2[0],
          datetime: new Date(candle2[0]).toISOString(),
          open: candle2[1],
          high: candle2[2],
          low: candle2[3],
          close: candle2[4],
          volume: candle2Volume,
          volumeUSDT: candle2VolumeUSDT,
          openInterest: currentOI
        },

        // For backward compatibility
        previous: {
          timestamp: candle1[0],
          datetime: new Date(candle1[0]).toISOString(),
          open: candle1[1],
          high: candle1[2],
          low: candle1[3],
          close: candle1[4],
          volume: candle1Volume,
          volumeUSDT: candle1VolumeUSDT,
          openInterest: previousOI
        },

        current: {
          timestamp: candle2[0],
          datetime: new Date(candle2[0]).toISOString(),
          open: candle2[1],
          high: candle2[2],
          low: candle2[3],
          close: candle2[4],
          volume: candle2Volume,
          volumeUSDT: candle2VolumeUSDT,
          openInterest: currentOI
        },

        // Market cap
        marketCap: marketCap,

        // Technical indicators
        indicators: {
          rsi: rsi,
          macd: macd,
          ema9: emas.ema9,
          ema21: emas.ema21,
          ema50: emas.ema50,
          ema200: emas.ema200
        },

        // Uptrend analysis
        uptrend: uptrendAnalysis,

        // Volume comparison
        comparison: {
          volumeChange: volumeChange,
          volumeChangePercent: volumeChangePercent,
          volumeChangeUSDT: volumeChangeUSDT,
          volumeChangePercentUSDT: volumeChangePercentUSDT,
          isIncreasing: volumeChange > 0,
          oiChange: oiChange,
          oiChangePercent: oiChangePercent
        }
      };
    } catch (error) {
      throw new Error(`${this.name} - Error fetching volume for ${symbol}: ${error.message}`);
    }
  }

  /**
   * Get volumes for multiple tokens
   * @param {Array<string>} symbols - Array of trading pairs
   * @returns {Promise<Array>} Array of volume data
   */
  async getMultipleVolumes(symbols) {
    const results = [];

    for (const symbol of symbols) {
      try {
        const volumeData = await this.getM15Volume(symbol);
        results.push(volumeData);
      } catch (error) {
        results.push({
          exchange: this.name,
          symbol: symbol,
          error: error.message,
          timestamp: Date.now()
        });
      }
    }

    return results;
  }

  /**
   * Get all available tokens/markets from Gate.io
   * @param {Object} filters - Filter options
   * @returns {Promise<Array<string>>} Array of trading pairs
   */
  async getAllTokens(filters = {}) {
    try {
      const markets = await this.exchange.loadMarkets();
      const tickers = await this.exchange.fetchTickers();

      let symbols = Object.keys(markets).filter(symbol => {
        const market = markets[symbol];

        // Filter by quote asset (e.g., only USDT pairs)
        if (filters.quoteAsset && market.quote !== filters.quoteAsset) {
          return false;
        }

        // Filter out inactive markets
        if (!market.active) {
          return false;
        }

        // Filter by market type (spot only)
        if (market.type !== 'spot') {
          return false;
        }

        // Exclude leveraged tokens
        if (filters.excludeTokens) {
          const symbolUpper = symbol.toUpperCase();
          for (const pattern of filters.excludeTokens) {
            if (symbolUpper.includes(pattern)) {
              return false;
            }
          }
        }

        // Filter by minimum 24h volume (skip for favorite tokens)
        if (filters.minVolume24h && tickers[symbol]) {
          const volume24h = tickers[symbol].quoteVolume || 0;

          // Check if token is in favorite list (bypass volume filter)
          const baseToken = market.base; // Extract base token (e.g., 'BTC' from 'BTC/USDT')
          const isFavorite = filters.favoriteTokens && filters.favoriteTokens.includes(baseToken);

          // Skip volume filter for favorite tokens
          if (!isFavorite && volume24h < filters.minVolume24h) {
            return false;
          }
        }

        return true;
      });

      return symbols.sort();
    } catch (error) {
      throw new Error(`${this.name} - Error fetching tokens: ${error.message}`);
    }
  }

  /**
   * Get filtered tokens with their 24h volume info
   * @param {Object} filters - Filter options
   * @returns {Promise<Array>} Array of token info
   */
  async getTokensWithVolume(filters = {}) {
    try {
      const markets = await this.exchange.loadMarkets();
      const tickers = await this.exchange.fetchTickers();

      let tokens = [];

      for (const symbol in markets) {
        const market = markets[symbol];
        const ticker = tickers[symbol];

        // Apply same filters as getAllTokens
        if (filters.quoteAsset && market.quote !== filters.quoteAsset) continue;
        if (!market.active) continue;
        if (market.type !== 'spot') continue;

        if (filters.excludeTokens) {
          const symbolUpper = symbol.toUpperCase();
          let shouldExclude = false;
          for (const pattern of filters.excludeTokens) {
            if (symbolUpper.includes(pattern)) {
              shouldExclude = true;
              break;
            }
          }
          if (shouldExclude) continue;
        }

        const volume24h = ticker?.quoteVolume || 0;

        // Check if token is in favorite list (bypass volume filter)
        const baseToken = market.base; // Extract base token (e.g., 'BTC' from 'BTC/USDT')
        const isFavorite = filters.favoriteTokens && filters.favoriteTokens.includes(baseToken);

        // Skip volume filter for favorite tokens
        if (!isFavorite && filters.minVolume24h && volume24h < filters.minVolume24h) continue;

        tokens.push({
          symbol: symbol,
          volume24h: volume24h,
          price: ticker?.last || 0
        });
      }

      // Sort by 24h volume descending
      tokens.sort((a, b) => b.volume24h - a.volume24h);

      return tokens;
    } catch (error) {
      throw new Error(`${this.name} - Error fetching tokens with volume: ${error.message}`);
    }
  }

  /**
   * Check if a trading pair has futures on Gate.io
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<boolean>} True if futures market exists
   */
  async hasFutures(symbol) {
    try {
      // Load all markets including futures
      const markets = await this.exchange.loadMarkets();

      // Convert spot symbol to futures symbol format (e.g., BTC/USDT -> BTC/USDT:USDT)
      const futuresSymbol = symbol.includes(':') ? symbol : `${symbol}:USDT`;

      // Check if futures market exists and is active
      const futuresMarket = markets[futuresSymbol];

      if (!futuresMarket) {
        return false;
      }

      // Verify it's a futures/swap market and is active
      return (futuresMarket.type === 'swap' || futuresMarket.type === 'future') && futuresMarket.active;
    } catch (error) {
      console.error(`${this.name} - Error checking futures for ${symbol}: ${error.message}`);
      return false;
    }
  }

  /**
   * Check if exchange is operational
   * @returns {Promise<boolean>}
   */
  async checkStatus() {
    try {
      // Try fetching markets as a more reliable status check
      const markets = await this.exchange.loadMarkets();
      return markets && Object.keys(markets).length > 0;
    } catch (error) {
      console.error(`Status check error: ${error.message}`);
      return false;
    }
  }
}

module.exports = GateTracker;
