/**
 * SIGNAL-BOT Monitor
 *
 * Monitors technical indicators and emits alerts when
 * STRONG uptrend signals are detected (≥70% confidence)
 */

const EventEmitter = require('events');
const TechnicalIndicators = require('./technicalIndicators');

class SignalMonitor extends EventEmitter {
  constructor(aggregator, config, cexFilter = null) {
    super();
    this.aggregator = aggregator;
    this.config = config;
    this.cexFilter = cexFilter;
    this.isRunning = false;
    this.intervalId = null;
    this.signalHistory = new Map(); // Track signals per token
    this.alertCache = new Map(); // Cooldown cache
  }

  /**
   * Start monitoring for uptrend signals
   */
  start() {
    if (this.isRunning) {
      console.log('Signal monitor is already running');
      return;
    }

    this.isRunning = true;
    console.log(`🎯 SIGNAL-BOT started - checking every ${this.config.updateInterval / 1000}s`);
    console.log(`📊 Timeframe: ${this.config.timeframe}`);
    console.log(`🎚️  Min Confidence: ${this.config.uptrendDetection.minConfidence}%`);
    console.log(`📋 Monitoring ${this.config.tokens.length} tokens\n`);

    this.monitor();
    this.intervalId = setInterval(() => this.monitor(), this.config.updateInterval);
  }

