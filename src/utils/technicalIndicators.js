/**
 * Technical Indicators Calculator
 * Calculates EMA, RSI, MACD for trend analysis
 */

class TechnicalIndicators {
  /**
   * Calculate Exponential Moving Average (EMA)
   * @param {Array<number>} data - Array of prices (close prices)
   * @param {number} period - EMA period (e.g., 9, 21, 50, 200)
   * @returns {number|null} EMA value or null if insufficient data
   */
  static calculateEMA(data, period) {
    if (!data || data.length < period) {
      return null;
    }

    const multiplier = 2 / (period + 1);

    // Calculate initial SMA for first EMA value
    let ema = data.slice(0, period).reduce((sum, val) => sum + val, 0) / period;

    // Calculate EMA for remaining values
    for (let i = period; i < data.length; i++) {
      ema = (data[i] - ema) * multiplier + ema;
    }

    return ema;
  }

  /**
   * Calculate multiple EMAs at once
   * @param {Array<number>} data - Array of prices
   * @param {Array<number>} periods - Array of periods [9, 21, 50, 200]
   * @returns {Object} Object with EMA values
   */
  static calculateEMAs(data, periods = [9, 21, 50, 200]) {
    const emas = {};

    for (const period of periods) {
      emas[`ema${period}`] = this.calculateEMA(data, period);
    }

    return emas;
  }

  /**
   * Calculate Relative Strength Index (RSI)
   * @param {Array<number>} data - Array of prices (close prices)
   * @param {number} period - RSI period (default: 14)
   * @returns {number|null} RSI value (0-100) or null if insufficient data
   */
  static calculateRSI(data, period = 14) {
    if (!data || data.length < period + 1) {
      return null;
    }

    // Calculate price changes
    const changes = [];
    for (let i = 1; i < data.length; i++) {
      changes.push(data[i] - data[i - 1]);
    }

    // Separate gains and losses
    let avgGain = 0;
    let avgLoss = 0;

    // Initial average gain/loss (SMA)
    for (let i = 0; i < period; i++) {
      if (changes[i] > 0) {
        avgGain += changes[i];
      } else {
        avgLoss += Math.abs(changes[i]);
      }
    }
    avgGain /= period;
    avgLoss /= period;

    // Calculate smoothed averages (EMA style)
    for (let i = period; i < changes.length; i++) {
      const gain = changes[i] > 0 ? changes[i] : 0;
      const loss = changes[i] < 0 ? Math.abs(changes[i]) : 0;

      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }

    // Calculate RSI
    if (avgLoss === 0) {
      return 100;
    }

    const rs = avgGain / avgLoss;
    const rsi = 100 - (100 / (1 + rs));

    return rsi;
  }

  /**
   * Calculate MACD (Moving Average Convergence Divergence)
   * @param {Array<number>} data - Array of prices (close prices)
   * @param {number} fastPeriod - Fast EMA period (default: 12)
   * @param {number} slowPeriod - Slow EMA period (default: 26)
   * @param {number} signalPeriod - Signal line period (default: 9)
   * @returns {Object|null} {macd, signal, histogram} or null if insufficient data
   */
  static calculateMACD(data, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
    if (!data || data.length < slowPeriod + signalPeriod) {
      return null;
    }

    // Calculate fast and slow EMAs
    const fastEMA = this.calculateEMA(data, fastPeriod);
    const slowEMA = this.calculateEMA(data, slowPeriod);

    if (fastEMA === null || slowEMA === null) {
      return null;
    }

    // MACD line = Fast EMA - Slow EMA
    const macdLine = fastEMA - slowEMA;

    // Calculate signal line (EMA of MACD line)
    // We need to calculate MACD values for all periods to get signal EMA
    const macdValues = [];
    const multiplier = 2 / (slowPeriod + 1);

    // Calculate initial SMA for fast EMA
    let currentFastEMA = data.slice(0, fastPeriod).reduce((sum, val) => sum + val, 0) / fastPeriod;

    // Calculate initial SMA for slow EMA
    let currentSlowEMA = data.slice(0, slowPeriod).reduce((sum, val) => sum + val, 0) / slowPeriod;

    // Generate MACD values
    for (let i = slowPeriod; i < data.length; i++) {
      // Update fast EMA
      const fastMultiplier = 2 / (fastPeriod + 1);
      currentFastEMA = (data[i] - currentFastEMA) * fastMultiplier + currentFastEMA;

      // Update slow EMA
      const slowMultiplier = 2 / (slowPeriod + 1);
      currentSlowEMA = (data[i] - currentSlowEMA) * slowMultiplier + currentSlowEMA;

      // Calculate MACD value
      macdValues.push(currentFastEMA - currentSlowEMA);
    }

    // Calculate signal line (EMA of MACD values)
    const signalLine = this.calculateEMA(macdValues, signalPeriod);

    if (signalLine === null) {
      return null;
    }

    // Histogram = MACD - Signal
    const histogram = macdLine - signalLine;

    return {
      macd: macdLine,
      signal: signalLine,
      histogram: histogram,
      isBullish: histogram > 0,
      isRising: macdValues.length >= 2 && macdValues[macdValues.length - 1] > macdValues[macdValues.length - 2]
    };
  }

