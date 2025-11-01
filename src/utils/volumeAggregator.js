class VolumeAggregator {
  constructor() {
    this.trackers = [];
  }

  /**
   * Add exchange tracker to aggregator
   * @param {Object} tracker - Exchange tracker instance
   */
  addTracker(tracker) {
    this.trackers.push(tracker);
  }

  /**
   * Get M15 volume from all exchanges for a specific token
   * @param {string} symbol - Trading pair (e.g., 'BTC/USDT')
   * @returns {Promise<Array>} Array of volume data from all exchanges
   */
  async getVolumeFromAllExchanges(symbol) {
    const promises = this.trackers.map(tracker =>
      tracker.getM15Volume(symbol).catch(error => ({
        exchange: tracker.name,
        symbol: symbol,
        error: error.message,
        timestamp: Date.now()
      }))
    );

    return await Promise.all(promises);
  }

  /**
   * Get M15 volumes for multiple tokens from all exchanges
   * @param {Array<string>} symbols - Array of trading pairs
   * @returns {Promise<Object>} Object with symbol as key and array of exchange data as value
   */
  async getMultipleTokenVolumes(symbols) {
    const results = {};
    const batchSize = 10; // Process 10 tokens in parallel

    // Process symbols in batches
    for (let i = 0; i < symbols.length; i += batchSize) {
      const batch = symbols.slice(i, i + batchSize);

      // Fetch batch in parallel
      const batchPromises = batch.map(async symbol => {
        return {
          symbol,
          data: await this.getVolumeFromAllExchanges(symbol)
        };
      });

      const batchResults = await Promise.all(batchPromises);

      // Store results
      for (const { symbol, data } of batchResults) {
        results[symbol] = data;
      }
    }

    return results;
  }

  /**
   * Get combined volume data across all exchanges
   * @param {string} symbol - Trading pair
   * @returns {Promise<Object>} Aggregated volume data
   */
  async getAggregatedVolume(symbol) {
    const exchangeData = await this.getVolumeFromAllExchanges(symbol);

    const successful = exchangeData.filter(data => !data.error);
    const failed = exchangeData.filter(data => data.error);

    if (successful.length === 0) {
      return {
        symbol: symbol,
        success: false,
        error: 'No exchanges returned valid data',
        failedExchanges: failed
      };
    }

    const totalVolume = successful.reduce((sum, data) => sum + (data.volume || 0), 0);
    const totalVolumeUSDT = successful.reduce((sum, data) => sum + (data.volumeUSDT || 0), 0);
    const avgPrice = successful.reduce((sum, data) => sum + (data.close || 0), 0) / successful.length;

    return {
      symbol: symbol,
      success: true,
      timestamp: Date.now(),
      datetime: new Date().toISOString(),
      totalVolume: totalVolume,
      totalVolumeUSDT: totalVolumeUSDT,
      averagePrice: avgPrice,
      exchangeCount: successful.length,
      exchanges: successful,
      failedExchanges: failed.length > 0 ? failed : undefined
    };
  }

  /**
   * Check status of all exchanges
   * @returns {Promise<Object>} Status of each exchange
   */
  async checkAllExchangesStatus() {
    const statuses = {};

    for (const tracker of this.trackers) {
      try {
        const status = await tracker.checkStatus();
        statuses[tracker.name] = { operational: status };
      } catch (error) {
        statuses[tracker.name] = { operational: false, error: error.message };
      }
    }

    return statuses;
  }
}

module.exports = VolumeAggregator;
