require('dotenv').config();

module.exports = {
  exchanges: {
    gate: {
      apiKey: process.env.GATE_API_KEY || '',
      secret: process.env.GATE_API_SECRET || '',
      enabled: process.env.GATE_ENABLED === 'true' || true
    }
  },

  // CoinMarketCap API Configuration
  coinMarketCap: {
    apiKey: process.env.COINMARKETCAP_API_KEY || '',
    enabled: process.env.COINMARKETCAP_ENABLED === 'true' || true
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

  // Favorite tokens list - tokens in this list will have special marking in Telegram alerts
  // These are Binance Alpha exclusive tokens (not on Upbit or Bithumb)
  favoriteTokens: [
    '$PAAL', '$RIF', '$URO', '4', 'AA', 'AB', 'AFT', 'AGON',
    'AGT', 'AIA', 'AIBOT', 'AICELL', 'AIMONICA', 'AIN', 'AIO', 'AIOT',
    'AITECH', 'AIXBT', 'AIXCB', 'AKE', 'ALCH', 'ALEO', 'ALON', 'ANON',
    'AOP', 'APU', 'APX', 'ARC', 'ARIA', 'ASP', 'ASRR', 'AVAAI',
    'B', 'B2', 'BANANAS31', 'BANK', 'BAS', 'BDXN', 'BEE', 'BEETS',
    'BGSC', 'BID', 'BITCOIN', 'BLESS', 'BLUM', 'BNB CARD', 'BNBXBT', 'BOB',
    'BOMB', 'BOOM', 'BOOP', 'BOOST', 'BOT', 'BR', 'BRIC', 'BROCCOLI',
    'BSU', 'BTG', 'BUBB', 'BULLA', 'BUZZ', 'CA', 'CDL', 'CELB',
    'CESS', 'CGPT', 'CHEEMS', 'CKP', 'CLANKER', 'COA', 'COAI', 'COCO',
    'CORL', 'CPOOL', 'CROSS', 'CULT', 'CYC', 'CYPR', 'DAM', 'DARK',
    'DARKSTAR', 'DEGEN', 'DEGENAI', 'DELABS', 'DGC', 'DL', 'DMC', 'DOLO',
    'DONKEY', 'DORA', 'ECHO', 'EDEN', 'EDGEN', 'EGL1', 'ELDE', 'ELIZA',
    'ENSO', 'ESPORTS', 'EVAA', 'EVAN', 'FAI', 'FAIR3', 'FARTCOIN', 'FHE',
    'FIR', 'FLY', 'FOREST', 'FREYA', 'FROG', 'FROGGIE', 'FST', 'FUEL',
    'FWOG', 'GAIA', 'GAIN', 'GAME', 'GATA', 'GEAR', 'GEL', 'GHIBLI',
    'GIGGLE', 'GM', 'GNON', 'GOATED', 'GORILLA', 'GORK', 'GOUT', 'GPS',
    'GRIFFAIN', 'GRIFT', 'HANA', 'HAPPY', 'HAT', 'HIPPO', 'HOUSE', 'ICNT',
    'IDOL', 'JAGER', 'JANITOR', 'JELLYJELLY', 'JOJO', 'K', 'KGEN', 'KILO',
    'KLINK', 'KOGE', 'KOMA', 'LIGHT', 'LLM', 'LMT', 'LN', 'LOT',
    'LUCE', 'LUNAI', 'LYN', 'M', 'MAIGA', 'MAT', 'MAXONSOL', 'MCH',
    'METAV', 'MGO', 'MGP', 'MIA', 'MILK', 'MIRAI', 'MIRROR', 'MITO',
    'MLG', 'MM', 'MOG', 'MONKY', 'MORE', 'MPLX', 'MTP', 'MUBARAK',
    'MUBARAKAH', 'MYX', 'NAORIS', 'NAVX', 'NEUR', 'NODE', 'NS', 'NUMI',
    'OBOL', 'ODOS', 'OIK', 'OL', 'OLAS', 'OPUS', 'OVL', 'P',
    'PAIN', 'PAL', 'PALU', 'PERRY', 'PFVS', 'PHY', 'PINGPONG', 'PIPE',
    'PIPPIN', 'PLAY', 'POP', 'PORT3', 'PRAI', 'PSTAKE', 'PTB', 'PUBLIC',
    'PUNDIAI', 'PUP', 'PYTHIA', 'Q', 'QUQ', 'RCADE', 'RDAC', 'RDO',
    'REKT', 'REX', 'RFC', 'RHEA', 'RICE', 'RION', 'RIVER', 'ROAM',
    'RWA', 'SAPIEN', 'SAROS', 'SCA', 'SEKOIA', 'SERAPH', 'SGC', 'SHADOW',
    'SHARDS', 'SHOGGOTH', 'SIREN', 'SKATE', 'SKI', 'SKYAI', 'SLAY', 'SLX',
    'SNAI', 'SPA', 'SPX', 'SQD', 'STAR', 'STBL', 'STO', 'STRDY',
    'STRIKE', 'SUP', 'SWARMS', 'SWTCH', 'TA', 'TAC', 'TAG', 'TAKE',
    'TAKER', 'TALE', 'TANSSI', 'TAOCAT', 'TAT', 'TCOM', 'TERMINUS', 'TGT',
    'TOKEN', 'TOWN', 'TRADOOR', 'TRISIG', 'TROLL', 'TRUTH', 'TST', 'TUT',
    'U', 'UB', 'UFD', 'ULTI', 'UPTOP', 'USELESS', 'VADER', 'VELO',
    'VELVET', 'VERTAI', 'VFY', 'VINE', 'VINU', 'VISTA', 'VITA', 'VLR',
    'VRA', 'VVAIFU', 'VVV', 'WAI', 'WHALES', 'WHY', 'WILD', 'WIZARD',
    'WOD', 'X', 'XCX', 'XLAB', 'XNY', 'XO', 'XPIN', 'YALA',
    'YNE', 'YZY', 'ZENT', 'ZEREBRO', 'ZEUS', 'ZKJ', 'ZKWASM', 'ZORA',
    '修仙', '哈基米', '客服小何', '币安人生'
  ],

  // Bot settings
  updateInterval: parseInt(process.env.UPDATE_INTERVAL) || 60000, // 1 minute (60 seconds)
  timeframe: process.env.TIMEFRAME || '5m', // Candle timeframe (5m, 15m, 1h, etc.)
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
    requireFuturesPair: process.env.REQUIRE_FUTURES_PAIR === 'true' || true, // Only alert for tokens that have futures pairs (default: true)
  },

  // Volume alert thresholds (optional - for absolute volume thresholds)
  volumeThresholds: {
    // Set minimum volume thresholds for alerts
    // 'BTC/USDT': 1000,
  }
};
