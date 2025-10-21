const config = require('./config/config');
const GateTracker = require('./src/exchanges/gate');
const VolumeAggregator = require('./src/utils/volumeAggregator');
const VolumeMonitor = require('./src/utils/monitor');
const Logger = require('./src/utils/logger');
const TelegramNotifier = require('./src/utils/telegram');
const CEXTokenFilter = require('./src/utils/cexTokenFilter');
const FundingRateMonitor = require('./src/utils/fundingRateMonitor');

// Initialize logger
const logger = new Logger(config.logLevel);

// Initialize CEX token filter (Binance, Upbit, Bithumb)
const cexFilter = new CEXTokenFilter();

// Initialize Telegram notifier
const telegram = new TelegramNotifier({
  ...config.telegram,
  volumeSpike: config.volumeSpike,
  cexFilter: cexFilter,
  timeframe: config.timeframe
});

// Initialize exchanges
const gateTracker = new GateTracker(config.exchanges.gate, config.coinMarketCap.apiKey, config.timeframe);

// Initialize aggregator
const aggregator = new VolumeAggregator();
aggregator.addTracker(gateTracker);

// Initialize monitor (pass cexFilter to check for Upbit listings)
const monitor = new VolumeMonitor(aggregator, config, cexFilter);

// Initialize funding rate monitor
const fundingRateMonitor = new FundingRateMonitor(config);

// Set up event handlers
// Commenting out volumeUpdate logging - only log when sending to Telegram
// monitor.on('volumeUpdate', (update) => {
//   logger.info(`Volume update for ${update.symbol}`);
//   update.data.forEach(volumeData => {
//     logger.logVolume(volumeData);
//   });
// });

monitor.on('volumeSpike', async (alert) => {
  logger.warn('VOLUME SPIKE DETECTED!', {
    symbol: alert.symbol,
    exchange: alert.exchange,
    changePercent: alert.comparison.volumeChangePercentUSDT,
    threshold: alert.threshold
  });

  console.log('\n' + '='.repeat(60));
  console.log(`📈 VOLUME SPIKE: ${alert.symbol} on ${alert.exchange}`);
  console.log(`Previous Volume: ${alert.previous.volumeUSDT?.toFixed(2)} USDT`);
  console.log(`Current Volume: ${alert.current.volumeUSDT?.toFixed(2)} USDT`);
  console.log(`Change: +${alert.comparison.volumeChangePercentUSDT?.toFixed(2)}% (Threshold: ${alert.threshold}%)`);
  console.log('='.repeat(60) + '\n');

  // Send telegram notification
  await telegram.sendVolumeAlert(alert);
});

monitor.on('volumeAlert', async (alert) => {
  logger.warn('VOLUME ALERT!', {
    symbol: alert.symbol,
    exchange: alert.exchange,
    volume: alert.volumeUSDT,
    threshold: alert.threshold
  });
  console.log('\n' + '='.repeat(60));
  console.log(`🚨 VOLUME ALERT: ${alert.symbol} on ${alert.exchange}`);
  console.log(`Volume: ${alert.volumeUSDT.toFixed(2)} USDT (Threshold: ${alert.threshold})`);
  console.log('='.repeat(60) + '\n');
});

monitor.on('error', async (error) => {
  logger.error('Monitor error', error);
  await telegram.sendError(`Monitor error: ${error.error || error.message}`);
});

// Handle graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Shutting down bot...');
  monitor.stop();
  fundingRateMonitor.stopMonitoring();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down bot...');
  monitor.stop();
  fundingRateMonitor.stopMonitoring();
  process.exit(0);
});

// Main function
async function main() {
  try {
    logger.info('='.repeat(60));
    logger.info('Ultimate Volume Tracker Bot Starting...');
    logger.info('='.repeat(60));

    // Check exchange status
    logger.info('Checking Gate.io status...');
    const gateStatus = await gateTracker.checkStatus();
    logger.info(`Gate.io status: ${gateStatus ? 'Operational' : 'Down'}`);

    if (!gateStatus) {
      logger.error('Gate.io is not operational. Exiting...');
      process.exit(1);
    }

    // Load tokens based on configuration
    let tokensToTrack = [];

    if (config.trackAllTokens) {
      logger.info('Loading all tokens from Gate.io...');
      logger.info(`Filters: Quote=${config.tokenFilters.quoteAsset}, MinVolume=${config.tokenFilters.minVolume24h} USDT, Max=${config.tokenFilters.maxTokens}`);

      const tokenList = await gateTracker.getTokensWithVolume({
        ...config.tokenFilters,
        favoriteTokens: config.favoriteTokens
      });

      // Limit to top N tokens by volume
      const limitedList = tokenList.slice(0, config.tokenFilters.maxTokens);
      tokensToTrack = limitedList.map(t => t.symbol);

      logger.info(`Found ${tokenList.length} tokens matching filters, tracking top ${tokensToTrack.length} by volume`);
      logger.info(`Tracking: ${limitedList.slice(0, 10).map(t => `${t.symbol} ($${(t.volume24h / 1000000).toFixed(1)}M)`).join(', ')}...`);

      // Log favorite tokens that are in the tracking list
      const favoriteTokensData = limitedList.filter(t =>
        config.favoriteTokens.some(fav => t.symbol.startsWith(fav + '/'))
      );

      if (favoriteTokensData.length > 0) {
        logger.info(`Found ${favoriteTokensData.length} favorite token(s) in tracking list:`);
        favoriteTokensData.forEach(t => {
          logger.info(`  - ${t.symbol}: $${(t.volume24h / 1000000).toFixed(2)}M volume`);
        });
      } else {
        logger.warn(`No favorite tokens found in tracking list (looking for: ${config.favoriteTokens.join(', ')})`);
      }
    } else {
      tokensToTrack = config.tokens;
      logger.info(`Tracking specific tokens: ${tokensToTrack.join(', ')}`);
    }

    // Update config with loaded tokens
    config.tokens = tokensToTrack;

    // Display configuration
    logger.info('Configuration:');
    logger.info(`- Total tokens: ${tokensToTrack.length}`);
    logger.info(`- Update interval: ${config.updateInterval}ms`);
    logger.info(`- Timeframe: ${config.timeframe}`);
    logger.info(`- Volume spike threshold: ${config.volumeSpike.thresholdPercent}%`);
    logger.info(`- Telegram enabled: ${config.telegram.enabled}`);

    // Test telegram connection
    if (config.telegram.enabled) {
      logger.info('Testing Telegram connection...');
      const telegramConnected = await telegram.testConnection();
      if (telegramConnected) {
        logger.info('Telegram connected successfully!');
        await telegram.sendStatus(`Bot started!\n\nTracking ${tokensToTrack.length} tokens\nVolume spike threshold: ${config.volumeSpike.thresholdPercent}%`);
      } else {
        logger.warn('Telegram connection failed. Bot will continue without notifications.');
      }
    }

    // Start monitoring
    logger.info('Starting volume monitor...');
    monitor.start();

    // Start funding rate monitoring
    logger.info('Starting funding rate monitor (checks every 1 minute)...');
    fundingRateMonitor.startMonitoring(telegram);

    logger.info('Bot is running. Press Ctrl+C to stop.');
    logger.info('='.repeat(60));

  } catch (error) {
    logger.error('Fatal error during startup', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

// Start the bot
main();
