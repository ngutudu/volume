const ccxt = require('ccxt');
const MarketCapFetcher = require('../utils/marketCapFetcher');

/**
 * Calculate RSI (Relative Strength Index)
 * @param {Array} closes - Array of closing prices
 * @param {number} period - RSI period (default 14)
 * @returns {number|null} RSI value
 */
function calculateRSI(closes, period = 14) {
  if (closes.length < period + 1) return null;

  let gains = 0;
  let losses = 0;

  // Calculate initial average gain/loss
  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  // Calculate smoothed RS for remaining periods
  for (let i = period + 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) {
      avgGain = (avgGain * (period - 1) + change) / period;
      avgLoss = (avgLoss * (period - 1)) / period;
    } else {
      avgGain = (avgGain * (period - 1)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.abs(change)) / period;
    }
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

/**
 * Calculate EMA (Exponential Moving Average)
 * @param {Array} data - Array of values
 * @param {number} period - EMA period
 * @returns {number|null} EMA value
 */
function calculateEMA(data, period) {
  if (data.length < period) return null;

  const multiplier = 2 / (period + 1);
  let ema = data.slice(0, period).reduce((sum, val) => sum + val, 0) / period;

  for (let i = period; i < data.length; i++) {
    ema = (data[i] - ema) * multiplier + ema;
  }

  return ema;
}

/**
 * Calculate MACD (Moving Average Convergence Divergence)
 * @param {Array} closes - Array of closing prices
 * @returns {Object|null} MACD values {macd, signal, histogram}
 */
function calculateMACD(closes) {
  if (closes.length < 26) return null;

  const ema12 = calculateEMA(closes, 12);
  const ema26 = calculateEMA(closes, 26);

  if (ema12 === null || ema26 === null) return null;

  const macd = ema12 - ema26;

  // Calculate signal line (9-period EMA of MACD)
  // For simplicity, we'll return the MACD value without signal line for now
  // A proper implementation would need to track MACD history

  return {
    macd: macd,
    signal: null,
    histogram: null
  };
}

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
  }

  /**
   * Get volume for a specific token
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<Object>} Volume data with current and previous candles
   */
  async getM15Volume(symbol) {
    try {
      // Fetch OHLCV data for configured timeframe (30 candles for RSI/MACD calculation)
      const ohlcv = await this.exchange.fetchOHLCV(symbol, this.timeframe, undefined, 30);

      if (!ohlcv || ohlcv.length < 2) {
        throw new Error(`Insufficient data available for ${symbol}`);
      }

      // Get candles: [0] = previous, [1] = current
      const candle1 = ohlcv[0]; // Previous
      const candle2 = ohlcv[1]; // Current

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

      // Try to fetch Open Interest and Funding Rate data (for futures/perpetual contracts)
      let previousOI = this.oiCache.get(symbol) || null;
      let currentOI = null;
      let oiChange = null;
      let oiChangePercent = null;
      let fundingRate = null;

      try {
        // Gate.io uses REST API for futures data
        // Convert symbol format: BTC/USDT -> BTC_USDT
        const gateSymbol = symbol.replace('/', '_');
        const axios = require('axios');

        const contractRes = await axios.get(`https://api.gateio.ws/api/v4/futures/usdt/contracts/${gateSymbol}`);

        if (contractRes && contractRes.data) {
          // Gate.io uses 'position_size' for Open Interest (in contracts)
          currentOI = contractRes.data.position_size ? parseFloat(contractRes.data.position_size) : null;

          // Get funding rate (already in decimal format)
          fundingRate = contractRes.data.funding_rate ? parseFloat(contractRes.data.funding_rate) : null;

          // Store current OI for next comparison and calculate change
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

          if (fundingRate !== null) {
            console.log(`[${this.name}] ${symbol} Funding Rate: ${(fundingRate * 100).toFixed(4)}%`);
          }
        }
      } catch (oiError) {
        // Futures contract not available for this symbol
        // Only log unexpected errors (not "not found" messages)
        if (!oiError.message.includes('not found') && !oiError.response?.status === 404) {
          console.log(`[${this.name}] ${symbol} - Futures data error: ${oiError.message}`);
        }
      }

      // Fetch market cap from CoinMarketCap
      let marketCap = null;
      if (this.marketCapFetcher) {
        marketCap = await this.marketCapFetcher.fetchMarketCap(symbol);
      }

      // Calculate technical indicators
      const closes = ohlcv.map(candle => candle[4]);
      const rsi = calculateRSI(closes, 14);
      const macd = calculateMACD(closes);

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
          macd: macd
        },

        // Funding rate
        fundingRate: fundingRate,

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
