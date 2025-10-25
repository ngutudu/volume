#!/usr/bin/env node

/**
 * SIGNAL-BOT - Technical Analysis Signal Bot
 *
 * Monitors technical indicators (EMA, RSI, MACD) and sends Telegram alerts
 * when STRONG uptrend signals are detected (≥70% confidence)
 *
 * Separate from the main volume spike bot
 *
 * Usage:
 *   node signal-bot.js
 *   npm run signal-bot
 */

const config = require('./config/signal-bot.config');
const VolumeAggregator = require('./src/utils/volumeAggregator');
const SignalMonitor = require('./src/utils/signalMonitor');
const SignalTelegram = require('./src/utils/signalTelegram');
const GateTracker = require('./src/exchanges/gate');
const BybitTracker = require('./src/exchanges/bybit');
const CEXFilter = require('./src/utils/cexTokenFilter');

// Initialize exchange trackers
const gateTracker = new GateTracker(
  config.exchanges.gate,
  config.coinMarketCap.apiKey,
  config.timeframe
);

const bybitTracker = new BybitTracker(
  config.exchanges.bybit,
  config.coinMarketCap.apiKey,
  config.timeframe
);

// Initialize CEX filter (optional)
let cexFilter = null;
if (config.cexFilter.enabled) {
  cexFilter = new CEXFilter();
}

// Initialize volume aggregator
const aggregator = new VolumeAggregator([gateTracker, bybitTracker]);

// Initialize Telegram
const telegram = new SignalTelegram(config, cexFilter);

// Initialize signal monitor
const monitor = new SignalMonitor(aggregator, config, cexFilter);

// Handle uptrend signals
monitor.on('uptrendSignal', async (signalData) => {
  console.log(`📨 Sending uptrend signal for ${signalData.symbol}...`);

  if (telegram.enabled) {
    const sent = await telegram.sendUptrendSignal(signalData);
    if (sent) {
      console.log(`✅ Telegram alert sent for ${signalData.symbol}\n`);
    } else {
      console.error(`❌ Failed to send Telegram alert for ${signalData.symbol}\n`);
    }
  }
});

// Handle errors
monitor.on('error', async (errorData) => {
  console.error(`❌ Error: ${errorData.error}`);
  if (telegram.enabled) {
    await telegram.sendError(errorData.error);
  }
});

// Handle signal updates (for logging/debugging)
monitor.on('signalUpdate', (updateData) => {
  // Optional: log updates for debugging
  // console.log(`Update: ${updateData.symbol}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n\n🛑 Shutting down SIGNAL-BOT gracefully...');

  monitor.stop();

  if (telegram.enabled) {
    await telegram.sendStatus('🛑 SIGNAL-BOT stopped');
  }

  console.log('✅ SIGNAL-BOT stopped successfully');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n\n🛑 Received SIGTERM, shutting down...');
  monitor.stop();
  process.exit(0);
});

// Handle uncaught errors
process.on('uncaughtException', async (error) => {
  console.error('💥 Uncaught Exception:', error);
  if (telegram.enabled) {
    await telegram.sendError(`Uncaught Exception: ${error.message}`);
  }
  process.exit(1);
});

process.on('unhandledRejection', async (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  if (telegram.enabled) {
    await telegram.sendError(`Unhandled Rejection: ${reason}`);
  }
});

// Main function
async function main() {
  console.clear();
  console.log('═══════════════════════════════════════════════════════════');
  console.log('🎯 SIGNAL-BOT - Technical Analysis Signal Bot');
  console.log('═══════════════════════════════════════════════════════════\n');

  console.log('📋 Configuration:');
  console.log(`   • Bot Name: ${config.botName}`);
  console.log(`   • Timeframe: ${config.timeframe}`);
  console.log(`   • Min Confidence: ${config.uptrendDetection.minConfidence}%`);
  console.log(`   • Update Interval: ${config.updateInterval / 1000}s`);
  console.log(`   • Alert Cooldown: ${config.alertCooldown / 1000 / 60} minutes`);
  console.log(`   • Monitored Tokens: ${config.tokens.length}`);
  console.log(`   • Telegram Enabled: ${config.telegram.enabled ? '✅' : '❌'}\n`);

  console.log('📊 Uptrend Detection Settings:');
  console.log(`   • Require STRONG trend: ${config.uptrendDetection.requireStrongTrend ? '✅' : '❌'}`);
  console.log(`   • RSI Range: ${config.uptrendDetection.indicators.rsiMin}-${config.uptrendDetection.indicators.rsiMax}`);
  console.log(`   • Require MACD Bullish: ${config.uptrendDetection.indicators.requireMacdBullish ? '✅' : '❌'}`);
  console.log(`   • Require Price > EMA9: ${config.uptrendDetection.indicators.requirePriceAboveEMA9 ? '✅' : '❌'}\n`);

  console.log('🔍 Token List:');
  config.tokens.slice(0, 10).forEach(token => {
    console.log(`   • ${token}`);
  });
  if (config.tokens.length > 10) {
    console.log(`   ... and ${config.tokens.length - 10} more\n`);
  } else {
    console.log();
  }

  // Send startup notification
  if (telegram.enabled) {
    console.log('📱 Sending startup notification to Telegram...');
    await telegram.sendStartup(config);
    console.log('✅ Startup notification sent\n');
  }

  console.log('═══════════════════════════════════════════════════════════');
  console.log('🚀 Starting SIGNAL-BOT...');
  console.log('═══════════════════════════════════════════════════════════\n');

  // Start monitoring
  monitor.start();

  console.log('✅ SIGNAL-BOT is now running');
  console.log('📊 Monitoring for STRONG uptrend signals...');
  console.log('\nPress Ctrl+C to stop\n');
}

// Start the bot
main().catch(async (error) => {
  console.error('💥 Fatal error starting SIGNAL-BOT:', error);
  if (telegram.enabled) {
    await telegram.sendError(`Fatal startup error: ${error.message}`);
  }
  process.exit(1);
});
