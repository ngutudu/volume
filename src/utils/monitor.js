const EventEmitter = require('events');

class VolumeMonitor extends EventEmitter {
  constructor(aggregator, config, cexFilter = null) {
    super();
    this.aggregator = aggregator;
    this.config = config;
    this.cexFilter = cexFilter; // Store CEX filter for checking Upbit listings
    this.isRunning = false;
    this.intervalId = null;
    this.volumeHistory = new Map();
    this.notificationCache = new Map(); // Cache for preventing duplicate notifications
    this.cacheDuration = 10 * 60 * 1000; // 10 minutes in milliseconds
  }

  /**
   * Start monitoring volumes
   */
  start() {
    if (this.isRunning) {
      console.log('Monitor is already running');
      return;
    }

    this.isRunning = true;
    console.log(`Volume monitor started - checking every ${this.config.updateInterval}ms`);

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

    console.log('Volume monitor stopped');
  }

  /**
   * Main monitoring logic
   */
  async monitor() {
    try {
      console.log(`\n[${new Date().toLocaleTimeString()}] Checking ${this.config.tokens.length} tokens...`);
      const startTime = Date.now();

      const results = await this.aggregator.getMultipleTokenVolumes(this.config.tokens);

      let processed = 0;
      for (const [symbol, exchangeData] of Object.entries(results)) {
        processed++;

        // Store volume data
        this.storeVolumeData(symbol, exchangeData);

        // Check for volume alerts
        this.checkVolumeAlerts(symbol, exchangeData);

        // Emit volume update event
        this.emit('volumeUpdate', {
          symbol,
          data: exchangeData,
          timestamp: Date.now()
        });
      }

      // Clean expired notification cache entries periodically
      this.cleanNotificationCache();

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[${new Date().toLocaleTimeString()}] Completed ${processed} tokens in ${elapsed}s. Next check in ${this.config.updateInterval / 1000}s\n`);
    } catch (error) {
      this.emit('error', {
        message: 'Error during monitoring',
        error: error.message,
        timestamp: Date.now()
      });
    }
  }

  /**
   * Store volume data in history
   * @param {string} symbol - Trading pair
   * @param {Array} data - Exchange data
   */
  storeVolumeData(symbol, data) {
    if (!this.volumeHistory.has(symbol)) {
      this.volumeHistory.set(symbol, []);
    }

    const history = this.volumeHistory.get(symbol);
    history.push({
      timestamp: Date.now(),
      data: data
    });

    // Keep only last 100 entries
    if (history.length > 100) {
      history.shift();
    }
  }

  /**
   * Check if volume exceeds threshold or has significant spike
   * @param {string} symbol - Trading pair
   * @param {Array} exchangeData - Exchange data
   */
  async checkVolumeAlerts(symbol, exchangeData) {
    // Check if token is blacklisted
    if (this.isBlacklisted(symbol)) {
      return; // Skip blacklisted tokens
    }

    for (const data of exchangeData) {
      if (data.error) continue;

      // Check for volume spike (percentage increase)
      if (this.config.volumeSpike?.enabled && data.comparison) {
        const spikeThreshold = this.config.volumeSpike.thresholdPercent;
        const minVolumeUSDT = this.config.volumeSpike.minVolumeUSDT || 0;

        // Calculate price change
        const priceChange = data.current.close - data.previous.close;
        const priceChangePercent = data.previous.close > 0
          ? ((priceChange / data.previous.close) * 100)
          : 0;
        const isPriceIncreasing = priceChange > 0;

        // Check if token meets Telegram alert criteria: >300% volume + >1% price
        // Only process and log tokens that will actually be sent to Telegram
        const meetsExtremeVolumeCriteria = data.comparison.volumeChangePercentUSDT > 300 && priceChangePercent > 1;

        if (meetsExtremeVolumeCriteria) {
          // Only track Binance Alpha exclusive tokens (on Binance but NOT on Upbit or Bithumb)
          if (this.cexFilter) {
            try {
              const isBinanceExclusive = await this.cexFilter.isBinanceAlphaExclusive(symbol);

              if (!isBinanceExclusive) {
                // Check individual exchanges to provide specific skip reason
                const [isOnBinance, isOnUpbit, isOnBithumb] = await Promise.all([
                  this.cexFilter.isTokenOnExchange(symbol, 'binance'),
                  this.cexFilter.isTokenOnExchange(symbol, 'upbit'),
                  this.cexFilter.isTokenOnExchange(symbol, 'bithumb')
                ]);

                if (!isOnBinance) {
                  console.log(`\n[SKIPPED] ${symbol} - Not on Binance Alpha\n`);
                } else if (isOnUpbit) {
                  console.log(`\n[SKIPPED] ${symbol} - Listed on Upbit\n`);
                } else if (isOnBithumb) {
                  console.log(`\n[SKIPPED] ${symbol} - Listed on Bithumb\n`);
                }
                continue;
              }

              // Check if token has futures pair on Gate.io (if required)
              if (this.config.volumeSpike.requireFuturesPair) {
                const hasGateFutures = await this.cexFilter.isTokenOnExchange(symbol, 'gateFutures');

                if (!hasGateFutures) {
                  console.log(`\n[SKIPPED] ${symbol} - No futures pair on Gate.io (spot-only)\n`);
                  continue;
                }
              }
            } catch (error) {
              console.error(`  ⚠️  Failed to check CEX listings for ${symbol}: ${error.message}`);
              // Continue with alert even if check fails
            }
          }

          // Log only tokens that meet Telegram criteria
          console.log(`\n[TELEGRAM ALERT] ${symbol} on ${data.exchange}:`);
          console.log(`  Volume Change: ${data.comparison.volumeChangePercentUSDT.toFixed(2)}% (>300%)`);
          console.log(`  Price Change: ${priceChangePercent.toFixed(2)}% (>1%)`);

          // Check if notification was already sent recently
          if (this.isNotificationCached(symbol, data.exchange)) {
            console.log(`  ⏭️  Skipping - already notified (cached)\n`);
            continue;
          }

          // Cache this notification
          this.cacheNotification(symbol, data.exchange);

          // Check if token is in favorites list (load from file for latest)
          const baseToken = symbol.split('/')[0].toUpperCase();
          const favorites = this.loadFavorites();
          const isFavorite = favorites.includes(baseToken);

          console.log(`  📨 SENDING TELEGRAM ALERT\n`);

          this.emit('volumeSpike', {
            symbol,
            exchange: data.exchange,
            current: data.current,
            previous: data.previous,
            comparison: {
              ...data.comparison,
              priceChange: priceChange,
              priceChangePercent: priceChangePercent
            },
            marketCap: data.marketCap,
            indicators: data.indicators,
            fundingRate: data.fundingRate,
            isFavorite: isFavorite,
            threshold: spikeThreshold,
            timestamp: Date.now(),
            message: `Volume spike detected: ${symbol} on ${data.exchange} - ${data.comparison.volumeChangePercentUSDT.toFixed(2)}% increase, Price: +${priceChangePercent.toFixed(2)}%`
          });
        }
      }

      // Check for absolute volume threshold
      const absoluteThreshold = this.config.volumeThresholds?.[symbol];
      if (absoluteThreshold && data.current?.volumeUSDT > absoluteThreshold) {
        this.emit('volumeAlert', {
          symbol,
          exchange: data.exchange,
          volume: data.current.volume,
          volumeUSDT: data.current.volumeUSDT,
          threshold: absoluteThreshold,
          timestamp: Date.now(),
          message: `Volume alert: ${symbol} on ${data.exchange} - ${data.current.volumeUSDT.toFixed(2)} USDT (threshold: ${absoluteThreshold})`
        });
      }
    }
  }

  /**
   * Check if a token notification is cached (already sent recently)
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @param {string} exchange - Exchange name
   * @returns {boolean}
   */
  isNotificationCached(symbol, exchange) {
    const cacheKey = `${exchange}:${symbol}`;
    const cachedTime = this.notificationCache.get(cacheKey);

    if (!cachedTime) {
      return false;
    }

    const now = Date.now();
    const elapsed = now - cachedTime;

    // Check if cache has expired
    if (elapsed >= this.cacheDuration) {
      this.notificationCache.delete(cacheKey);
      return false;
    }

    return true;
  }

  /**
   * Add a token notification to cache
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @param {string} exchange - Exchange name
   */
  cacheNotification(symbol, exchange) {
    const cacheKey = `${exchange}:${symbol}`;
    this.notificationCache.set(cacheKey, Date.now());
  }

  /**
   * Clean expired notifications from cache
   */
  cleanNotificationCache() {
    const now = Date.now();
    for (const [key, timestamp] of this.notificationCache.entries()) {
      if (now - timestamp >= this.cacheDuration) {
        this.notificationCache.delete(key);
      }
    }
  }

  /**
   * Load favorite tokens from file
   * @returns {Array<string>} Array of favorite token symbols
   */
  loadFavorites() {
    const fs = require('fs');
    const path = require('path');
    const favoritesFile = path.join(__dirname, '../../config/favorites.json');

    try {
      if (fs.existsSync(favoritesFile)) {
        const data = fs.readFileSync(favoritesFile, 'utf8');
        const favorites = JSON.parse(data);
        return favorites.tokens || [];
      }
    } catch (error) {
      // Silently fail and use config default
    }

    // Return default from config if file doesn't exist
    return this.config?.favoriteTokens || [];
  }

  /**
   * Check if a token is blacklisted
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {boolean}
   */
  isBlacklisted(symbol) {
    // Check exact match in blacklist
    if (this.config.blacklist?.includes(symbol)) {
      return true;
    }

    // Check if symbol matches any ignore patterns
    if (this.config.ignorePatterns) {
      const symbolUpper = symbol.toUpperCase();
      for (const pattern of this.config.ignorePatterns) {
        if (symbolUpper.includes(pattern.toUpperCase())) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Get volume history for a symbol
   * @param {string} symbol - Trading pair
   * @param {number} limit - Number of entries to return
   * @returns {Array}
   */
  getHistory(symbol, limit = 10) {
    const history = this.volumeHistory.get(symbol) || [];
    return history.slice(-limit);
  }

  /**
   * Get current status
   * @returns {Object}
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      trackedTokens: this.config.tokens,
      updateInterval: this.config.updateInterval,
      cacheDuration: this.cacheDuration / 1000 / 60, // in minutes
      cachedNotifications: this.notificationCache.size,
      historySize: Array.from(this.volumeHistory.entries()).map(([symbol, history]) => ({
        symbol,
        entries: history.length
      }))
    };
  }
}

module.exports = VolumeMonitor;