  /**
   * Stop monitoring
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    console.log('Signal monitor stopped');
  }

  /**
   * Main monitoring logic
   */
  async monitor() {
    try {
      console.log(`\n[${new Date().toLocaleTimeString()}] 🔍 Scanning ${this.config.tokens.length} tokens for uptrend signals...`);
      const startTime = Date.now();

      const results = await this.aggregator.getMultipleTokenVolumes(this.config.tokens);

      let processed = 0;
      let signalsFound = 0;

      for (const [symbol, exchangeData] of Object.entries(results)) {
        processed++;

        // Store signal data
        this.storeSignalData(symbol, exchangeData);

        // Check for uptrend signals
        const found = await this.checkUptrendSignals(symbol, exchangeData);
        if (found) signalsFound++;

        // Emit update event
        this.emit('signalUpdate', {
          symbol,
          data: exchangeData,
          timestamp: Date.now()
        });
      }

      // Clean expired alert cache entries
      this.cleanAlertCache();

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[${new Date().toLocaleTimeString()}] ✅ Completed ${processed} tokens in ${elapsed}s | Signals: ${signalsFound}\n`);
    } catch (error) {
      this.emit('error', {
        message: 'Error during signal monitoring',
        error: error.message,
        timestamp: Date.now()
      });
    }
  }

  /**
   * Store signal data in history
   */
  storeSignalData(symbol, data) {
    if (!this.signalHistory.has(symbol)) {
      this.signalHistory.set(symbol, []);
    }

    const history = this.signalHistory.get(symbol);
    history.push({
      timestamp: Date.now(),
      data: data
    });

    // Keep only last 50 entries
    if (history.length > 50) {
      history.shift();
    }
  }

  /**
   * Check if token shows uptrend signal
   */
  async checkUptrendSignals(symbol, exchangeData) {
    // Check blacklist
    if (this.isBlacklisted(symbol)) {
      return false;
    }

    let signalFound = false;

    for (const data of exchangeData) {
      if (data.error) continue;

      // Check if uptrend data exists
      if (!data.uptrend) continue;

      const { uptrend, indicators, current, previous, marketCap } = data;

      // Apply uptrend confidence filter
      if (!uptrend.isUptrend || uptrend.confidence < this.config.uptrendDetection.minConfidence) {
        continue;
      }

      // Require STRONG trend if configured
      if (this.config.uptrendDetection.requireStrongTrend && uptrend.strength !== 'STRONG') {
        continue;
      }

      // Additional indicator filters
      const indicatorConfig = this.config.uptrendDetection.indicators;

      if (indicatorConfig.requireMacdBullish && indicators?.macd && !indicators.macd.isBullish) {
        continue;
      }

      if (indicatorConfig.requirePriceAboveEMA9 && indicators?.ema9 && current?.close < indicators.ema9) {
        continue;
      }

      if (indicators?.rsi) {
        if (indicators.rsi < indicatorConfig.rsiMin || indicators.rsi >= indicatorConfig.rsiMax) {
          continue;
        }
      }

      // Check price filters
      if (current?.close < this.config.filters.minPrice) {
        continue;
      }

      // Check market cap filters
      if (marketCap) {
        if (marketCap < this.config.filters.minMarketCap || marketCap > this.config.filters.maxMarketCap) {
          continue;
        }
      }

      // Check if alert was already sent recently (cooldown)
      if (this.isAlertCached(symbol, data.exchange)) {
        console.log(`  ⏭️  ${symbol} - Uptrend signal detected but in cooldown period`);
        continue;
      }

      // Cache this alert
      this.cacheAlert(symbol, data.exchange);

      // Check if token is in favorites
      const baseToken = symbol.split('/')[0].toUpperCase();
      const isFavorite = this.config.favoriteTokens.includes(baseToken);

      // Calculate price change
      const priceChange = current.close - previous.close;
      const priceChangePercent = previous.close > 0
        ? ((priceChange / previous.close) * 100)
        : 0;

      console.log(`\n🚀 [SIGNAL ALERT] ${symbol} on ${data.exchange}:`);
      console.log(`  Trend: ${uptrend.strength} UPTREND (${uptrend.confidence}%)`);
      console.log(`  RSI: ${indicators?.rsi?.toFixed(2) || 'N/A'}`);
      console.log(`  Price: $${current.close?.toFixed(6)} (${priceChangePercent > 0 ? '+' : ''}${priceChangePercent.toFixed(2)}%)`);
      console.log(`  📨 SENDING TELEGRAM SIGNAL\n`);

      signalFound = true;

      this.emit('uptrendSignal', {
        symbol,
        exchange: data.exchange,
        current: current,
        previous: previous,
        uptrend: uptrend,
        indicators: indicators,
        marketCap: marketCap,
        isFavorite: isFavorite,
        priceChange: priceChange,
        priceChangePercent: priceChangePercent,
        timestamp: Date.now(),
        message: `${uptrend.strength} uptrend detected: ${symbol} - ${uptrend.confidence}% confidence`
      });
    }

    return signalFound;
  }

  /**
   * Check if alert is cached (cooldown active)
   */
  isAlertCached(symbol, exchange) {
    const cacheKey = `${exchange}:${symbol}`;
    const cachedTime = this.alertCache.get(cacheKey);

    if (!cachedTime) {
      return false;
    }

    const now = Date.now();
    const elapsed = now - cachedTime;

    // Check if cooldown has expired
    if (elapsed >= this.config.alertCooldown) {
      this.alertCache.delete(cacheKey);
      return false;
    }

    return true;
  }

  /**
   * Cache alert to prevent duplicates
   */
  cacheAlert(symbol, exchange) {
    const cacheKey = `${exchange}:${symbol}`;
    this.alertCache.set(cacheKey, Date.now());
  }

  /**
   * Clean expired alerts from cache
   */
  cleanAlertCache() {
    const now = Date.now();
    for (const [key, timestamp] of this.alertCache.entries()) {
      if (now - timestamp >= this.config.alertCooldown) {
        this.alertCache.delete(key);
      }
    }
  }

  /**
   * Check if token is blacklisted
   */
  isBlacklisted(symbol) {
    return this.config.blacklist?.includes(symbol);
  }

  /**
   * Get signal history for a symbol
   */
  getHistory(symbol, limit = 10) {
    const history = this.signalHistory.get(symbol) || [];
    return history.slice(-limit);
  }

  /**
   * Get current status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      botName: this.config.botName,
      trackedTokens: this.config.tokens,
      updateInterval: this.config.updateInterval,
      minConfidence: this.config.uptrendDetection.minConfidence,
      cooldownMinutes: this.config.alertCooldown / 1000 / 60,
      cachedAlerts: this.alertCache.size,
      historySize: Array.from(this.signalHistory.entries()).map(([symbol, history]) => ({
        symbol,
        entries: history.length
      }))
    };
  }
}

module.exports = SignalMonitor;