  /**
   * Detect if price is in an uptrend based on multiple indicators
   * @param {Array<number>} closes - Array of close prices (at least 200 candles for best results)
   * @param {Object} options - Detection options
   * @returns {Object} Uptrend analysis with signals
   */
  static detectUptrend(closes, options = {}) {
    const {
      emaPeriods = [9, 21, 50],
      rsiPeriod = 14,
      macdFast = 12,
      macdSlow = 26,
      macdSignal = 9,
      rsiOverboughtThreshold = 70,
      rsiOversoldThreshold = 30,
      rsiUptrendMin = 50
    } = options;

    if (!closes || closes.length < 50) {
      return {
        isUptrend: false,
        confidence: 0,
        reason: 'Insufficient data',
        signals: {}
      };
    }

    // Calculate indicators
    const emas = this.calculateEMAs(closes, emaPeriods);
    const rsi = this.calculateRSI(closes, rsiPeriod);
    const macd = this.calculateMACD(closes, macdFast, macdSlow, macdSignal);
    const currentPrice = closes[closes.length - 1];

    // Check price trend (higher highs and higher lows)
    const recentPrices = closes.slice(-10);
    const isHigherLows = recentPrices[recentPrices.length - 1] > Math.min(...recentPrices.slice(0, 5));

    // Analyze signals
    const signals = {
      // EMA alignment: short > mid > long
      emaAlignment: emaPeriods.every((period, index) => {
        if (index === emaPeriods.length - 1) return true;
        const current = emas[`ema${period}`];
        const next = emas[`ema${emaPeriods[index + 1]}`];
        return current !== null && next !== null && current > next;
      }),

      // Price above EMAs
      priceAboveEMA9: emas.ema9 !== null && currentPrice > emas.ema9,
      priceAboveEMA21: emas.ema21 !== null && currentPrice > emas.ema21,
      priceAboveEMA50: emas.ema50 !== null && currentPrice > emas.ema50,

      // RSI in bullish range (50-70)
      rsiBullish: rsi !== null && rsi > rsiUptrendMin && rsi < rsiOverboughtThreshold,
      rsiNotOverbought: rsi !== null && rsi < rsiOverboughtThreshold,

      // MACD bullish
      macdBullish: macd !== null && macd.isBullish,
      macdRising: macd !== null && macd.isRising,

      // Price action
      higherLows: isHigherLows
    };

    // Calculate confidence score (0-100)
    let score = 0;
    let maxScore = 0;

    // EMA signals (40 points max)
    if (signals.emaAlignment) score += 15;
    maxScore += 15;

    if (signals.priceAboveEMA9) score += 10;
    maxScore += 10;

    if (signals.priceAboveEMA21) score += 10;
    maxScore += 10;

    if (signals.priceAboveEMA50) score += 5;
    maxScore += 5;

    // RSI signals (25 points max)
    if (signals.rsiBullish) score += 15;
    maxScore += 15;

    if (signals.rsiNotOverbought) score += 10;
    maxScore += 10;

    // MACD signals (25 points max)
    if (signals.macdBullish) score += 15;
    maxScore += 15;

    if (signals.macdRising) score += 10;
    maxScore += 10;

    // Price action (10 points max)
    if (signals.higherLows) score += 10;
    maxScore += 10;

    const confidence = Math.round((score / maxScore) * 100);

    // Determine uptrend status
    // Strong uptrend: >= 70% confidence
    // Moderate uptrend: >= 50% confidence
    const isUptrend = confidence >= 50;
    const strength = confidence >= 70 ? 'STRONG' : confidence >= 50 ? 'MODERATE' : 'WEAK';

    return {
      isUptrend,
      confidence,
      strength,
      signals,
      indicators: {
        ema9: emas.ema9,
        ema21: emas.ema21,
        ema50: emas.ema50,
        ema200: emas.ema200,
        rsi: rsi,
        macd: macd ? macd.macd : null,
        macdSignal: macd ? macd.signal : null,
        macdHistogram: macd ? macd.histogram : null
      },
      currentPrice
    };
  }

  /**
   * Get simple trend emoji indicator
   * @param {Object} uptrendData - Result from detectUptrend()
   * @returns {string} Emoji representation
   */
  static getTrendEmoji(uptrendData) {
    if (!uptrendData.isUptrend) return '📉';
    if (uptrendData.strength === 'STRONG') return '🚀';
    if (uptrendData.strength === 'MODERATE') return '📈';
    return '➡️';
  }

  /**
   * Format indicators for display
   * @param {Object} indicators - Indicators object
   * @returns {string} Formatted string
   */
  static formatIndicators(indicators) {
    const lines = [];

    if (indicators.ema9 !== null) {
      lines.push(`EMA9: ${indicators.ema9.toFixed(6)}`);
    }
    if (indicators.ema21 !== null) {
      lines.push(`EMA21: ${indicators.ema21.toFixed(6)}`);
    }
    if (indicators.ema50 !== null) {
      lines.push(`EMA50: ${indicators.ema50.toFixed(6)}`);
    }
    if (indicators.rsi !== null) {
      lines.push(`RSI: ${indicators.rsi.toFixed(2)}`);
    }
    if (indicators.macd !== null) {
      lines.push(`MACD: ${indicators.macd.toFixed(6)}`);
    }

    return lines.join(', ');
  }
}

module.exports = TechnicalIndicators;
