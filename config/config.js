require('dotenv').config();

module.exports = {
  exchanges: {
    binance: {
      apiKey: process.env.BINANCE_API_KEY || '',
      secret: process.env.BINANCE_API_SECRET || '',
      enabled: process.env.BINANCE_ENABLED === 'true' || false
    },
    bybit: {
      apiKey: process.env.BYBIT_API_KEY || '',
      secret: process.env.BYBIT_API_SECRET || '',
      enabled: process.env.BYBIT_ENABLED === 'true' || false
    },
    gate: {
      apiKey: process.env.GATE_API_KEY || '',
      secret: process.env.GATE_API_SECRET || '',
      enabled: process.env.GATE_ENABLED === 'true' || true
    }
  },

  // Token tracking mode
  trackAllTokens: process.env.TRACK_ALL_TOKENS === 'true' || true, // Track all tokens on Gate.io

  // Specific tokens to track (only used if trackAllTokens is false)
  tokens: [
    'BTC/USDT',
    'ETH/USDT',
  ],

  // Token filters (when tracking all tokens)
  tokenFilters: {
    quoteAsset: 'USDT', // Only track pairs with this quote asset
    minVolume24h: parseFloat(process.env.MIN_VOLUME_24H) || 1000000, // Minimum 24h volume in USDT (default $1M)
    maxTokens: parseInt(process.env.MAX_TOKENS) || 50, // Maximum number of tokens to track
    excludeTokens: ['BEAR', 'BULL', '3L', '3S', '5L', '5S'], // Exclude leveraged tokens (patterns in symbol)
  },

  // Blacklist / Ignore list - tokens to completely ignore (never track or alert)
  blacklist: [
    // Add specific tokens to ignore (exact symbol match)
    // 'SCAM/USDT',
    // 'TEST/USDT',
    'XAUT/USDT'
  ],

  // Ignore patterns - tokens matching these patterns will be ignored
  ignorePatterns: [
    // 'DOWN',    // Ignore tokens with "DOWN" in name
    // 'UP',      // Ignore tokens with "UP" in name
    // 'HEDGE',   // Ignore hedge tokens
    // Add more patterns as needed
  ],

  // Bot settings
  updateInterval: parseInt(process.env.UPDATE_INTERVAL) || 60000, // 1 minute (60 seconds)
  timeframe: '15m', // M15 timeframe
  logLevel: process.env.LOG_LEVEL || 'info',

  // Telegram settings
  telegram: {
    enabled: process.env.TELEGRAM_ENABLED === 'true' || false,
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    chatId: process.env.TELEGRAM_CHAT_ID || ''
  },

  // Volume spike alert settings
  volumeSpike: {
    enabled: true,
    thresholdPercent: parseFloat(process.env.VOLUME_SPIKE_THRESHOLD) || 50, // Alert if volume increases by 50% or more
    minVolumeUSDT: parseFloat(process.env.MIN_VOLUME_USDT_ALERT) || 100000, // Minimum volume in USDT to trigger alert (default: 100k)
    minPriceChangePercent: parseFloat(process.env.MIN_PRICE_CHANGE_PERCENT) || 1, // Minimum price change % to trigger alert (default: 1%)
  },

  // Volume alert thresholds (optional - for absolute volume thresholds)
  volumeThresholds: {
    // Set minimum volume thresholds for alerts
    // 'BTC/USDT': 1000,
  }
};
