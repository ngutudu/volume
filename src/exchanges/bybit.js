const ccxt = require('ccxt');
const MarketCapFetcher = require('../utils/marketCapFetcher');
const TechnicalIndicators = require('../utils/technicalIndicators');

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

      // Fetch OHLCV data for configured timeframe (200 candles for full EMA/RSI/MACD analysis)
      const ohlcv = await this.exchange.fetchOHLCV(perpSymbol, this.timeframe, undefined, 200);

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

      // Fetch Open Interest data
      let previousOI = this.oiCache.get(symbol) || null;
      let currentOI = null;
      let oiChange = null;
      let oiChangePercent = null;

      try {
        const openInterest = await this.exchange.fetchOpenInterest(perpSymbol);
        currentOI = openInterest?.openInterestAmount || openInterest?.openInterestValue || null;

        // Store current OI for next comparison
        if (currentOI) {
          if (previousOI) {
            oiChange = currentOI - previousOI;
            oiChangePercent = previousOI > 0 ? ((oiChange / previousOI) * 100) : 0;
          }
          this.oiCache.set(symbol, currentOI);
        }
      } catch (oiError) {
        // OI not available for this symbol
        console.log(`Futures data not available for ${symbol} on ${this.name}: ${oiError.message}`);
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
