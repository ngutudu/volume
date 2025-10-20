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

class BybitTracker {
  constructor(config, cmcApiKey, timeframe = '5m') {
    this.exchange = new ccxt.bybit({
      apiKey: config.apiKey,
      secret: config.secret,
      enableRateLimit: true,
      options: {
        defaultType: 'linear' // Use USDT perpetual contracts
      }
    });
    this.name = 'Bybit';
    this.timeframe = timeframe; // Configurable timeframe
    this.oiCache = new Map(); // Cache for OI to compare with previous values
    this.marketCapFetcher = cmcApiKey ? new MarketCapFetcher(cmcApiKey) : null;
  }

  /**
   * Get volume and OI for a specific token
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT' or 'BTC/USDT:USDT')
   * @returns {Promise<Object>} Volume and OI data with current and previous candles
   */
  async getM15Volume(symbol) {
    try {
      // Convert to perpetual symbol if needed
      const perpSymbol = symbol.includes(':') ? symbol : `${symbol}:USDT`;

      // Fetch OHLCV data for configured timeframe (30 candles for RSI/MACD calculation)
      const ohlcv = await this.exchange.fetchOHLCV(perpSymbol, this.timeframe, undefined, 30);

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

      // Fetch Open Interest and Funding Rate data
      let previousOI = this.oiCache.get(symbol) || null;
      let currentOI = null;
      let oiChange = null;
      let oiChangePercent = null;
      let fundingRate = null;

      try {
        const openInterest = await this.exchange.fetchOpenInterest(perpSymbol);
        currentOI = openInterest?.openInterestAmount || openInterest?.openInterestValue || null;

        // Fetch funding rate
        const fundingRateData = await this.exchange.fetchFundingRate(perpSymbol);
        fundingRate = fundingRateData?.fundingRate || null;

        // Store current OI for next comparison
        if (currentOI) {
          if (previousOI) {
            oiChange = currentOI - previousOI;
            oiChangePercent = previousOI > 0 ? ((oiChange / previousOI) * 100) : 0;
          }
          this.oiCache.set(symbol, currentOI);
        }

        if (fundingRate !== null) {
          console.log(`[${this.name}] ${symbol} Funding Rate: ${(fundingRate * 100).toFixed(4)}%`);
        }
      } catch (oiError) {
        // OI or funding rate not available for this symbol
        console.log(`Futures data not available for ${symbol} on ${this.name}: ${oiError.message}`);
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

        // Volume and OI comparison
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
   * Check if exchange is operational
   * @returns {Promise<boolean>}
   */
  async checkStatus() {
    try {
      const markets = await this.exchange.loadMarkets();
      return markets && Object.keys(markets).length > 0;
    } catch (error) {
      console.error(`${this.name} status check error: ${error.message}`);
      return false;
    }
  }
}

module.exports = BybitTracker;
