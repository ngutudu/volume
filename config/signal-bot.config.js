/**
 * SIGNAL-BOT Configuration
 *
 * This bot monitors technical indicators and sends alerts when
 * STRONG uptrend signals are detected (≥70% confidence)
 *
 * Separate from the main volume spike bot
 */

require('dotenv').config({ path: '.env.signal-bot' });

module.exports = {
  // Bot identification
  botName: 'SIGNAL-BOT',
  botType: 'uptrend-detection',

  // Telegram configuration
  telegram: {
    enabled: process.env.SIGNAL_TELEGRAM_ENABLED === 'true',
    botToken: process.env.SIGNAL_TELEGRAM_BOT_TOKEN,
    chatId: process.env.SIGNAL_TELEGRAM_CHAT_ID
  },

  // Exchange API configurations
  exchanges: {
    gate: {
      apiKey: process.env.GATE_API_KEY || '',
      secret: process.env.GATE_SECRET || '',
      enableRateLimit: true
    },
    bybit: {
      apiKey: process.env.BYBIT_API_KEY || '',
      secret: process.env.BYBIT_SECRET || '',
      enableRateLimit: true
    }
  },

  // CoinMarketCap API for market cap data
  coinMarketCap: {
    apiKey: process.env.CMC_API_KEY || ''
  },

  // Monitoring settings
  updateInterval: parseInt(process.env.SIGNAL_UPDATE_INTERVAL) || 120000, // 2 minutes (slower than volume bot)
  timeframe: process.env.SIGNAL_TIMEFRAME || '15m', // Recommended: 15m for uptrend detection

  // Uptrend detection settings
  uptrendDetection: {
    enabled: true,
    minConfidence: parseInt(process.env.SIGNAL_MIN_CONFIDENCE) || 70, // 70% = STRONG uptrend
    requireStrongTrend: process.env.SIGNAL_REQUIRE_STRONG === 'true' || true, // Only STRONG uptrends

    // Technical indicator thresholds
    indicators: {
      rsiMin: 50,           // RSI must be >= 50 (bullish)
      rsiMax: 70,           // RSI must be < 70 (not overbought)
      requireMacdBullish: true,  // MACD must be bullish
      requireEmaAlignment: false, // Don't strictly require full EMA alignment
      requirePriceAboveEMA9: true // Price must be above EMA9
    }
  },

  // Token filtering
  tokens: process.env.SIGNAL_TOKENS
    ? process.env.SIGNAL_TOKENS.split(',').map(t => t.trim())
    : [
        // Default: Popular altcoins for uptrend signals
        'BTC/USDT',
        'ETH/USDT',
        'SOL/USDT',
        'BNB/USDT',
        'XRP/USDT',
        'ADA/USDT',
        'DOGE/USDT',
        'AVAX/USDT',
        'LINK/USDT',
        'MATIC/USDT',
        'DOT/USDT',
        'UNI/USDT',
        'ATOM/USDT',
        'NEAR/USDT',
        'APT/USDT',
        'ARB/USDT',
        'OP/USDT',
        'SUI/USDT',
        'TIA/USDT',
        'SEI/USDT'
      ],

  // CEX filter settings (check if token is Binance Alpha exclusive)
  cexFilter: {
    enabled: process.env.SIGNAL_CEX_FILTER_ENABLED === 'true' || false,
    binanceAlphaOnly: false, // SIGNAL-BOT monitors all tokens, not just Binance Alpha
    requireFuturesPair: false
  },

  // Alert cooldown - prevent duplicate alerts
  alertCooldown: parseInt(process.env.SIGNAL_ALERT_COOLDOWN) || 3600000, // 1 hour per token

  // Additional filters
  filters: {
    minPrice: parseFloat(process.env.SIGNAL_MIN_PRICE) || 0.000001, // Minimum price to consider
    minVolume24h: parseFloat(process.env.SIGNAL_MIN_VOLUME_24H) || 0, // No strict volume requirement
    minMarketCap: parseFloat(process.env.SIGNAL_MIN_MARKET_CAP) || 0, // Optional: filter by market cap
    maxMarketCap: parseFloat(process.env.SIGNAL_MAX_MARKET_CAP) || Infinity
  },

  // Blacklist (tokens to ignore)
  blacklist: process.env.SIGNAL_BLACKLIST
    ? process.env.SIGNAL_BLACKLIST.split(',').map(t => t.trim())
    : [],

  // Favorite tokens (get special emoji in alerts)
  favoriteTokens: process.env.SIGNAL_FAVORITES
    ? process.env.SIGNAL_FAVORITES.split(',').map(t => t.trim())
    : []
};
