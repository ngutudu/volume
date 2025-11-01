const TelegramBot = require('node-telegram-bot-api');

class TelegramNotifier {
  constructor(config) {
    this.enabled = config.enabled && config.botToken && config.chatId;
    this.config = config; // Store full config for access to volumeSpike settings
    this.cexFilter = config.cexFilter; // Store CEX filter instance
    this.timeframe = config.timeframe; // Store timeframe for dynamic labels
    this.dailyTokenCount = new Map(); // Track token appearances per day (UTC+7)

    if (this.enabled) {
      this.bot = new TelegramBot(config.botToken, { polling: true });
      this.chatId = config.chatId;

      // Setup command handlers
      this.setupCommandHandlers();
    } else {
      console.log('Telegram notifications disabled - missing botToken or chatId');
    }
  }

  /**
   * Get current day key in UTC+7 timezone (format: YYYY-MM-DD)
   * @returns {string} Day key
   */
  getCurrentDayKey() {
    const now = new Date();
    // Convert to UTC+7 (Asia/Bangkok timezone)
    const utc7Date = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
    const year = utc7Date.getFullYear();
    const month = String(utc7Date.getMonth() + 1).padStart(2, '0');
    const day = String(utc7Date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Calculate days since Binance Alpha listing
   * @param {number} listingTime - Listing timestamp in milliseconds
   * @returns {number} Days since listing
   */
  getDaysSinceListing(listingTime) {
    if (!listingTime) return null;

    const now = Date.now();
    const diff = now - listingTime;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    return days;
  }

  /**
   * Increment and get token appearance count for today
   * @param {string} symbol - Token symbol
   * @returns {number} Count of appearances today
   */
  incrementTokenCount(symbol) {
    const dayKey = this.getCurrentDayKey();
    const key = `${dayKey}:${symbol}`;

    // Clean up old entries (keep only today's data)
    for (const [mapKey, _] of this.dailyTokenCount.entries()) {
      if (!mapKey.startsWith(dayKey)) {
        this.dailyTokenCount.delete(mapKey);
      }
    }

    // Increment counter
    const currentCount = this.dailyTokenCount.get(key) || 0;
    const newCount = currentCount + 1;
    this.dailyTokenCount.set(key, newCount);

    return newCount;
  }

  /**
   * Setup Telegram bot command handlers
   */
  setupCommandHandlers() {
    // Listen for /list_alpha command - show all Binance Alpha tokens
    this.bot.onText(/\/list_alpha(?:\s+(\d+))?/, async (msg, match) => {
      const chatId = msg.chat.id;
      const limit = match[1] ? parseInt(match[1]) : 20;

      try {
        await this.handleListAllAlphaTokens(chatId, limit);
      } catch (error) {
        console.error('Error handling list_alpha command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /list_XX commands (e.g., /list_10 for October)
    this.bot.onText(/\/list_(\d{1,2})/, async (msg, match) => {
      const chatId = msg.chat.id;
      const month = parseInt(match[1]);

      if (month < 1 || month > 12) {
        await this.bot.sendMessage(chatId, '❌ Invalid month! Please use a number between 1 and 12 (e.g., /list_10 for October)');
        return;
      }

      try {
        await this.handleListTokensByMonth(chatId, month);
      } catch (error) {
        console.error('Error handling list command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /list_fav command - show favorite tokens
    this.bot.onText(/\/list_fav/, async (msg) => {
      const chatId = msg.chat.id;
      try {
        await this.handleListFavorites(chatId);
      } catch (error) {
        console.error('Error handling list_fav command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /add command - add token to favorites
    this.bot.onText(/\/add (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const token = match[1].trim().toUpperCase();
      try {
        await this.handleAddFavorite(chatId, token);
      } catch (error) {
        console.error('Error handling add command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /remove command - remove token from favorites
    this.bot.onText(/\/remove (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const token = match[1].trim().toUpperCase();
      try {
        await this.handleRemoveFavorite(chatId, token);
      } catch (error) {
        console.error('Error handling remove command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /info command - show token info with price, RSI, EMA9, MACD
    this.bot.onText(/\/info (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const token = match[1].trim().toUpperCase();
      try {
        await this.handleTokenInfo(chatId, token);
      } catch (error) {
        console.error('Error handling info command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Listen for /list_network command - show all networks
    this.bot.onText(/\/list_network/, async (msg) => {
      const chatId = msg.chat.id;
      try {
        await this.handleListNetworks(chatId);
      } catch (error) {
        console.error('Error handling list_network command:', error);
        await this.bot.sendMessage(chatId, `❌ Error: ${error.message}`);
      }
    });

    // Handle callback queries from inline buttons
    this.bot.on('callback_query', async (query) => {
      try {
        await this.handleCallbackQuery(query);
      } catch (error) {
        console.error('Error handling callback query:', error);
        await this.bot.answerCallbackQuery(query.id, {
          text: `❌ Error: ${error.message}`,
          show_alert: true
        });
      }
    });
  }

  /**
   * Convert timeframe to readable format (e.g., '5m' -> 'M5', '1h' -> 'H1')
   * @param {string} timeframe - Timeframe string
   * @returns {string}
   */
  getTimeframeLabel(timeframe) {
    const match = timeframe.match(/^(\d+)([mhd])$/i);
    if (!match) return timeframe.toUpperCase();

    const value = match[1];
    const unit = match[2].toLowerCase();

    const unitMap = {
      'm': 'M',
      'h': 'H',
      'd': 'D'
    };

    return `${unitMap[unit] || unit.toUpperCase()}${value}`;
  }

  /**
   * Get DEX screener link based on chain and contract address
   * @param {string} chainName - Chain name from Binance Alpha
   * @param {string} contractAddress - Token contract address
   * @returns {string|null} DEX screener URL
   */
  getDexScreenerLink(chainName, contractAddress) {
    if (!chainName || !contractAddress) return null;

    // Map Binance Alpha chain names to DEXScreener chain identifiers
    const chainMap = {
      'BSC': 'bsc',
      'Ethereum': 'ethereum',
      'Base': 'base',
      'Solana': 'solana',
      'Arbitrum': 'arbitrum',
      'Polygon': 'polygon',
      'Avalanche': 'avalanche',
      'Optimism': 'optimism',
      'Sui': 'sui'
    };

    const dexChain = chainMap[chainName];
    if (!dexChain) return null;

    return `https://dexscreener.com/${dexChain}/${contractAddress}`;
  }

  /**
   * Get blockchain explorer link based on chain and contract address
   * @param {string} chainName - Chain name from Binance Alpha
   * @param {string} contractAddress - Token contract address
   * @returns {string|null} Blockchain explorer URL
   */
  getBlockchainExplorerLink(chainName, contractAddress) {
    if (!chainName || !contractAddress) return null;

    // Map chain names to their blockchain explorers
    const explorerMap = {
      'BSC': `https://bscscan.com/token/${contractAddress}`,
      'Ethereum': `https://etherscan.io/token/${contractAddress}`,
      'Base': `https://basescan.org/token/${contractAddress}`,
      'Solana': `https://solscan.io/token/${contractAddress}`,
      'Arbitrum': `https://arbiscan.io/token/${contractAddress}`,
      'Polygon': `https://polygonscan.com/token/${contractAddress}`,
      'Avalanche': `https://snowtrace.io/token/${contractAddress}`,
      'Optimism': `https://optimistic.etherscan.io/token/${contractAddress}`,
      'Sui': `https://suiscan.xyz/mainnet/object/${contractAddress}`
    };

    return explorerMap[chainName] || null;
  }

  /**
   * Send a message to Telegram
   * @param {string} message - Message to send
   * @param {Object} options - Additional options
   * @returns {Promise<boolean>}
   */
  async sendMessage(message, options = {}) {
    if (!this.enabled) {
      return false;
    }

    try {
      await this.bot.sendMessage(this.chatId, message, {
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        ...options
      });
      return true;
    } catch (error) {
      console.error('Telegram send error:', error.message);
      return false;
    }
  }

  /**
   * Send volume spike alert to Telegram
   * @param {Object} alertData - Alert data
   */
  async sendVolumeAlert(alertData) {
    const {
      symbol,
      exchange,
      current,
      previous,
      comparison,
      threshold,
      marketCap,
      isFavorite,
      indicators,
      uptrend
    } = alertData;

    // Check if token is listed on exchanges (Binance Alpha, Upbit, Bithumb)
    let exchangeListings = [];
    let binanceAlphaInfo = null;
    if (this.cexFilter) {
      try {
        const result = await this.cexFilter.getTokenExchanges(symbol);
        exchangeListings = result.exchanges;

        // Get detailed Binance Alpha info
        binanceAlphaInfo = await this.cexFilter.getBinanceAlphaInfo(symbol);
      } catch (error) {
        console.error(`[Telegram] Failed to check CEX listings for ${symbol}:`, error.message);
      }
    }

    // Build rocket emoji based on technical indicators
    // Start with no rockets, each condition adds one 🚀
    let rocketCount = 0;

    // Condition 1: Volume > 100K
    if (current?.volumeUSDT > 100000) {
      rocketCount++;
    }

    // Condition 2: RSI > 78
    if (indicators?.rsi > 78) {
      rocketCount++;
    }

    // Condition 3: Price vs EMA9 > 0 AND MACD Bullish
    const priceAboveEma9 = indicators?.ema9 && current?.close && (current.close > indicators.ema9);
    const macdBullish = indicators?.macd && indicators.macd.histogram > 0;
    if (priceAboveEma9 && macdBullish) {
      rocketCount++;
    }

    // Generate rocket emoji string based on count (0 to 3 rockets)
    const baseEmoji = '🚀'.repeat(rocketCount);
    const emoji = isFavorite ? `⭐ ${baseEmoji}` : baseEmoji;
    const favoriteTag = isFavorite ? ' *[⭐ FAVORITE]*' : '';
    const exchangeTag = exchangeListings.length > 0 ? ` *[🟡 ${exchangeListings.join(', ')}]*` : '';

    // Track token appearance count for today (UTC+7 timezone)
    const timeCount = this.incrementTokenCount(symbol);

    // Calculate days since Binance Alpha listing
    let daysSinceListing = null;
    let listingDaysText = '';
    if (binanceAlphaInfo && binanceAlphaInfo.listingTime) {
      daysSinceListing = this.getDaysSinceListing(binanceAlphaInfo.listingTime);

      // Format listing date as MM/DD/YYYY
      const listingDate = new Date(binanceAlphaInfo.listingTime);
      const formattedListingDate = listingDate.toLocaleString('en-US', {
        timeZone: 'Asia/Bangkok',
        month: '2-digit',
        day: '2-digit',
        year: 'numeric'
      }).split(',')[0]; // Get only date part (MM/DD/YYYY)

      if (daysSinceListing === 0) {
        listingDaysText = `(day of listing Binance Alpha ${formattedListingDate})`;
      } else if (daysSinceListing === 1) {
        listingDaysText = `(1 day since Binance Alpha ${formattedListingDate})`;
      } else if (daysSinceListing > 1) {
        listingDaysText = `(${daysSinceListing} days since Binance Alpha ${formattedListingDate})`;
      }
    }

    // Format Binance Alpha listing date
    let binanceListingSection = '';
    let dexScreenerLink = null;
    if (binanceAlphaInfo) {
      // Get DEX screener link
      dexScreenerLink = this.getDexScreenerLink(binanceAlphaInfo.chainName, binanceAlphaInfo.contractAddress);

      // Only show listing date
      if (binanceAlphaInfo.listingDate) {
        binanceListingSection = `\n🟡 *Binance Alpha Listing:* ${binanceAlphaInfo.listingDate} (UTC+7)`;
      }
    }

    // Generate Gate.io trading links
    // Convert symbol format: BTC/USDT -> BTC_USDT
    const gateSymbol = symbol.replace('/', '_');
    const gateSpotLink = `https://www.gate.io/trade/${gateSymbol}`;
    const gatePerpsLink = `https://www.gate.io/futures/USDT/${gateSymbol}`;

    // Generate Kucoin spot link
    // Convert symbol format: BTC/USDT -> BTC-USDT
    const kucoinSymbol = symbol.replace('/', '-');
    const kucoinSpotLink = `https://www.kucoin.com/trade/${kucoinSymbol}`;

    // Format volume with K suffix for thousands
    const formatVolume = (vol) => {
      if (vol >= 1000) {
        return `${(vol / 1000).toFixed(0)}K`;
      }
      return vol.toFixed(0);
    };

    // Technical Analysis - compact format
    let technicalAnalysis = '';
    if (indicators || uptrend) {
      const parts = [];

      // Uptrend status
      if (uptrend && uptrend.isUptrend) {
        parts.push(`${uptrend.strength} UPTREND (${uptrend.confidence}%)`);
      }

      // RSI
      if (indicators?.rsi !== null && indicators?.rsi !== undefined) {
        const rsiEmoji = indicators.rsi > 70 ? '🔥' : indicators.rsi > 50 ? '💪' : '🔻';
        parts.push(`RSI(14): ${rsiEmoji} ${indicators.rsi.toFixed(2)}`);
      }

      // Price vs EMA9
      if (indicators?.ema9 !== null && current?.close) {
        const priceVsEma9 = ((current.close - indicators.ema9) / indicators.ema9 * 100);
        const emaEmoji = priceVsEma9 > 0 ? '✅' : '❌';
        parts.push(`Price vs EMA9: ${emaEmoji} ${priceVsEma9 > 0 ? '+' : ''}${priceVsEma9.toFixed(2)}%`);
      }

      // MACD
      if (indicators?.macd) {
        const macdEmoji = indicators.macd.histogram > 0 ? '🟢' : '🔴';
        const macdTrend = indicators.macd.histogram > 0 ? 'Bullish' : 'Bearish';
        parts.push(`MACD: ${macdEmoji} ${macdTrend}`);
      }

      if (parts.length > 0) {
        technicalAnalysis = parts.join(' | ');
      }
    }

    const message = `
${baseEmoji}${timeCount}x ${symbol.replace('/USDT', '')}${listingDaysText ? ' ' + listingDaysText : ''} - $${current.close?.toFixed(6)} - ⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} (UTC+7)
📊 Volume (${this.getTimeframeLabel(this.timeframe)} Candles): ${formatVolume(previous.volumeUSDT)} - ${formatVolume(current.volumeUSDT)} (+${comparison.volumeChangePercentUSDT?.toFixed(2)}%)
📈 Price Change:  $${previous.close?.toFixed(6)} - $${current.close?.toFixed(6)} (${comparison.priceChangePercent >= 0 ? '+' : ''}${comparison.priceChangePercent?.toFixed(2)}%)
📊 ${technicalAnalysis}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `.trim();

    return await this.sendMessage(message);
  }

  /**
   * Send error notification
   * @param {string} errorMessage - Error message
   */
  async sendError(errorMessage) {
    const message = `
⚠️ *BOT ERROR*

\`\`\`
${errorMessage}
\`\`\`

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
    `.trim();

    return await this.sendMessage(message);
  }

  /**
   * Send bot status update
   * @param {string} status - Status message
   */
  async sendStatus(status) {
    const message = `
ℹ️ *BOT STATUS*

${status}

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
    `.trim();

    return await this.sendMessage(message);
  }


  /**
   * Handle /list_alpha command to show all Binance Alpha tokens
   * @param {number} chatId - Telegram chat ID
   * @param {number} limit - Number of tokens to show (default 20)
   */
  async handleListAllAlphaTokens(chatId, limit = 20) {
    if (!this.cexFilter) {
      await this.bot.sendMessage(chatId, '❌ CEX filter not available');
      return;
    }

    // Send "processing" message
    const processingMsg = await this.bot.sendMessage(chatId, `🔍 Fetching all Binance Alpha tokens...`);

    // Ensure cache is fresh
    await this.cexFilter.ensureFreshCache('binance');

    // Get all Binance Alpha tokens
    const allTokens = Array.from(this.cexFilter.caches.binance);

    // Get token details with metadata
    const tokenList = [];
    for (const symbol of allTokens) {
      const metadata = this.cexFilter.metadata.binance.get(symbol);
      if (metadata) {
        tokenList.push({
          symbol: symbol,
          name: metadata.fullName || symbol,
          listingDate: metadata.listingDate || null,
          chainName: metadata.chainName || null,
          contractAddress: metadata.contractAddress || null,
          price: null,
          percentChange24h: null,
          marketCap: null,
          volume24h: null
        });
      } else {
        tokenList.push({
          symbol: symbol,
          name: symbol,
          listingDate: null,
          chainName: null,
          contractAddress: null,
          price: null,
          percentChange24h: null,
          marketCap: null,
          volume24h: null
        });
      }
    }

    // Sort by symbol
    tokenList.sort((a, b) => a.symbol.localeCompare(b.symbol));

    // Delete processing message
    await this.bot.deleteMessage(chatId, processingMsg.message_id);

    if (tokenList.length === 0) {
      await this.bot.sendMessage(chatId, '❌ No Binance Alpha tokens found');
      return;
    }

    // Show only first X tokens with buttons
    await this.sendAlphaTokensWithButtons(chatId, tokenList, limit);
  }

  /**
   * Send Binance Alpha tokens list with interactive buttons
   * @param {number} chatId - Telegram chat ID
   * @param {Array} allTokens - All tokens
   * @param {number} limit - Number to display
   */
  async sendAlphaTokensWithButtons(chatId, allTokens, limit = 20) {
    let message = `🌟 *Binance Alpha Tokens*\n\n`;
    message += `Total: *${allTokens.length}* token(s)\n`;
    message += `Showing: *${Math.min(limit, allTokens.length)}* token(s)\n`;
    message += `Click a button to view token details\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create inline keyboard buttons
    const buttons = [];

    // Get first X tokens
    const displayTokens = allTokens.slice(0, limit);

    // Split into rows of 4 buttons each
    for (let i = 0; i < displayTokens.length; i += 4) {
      const rowButtons = [];
      for (let j = 0; j < 4 && (i + j) < displayTokens.length; j++) {
        const token = displayTokens[i + j];
        rowButtons.push({
          text: `${i + j + 1}. ${token.symbol}`,
          callback_data: `alpha_${i + j}`
        });
      }
      buttons.push(rowButtons);
    }

    // More button (if there are more tokens)
    if (allTokens.length > limit) {
      buttons.push([{
        text: `📋 Show More (${allTokens.length - limit} remaining)`,
        callback_data: `alpha_more_${limit}`
      }]);
    }

    // Store tokens in memory for callback
    this.alphaTokensCache = allTokens;

    await this.bot.sendMessage(chatId, message, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
  }

  /**
   * Handle /list_XX command to show tokens listed in a specific month
   * @param {number} chatId - Telegram chat ID
   * @param {number} month - Month number (1-12)
   */
  async handleListTokensByMonth(chatId, month) {
    if (!this.cexFilter) {
      await this.bot.sendMessage(chatId, '❌ CEX filter not available');
      return;
    }

    // Send "processing" message
    const processingMsg = await this.bot.sendMessage(chatId, `🔍 Fetching Binance Alpha tokens listed in month ${month}...`);

    // Get tokens for the specified month
    const currentYear = new Date().getFullYear();
    const tokens = await this.cexFilter.getTokensByListingMonth(month, currentYear);

    // Delete processing message
    await this.bot.deleteMessage(chatId, processingMsg.message_id);

    if (tokens.length === 0) {
      await this.bot.sendMessage(chatId, `❌ No tokens found for month ${month}/${currentYear}`);
      return;
    }

    // Show only first 5 tokens with buttons
    await this.sendTokensWithButtons(chatId, month, currentYear, tokens);
  }

  /**
   * Send tokens list with interactive buttons
   * @param {number} chatId - Telegram chat ID
   * @param {number} month - Month number
   * @param {number} year - Year
   * @param {Array} allTokens - All tokens for the month
   */
  async sendTokensWithButtons(chatId, month, year, allTokens) {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    const monthName = monthNames[month - 1];

    // Simple message with just the count
    let message = `📊 *Binance Alpha Listings - ${monthName} ${year}*\n\n`;
    message += `Found *${allTokens.length}* token(s)\n`;
    message += `Click a button to view token details\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create inline keyboard buttons
    const buttons = [];

    // Get first 20 tokens
    const displayTokens = allTokens.slice(0, 20);

    // Split into 4 rows of 5 buttons each
    for (let row = 0; row < 4; row++) {
      const rowButtons = [];
      for (let col = 0; col < 5; col++) {
        const index = row * 5 + col;
        if (index < displayTokens.length) {
          const token = displayTokens[index];
          rowButtons.push({
            text: `${index + 1}. ${token.symbol}`,
            callback_data: `token_${month}_${index}`
          });
        }
      }
      if (rowButtons.length > 0) {
        buttons.push(rowButtons);
      }
    }

    // More button (if there are more than 20 tokens)
    if (allTokens.length > 20) {
      buttons.push([{
        text: `📋 More (${allTokens.length - 20} remaining)`,
        callback_data: `more_${month}_20`
      }]);
    }

    await this.bot.sendMessage(chatId, message, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
  }

  /**
   * Format token information for display
   * @param {Object} token - Token object
   * @param {number} number - Token number
   * @returns {string} Formatted token info
   */
  formatTokenInfo(token, number) {
    let info = `*${number}. ${token.symbol || token.name}*\n`;

    if (token.name && token.symbol !== token.name) {
      info += `   Name: ${token.name}\n`;
    }

    if (token.chainName) {
      info += `   Chain: ${token.chainName}\n`;
    }

    if (token.listingDate) {
      info += `   Listed: ${token.listingDate} (UTC+7)\n`;
    }

    if (token.price !== null) {
      info += `   Price: $${token.price.toFixed(8)}\n`;
    }

    if (token.percentChange24h !== null) {
      const emoji = token.percentChange24h >= 0 ? '📈' : '📉';
      info += `   24h Change: ${emoji} ${token.percentChange24h >= 0 ? '+' : ''}${token.percentChange24h.toFixed(2)}%\n`;
    }

    if (token.marketCap !== null && token.marketCap > 0) {
      const mcInMillions = token.marketCap / 1_000_000;
      info += `   Market Cap: $${mcInMillions.toFixed(2)}M\n`;
    }

    if (token.volume24h !== null && token.volume24h > 0) {
      const volInMillions = token.volume24h / 1_000_000;
      info += `   24h Volume: $${volInMillions.toFixed(2)}M\n`;
    }

    info += '\n';
    return info;
  }

  /**
   * Handle callback queries from inline buttons
   * @param {Object} query - Callback query object
   */
  async handleCallbackQuery(query) {
    const chatId = query.message.chat.id;
    const data = query.data;

    // Parse callback data
    if (data.startsWith('alpha_more_')) {
      // Show more alpha tokens: alpha_more_CURRENT_LIMIT
      const parts = data.split('_');
      const currentLimit = parseInt(parts[2]);
      const newLimit = currentLimit + 20;

      if (this.alphaTokensCache) {
        await this.bot.deleteMessage(chatId, query.message.message_id);
        await this.sendAlphaTokensWithButtons(chatId, this.alphaTokensCache, newLimit);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('fav_')) {
      // Favorite token detail view: fav_INDEX
      const parts = data.split('_');
      const tokenIndex = parseInt(parts[1]);

      if (this.favoritesCache && tokenIndex < this.favoritesCache.length) {
        await this.showFavoriteTokenDetail(chatId, query.message.message_id, tokenIndex);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('alpha_')) {
      // Alpha token detail view: alpha_INDEX
      const parts = data.split('_');
      const tokenIndex = parseInt(parts[1]);

      if (this.alphaTokensCache && tokenIndex < this.alphaTokensCache.length) {
        await this.showAlphaTokenDetail(chatId, query.message.message_id, tokenIndex);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('token_')) {
      // Token detail view: token_MONTH_INDEX
      const parts = data.split('_');
      const month = parseInt(parts[1]);
      const tokenIndex = parseInt(parts[2]);

      await this.showTokenDetail(chatId, query.message.message_id, month, tokenIndex);
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('more_')) {
      // Show more tokens: more_MONTH_OFFSET
      const parts = data.split('_');
      const month = parseInt(parts[1]);
      const offset = parseInt(parts[2]);

      await this.showMoreTokens(chatId, query.message.message_id, month, offset);
      await this.bot.answerCallbackQuery(query.id);

    } else if (data === 'back_fav') {
      // Go back to favorites list
      if (this.favoritesCache) {
        await this.bot.deleteMessage(chatId, query.message.message_id);
        await this.sendFavoritesWithButtons(chatId, this.favoritesCache);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data === 'back_alpha') {
      // Go back to alpha list
      if (this.alphaTokensCache) {
        await this.bot.deleteMessage(chatId, query.message.message_id);
        await this.sendAlphaTokensWithButtons(chatId, this.alphaTokensCache, 20);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('back_')) {
      // Go back to main list: back_MONTH
      const parts = data.split('_');
      const month = parseInt(parts[1]);

      const currentYear = new Date().getFullYear();
      const tokens = await this.cexFilter.getTokensByListingMonth(month, currentYear);

      await this.bot.deleteMessage(chatId, query.message.message_id);
      await this.sendTokensWithButtons(chatId, month, currentYear, tokens);
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('network_more_')) {
      // Show more tokens for a network: network_more_CHAINNAME_OFFSET
      const parts = data.substring(13).split('_'); // Remove 'network_more_' prefix
      const offset = parseInt(parts.pop()); // Last part is offset
      const chainName = parts.join('_'); // Rejoin in case chain name has underscores
      await this.showTokensByNetwork(chatId, query.message.message_id, chainName, offset);
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('network_')) {
      // Show tokens for a specific network: network_CHAINNAME
      const chainName = data.substring(8); // Remove 'network_' prefix
      await this.showTokensByNetwork(chatId, query.message.message_id, chainName);
      await this.bot.answerCallbackQuery(query.id);

    } else if (data.startsWith('nettoken_')) {
      // Show token info from network view: nettoken_INDEX
      const parts = data.split('_');
      const tokenIndex = parseInt(parts[1]);

      if (this.networkTokensCache && tokenIndex < this.networkTokensCache.length) {
        await this.showNetworkTokenInfo(chatId, query.message.message_id, tokenIndex);
      }
      await this.bot.answerCallbackQuery(query.id);

    } else if (data === 'back_networks') {
      // Go back to network list
      await this.bot.deleteMessage(chatId, query.message.message_id);
      await this.handleListNetworks(chatId);
      await this.bot.answerCallbackQuery(query.id);
    }
  }

  /**
   * Show detailed information for an Alpha token
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {number} tokenIndex - Token index in the alpha cache
   */
  async showAlphaTokenDetail(chatId, messageId, tokenIndex) {
    if (!this.alphaTokensCache || tokenIndex >= this.alphaTokensCache.length) {
      return;
    }

    const token = this.alphaTokensCache[tokenIndex];

    let message = `🌟 *Binance Alpha Token Details*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    // Fetch exchange data
    message += `\n🔄 *Fetching live data...*`;

    // Send initial message
    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });

    const exchangeData = await this.fetchExchangeData(token.symbol);

    // Add futures data
    let futuresSection = '\n\n📊 *Futures Markets:*\n';
    let hasFuturesData = false;

    if (exchangeData.gate && exchangeData.gate.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Gate.io Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.gate.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.binance && exchangeData.binance.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Binance Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.binance.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.bybit && exchangeData.bybit.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Bybit Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.bybit.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (!hasFuturesData) {
      futuresSection += `\n_No futures markets available_\n`;
    }

    // Rebuild message
    message = `🌟 *Binance Alpha Token Details*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    message += futuresSection;

    // Add contract address with explorer link
    if (token.contractAddress) {
      const explorerLink = this.getBlockchainExplorerLink(token.chainName, token.contractAddress);
      if (explorerLink) {
        message += `\n📄 *Contract:* [${token.contractAddress.substring(0, 10)}...${token.contractAddress.substring(token.contractAddress.length - 8)}](${explorerLink})\n`;
      } else {
        message += `\n📄 *Contract:* \`${token.contractAddress}\`\n`;
      }
    }

    // Add trading links
    const links = [];

    // Gate Spot link
    const gateSpotSymbol = `${token.symbol}_USDT`;
    const gateSpotLink = `https://www.gate.io/trade/${gateSpotSymbol}`;
    links.push(`[Gate Spot](${gateSpotLink})`);

    // Gate Futures link
    if (hasFuturesData && exchangeData.gate) {
      const gateFuturesLink = `https://www.gate.io/futures_trade/USDT/${token.symbol}_USDT`;
      links.push(`[Gate Futures](${gateFuturesLink})`);
    }

    if (links.length > 0) {
      message += `\n🔗 *Trading:* ${links.join(' | ')}\n`;
    }

    message += `\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Back button
    const keyboard = {
      inline_keyboard: [[
        { text: '← Back to List', callback_data: 'back_alpha' }
      ]]
    };

    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: keyboard
    });
  }

  /**
   * Show detailed information for a favorite token
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {number} tokenIndex - Token index in the favorites cache
   */
  async showFavoriteTokenDetail(chatId, messageId, tokenIndex) {
    if (!this.favoritesCache || tokenIndex >= this.favoritesCache.length) {
      return;
    }

    const token = this.favoritesCache[tokenIndex];

    let message = `⭐ *Favorite Token Details*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    // Fetch exchange data
    message += `\n🔄 *Fetching live data...*`;

    // Send initial message
    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });

    const exchangeData = await this.fetchExchangeData(token.symbol);

    // Add futures data
    let futuresSection = '\n\n📊 *Futures Markets:*\n';
    let hasFuturesData = false;

    if (exchangeData.gate && exchangeData.gate.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Gate.io Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.gate.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.binance && exchangeData.binance.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Binance Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.binance.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.bybit && exchangeData.bybit.openInterest) {
      hasFuturesData = true;
      futuresSection += `\n*Bybit Futures:*\n`;
      futuresSection += `  📦 OI: ${exchangeData.bybit.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (!hasFuturesData) {
      futuresSection += `\n_No futures markets available_\n`;
    }

    // Rebuild message
    message = `⭐ *Favorite Token Details*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    message += futuresSection;

    // Add contract address with explorer link
    if (token.contractAddress) {
      const explorerLink = this.getBlockchainExplorerLink(token.chainName, token.contractAddress);
      if (explorerLink) {
        message += `\n📄 *Contract:* [${token.contractAddress.substring(0, 10)}...${token.contractAddress.substring(token.contractAddress.length - 8)}](${explorerLink})\n`;
      } else {
        message += `\n📄 *Contract:* \`${token.contractAddress}\`\n`;
      }
    }

    // Add trading links
    const links = [];

    // Gate Spot link
    const gateSpotSymbol = `${token.symbol}_USDT`;
    const gateSpotLink = `https://www.gate.io/trade/${gateSpotSymbol}`;
    links.push(`[Gate Spot](${gateSpotLink})`);

    // Gate Futures link
    if (hasFuturesData && exchangeData.gate) {
      const gateFuturesLink = `https://www.gate.io/futures_trade/USDT/${token.symbol}_USDT`;
      links.push(`[Gate Futures](${gateFuturesLink})`);
    }

    if (links.length > 0) {
      message += `\n🔗 *Trading:* ${links.join(' | ')}\n`;
    }

    message += `\n💡 *Remove from favorites:* \`/remove ${token.symbol}\``;
    message += `\n\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Back button
    const keyboard = {
      inline_keyboard: [[
        { text: '← Back to Favorites', callback_data: 'back_fav' }
      ]]
    };

    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: keyboard
    });
  }

  /**
   * Fetch OI data from exchanges
   * @param {string} symbol - Token symbol
   * @returns {Promise<Object>} Exchange data
   */
  async fetchExchangeData(symbol) {
    const axios = require('axios');
    const data = {
      binance: null,
      bybit: null,
      gate: null
    };

    // Try Binance Futures
    try {
      const binanceSymbol = `${symbol}USDT`;
      const oiRes = await axios.get(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${binanceSymbol}`).catch(() => null);

      if (oiRes && oiRes.data) {
        data.binance = {
          openInterest: parseFloat(oiRes.data.openInterest)
        };
      }
    } catch (error) {
      console.log(`[Binance] No futures data for ${symbol}`);
    }

    // Try Bybit
    try {
      const bybitSymbol = `${symbol}USDT`;
      const tickerRes = await axios.get(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${bybitSymbol}`).catch(() => null);

      if (tickerRes && tickerRes.data && tickerRes.data.result && tickerRes.data.result.list && tickerRes.data.result.list.length > 0) {
        const ticker = tickerRes.data.result.list[0];
        data.bybit = {
          openInterest: parseFloat(ticker.openInterest)
        };
      }
    } catch (error) {
      console.log(`[Bybit] No futures data for ${symbol}`);
    }

    // Try Gate.io
    try {
      const gateSymbol = `${symbol}_USDT`;
      const contractRes = await axios.get(`https://api.gateio.ws/api/v4/futures/usdt/contracts/${gateSymbol}`).catch(() => null);

      if (contractRes && contractRes.data) {
        // Gate.io uses 'position_size' for Open Interest (in contracts)
        const openInterest = contractRes.data.position_size ? parseFloat(contractRes.data.position_size) : null;

        data.gate = {
          openInterest: openInterest
        };

        console.log(`[Gate] ${symbol} - OI: ${openInterest}`);
      }
    } catch (error) {
      console.log(`[Gate] No futures data for ${symbol}: ${error.message}`);
    }

    return data;
  }

  /**
   * Show detailed information for a specific token
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {number} month - Month number
   * @param {number} tokenIndex - Token index in the list
   */
  async showTokenDetail(chatId, messageId, month, tokenIndex) {
    const currentYear = new Date().getFullYear();
    const tokens = await this.cexFilter.getTokensByListingMonth(month, currentYear);

    if (tokenIndex >= tokens.length) {
      return;
    }

    const token = tokens[tokenIndex];
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    const monthName = monthNames[month - 1];

    let message = `📊 *Token Details - ${monthName} ${currentYear}*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    if (token.price !== null) {
      message += `💰 *Price:* $${token.price.toFixed(8)}\n`;
    }

    if (token.percentChange24h !== null) {
      const emoji = token.percentChange24h >= 0 ? '📈' : '📉';
      message += `${emoji} *24h Change:* ${token.percentChange24h >= 0 ? '+' : ''}${token.percentChange24h.toFixed(2)}%\n`;
    }

    if (token.marketCap !== null && token.marketCap > 0) {
      const mcInMillions = token.marketCap / 1_000_000;
      message += `📊 *Market Cap:* $${mcInMillions.toFixed(2)}M\n`;
    }

    if (token.volume24h !== null && token.volume24h > 0) {
      const volInMillions = token.volume24h / 1_000_000;
      message += `📈 *24h Volume:* $${volInMillions.toFixed(2)}M\n`;
    }

    // Fetch exchange data (OI)
    message += `\n🔄 *Fetching futures data...*`;

    // Send initial message
    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });

    const exchangeData = await this.fetchExchangeData(token.symbol);

    // Add futures data
    let futuresSection = '\n\n📊 *Futures Markets:*\n';
    let hasFuturesData = false;

    if (exchangeData.binance) {
      hasFuturesData = true;
      futuresSection += `\n*Binance Futures:*\n`;
      futuresSection += `  OI: ${exchangeData.binance.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.bybit) {
      hasFuturesData = true;
      futuresSection += `\n*Bybit Futures:*\n`;
      futuresSection += `  OI: ${exchangeData.bybit.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (exchangeData.gate) {
      hasFuturesData = true;
      futuresSection += `\n*Gate Futures:*\n`;
      futuresSection += `  OI: ${exchangeData.gate.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts\n`;
    }

    if (!hasFuturesData) {
      futuresSection += `\n_No futures markets available_\n`;
    }

    // Rebuild message
    message = `📊 *Token Details - ${monthName} ${currentYear}*\n\n`;
    message += `*${token.symbol || token.name}*\n\n`;

    if (token.name && token.symbol !== token.name) {
      message += `📝 *Name:* ${token.name}\n`;
    }

    if (token.chainName) {
      message += `⛓️ *Chain:* ${token.chainName}\n`;
    }

    if (token.listingDate) {
      message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
    }

    if (token.price !== null) {
      message += `💰 *Price:* $${token.price.toFixed(8)}\n`;
    }

    if (token.percentChange24h !== null) {
      const emoji = token.percentChange24h >= 0 ? '📈' : '📉';
      message += `${emoji} *24h Change:* ${token.percentChange24h >= 0 ? '+' : ''}${token.percentChange24h.toFixed(2)}%\n`;
    }

    if (token.marketCap !== null && token.marketCap > 0) {
      const mcInMillions = token.marketCap / 1_000_000;
      message += `📊 *Market Cap:* $${mcInMillions.toFixed(2)}M\n`;
    }

    if (token.volume24h !== null && token.volume24h > 0) {
      const volInMillions = token.volume24h / 1_000_000;
      message += `📈 *24h Volume:* $${volInMillions.toFixed(2)}M\n`;
    }

    message += futuresSection;

    // Add contract address with explorer link
    if (token.contractAddress) {
      const explorerLink = this.getBlockchainExplorerLink(token.chainName, token.contractAddress);
      if (explorerLink) {
        message += `\n📄 *Contract:* [${token.contractAddress}](${explorerLink})\n`;
      } else {
        message += `\n📄 *Contract:* \`${token.contractAddress}\`\n`;
      }
    }

    // Add trading links
    const links = [];

    // Add Gate Spot link
    const gateSpotSymbol = `${token.symbol}_USDT`;
    const gateSpotLink = `https://www.gate.io/trade/${gateSpotSymbol}`;
    links.push(`[Gate Spot](${gateSpotLink})`);

    if (links.length > 0) {
      message += `\n🔗 *Trading:* ${links.join(' | ')}\n`;
    }

    message += `\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Back button
    const keyboard = {
      inline_keyboard: [[
        { text: '← Back to List', callback_data: `back_${month}` }
      ]]
    };

    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: keyboard
    });
  }

  /**
   * Show more tokens in the list
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {number} month - Month number
   * @param {number} offset - Starting offset
   */
  async showMoreTokens(chatId, messageId, month, offset) {
    const currentYear = new Date().getFullYear();
    const tokens = await this.cexFilter.getTokensByListingMonth(month, currentYear);

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    const monthName = monthNames[month - 1];

    // Get next 20 tokens
    const displayTokens = tokens.slice(offset, offset + 20);

    let message = `📊 *Binance Alpha Listings - ${monthName} ${currentYear}*\n\n`;
    message += `Found *${tokens.length}* token(s) | Showing ${offset + 1}-${offset + displayTokens.length}\n`;
    message += `Click a button to view token details\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create buttons
    const buttons = [];

    // Split into 4 rows of 5 buttons each
    for (let row = 0; row < 4; row++) {
      const rowButtons = [];
      for (let col = 0; col < 5; col++) {
        const index = row * 5 + col;
        if (index < displayTokens.length) {
          const token = displayTokens[index];
          rowButtons.push({
            text: `${offset + index + 1}. ${token.symbol}`,
            callback_data: `token_${month}_${offset + index}`
          });
        }
      }
      if (rowButtons.length > 0) {
        buttons.push(rowButtons);
      }
    }

    // Navigation buttons
    const navButtons = [];
    if (offset > 0) {
      navButtons.push({
        text: '⬅️ Previous',
        callback_data: `more_${month}_${Math.max(0, offset - 20)}`
      });
    }
    navButtons.push({
      text: '🏠 Start',
      callback_data: `back_${month}`
    });
    if (offset + 20 < tokens.length) {
      navButtons.push({
        text: 'Next ➡️',
        callback_data: `more_${month}_${offset + 20}`
      });
    }
    buttons.push(navButtons);

    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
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
      console.error('Error loading favorites:', error.message);
    }

    // Return default from config if file doesn't exist
    return this.config?.favoriteTokens || [];
  }

  /**
   * Save favorite tokens to file
   * @param {Array<string>} tokens - Array of favorite token symbols
   */
  saveFavorites(tokens) {
    const fs = require('fs');
    const path = require('path');
    const favoritesFile = path.join(__dirname, '../../config/favorites.json');

    try {
      const data = {
        tokens: tokens,
        lastUpdated: new Date().toISOString()
      };
      fs.writeFileSync(favoritesFile, JSON.stringify(data, null, 2));

      // Update in-memory config
      if (this.config) {
        this.config.favoriteTokens = tokens;
      }

      console.log(`[Telegram] Favorites updated: ${tokens.join(', ')}`);
    } catch (error) {
      console.error('Error saving favorites:', error.message);
      throw error;
    }
  }

  /**
   * Handle /list_fav command - show favorite tokens with buttons
   * @param {number} chatId - Telegram chat ID
   */
  async handleListFavorites(chatId) {
    const favorites = this.loadFavorites();

    if (favorites.length === 0) {
      await this.bot.sendMessage(chatId,
        '⭐ *Favorite Tokens List*\n\n' +
        'No favorites added yet.\n\n' +
        '💡 *Add a token:* `/add TOKEN`\n' +
        'Example: `/add RVV`',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    // Ensure Binance Alpha cache is fresh
    if (this.cexFilter) {
      await this.cexFilter.ensureFreshCache('binance');
    }

    // Get token details for each favorite
    const tokenList = [];
    for (const symbol of favorites) {
      if (this.cexFilter) {
        const metadata = this.cexFilter.metadata.binance.get(symbol);
        if (metadata) {
          tokenList.push({
            symbol: symbol,
            name: metadata.fullName || symbol,
            listingDate: metadata.listingDate || null,
            chainName: metadata.chainName || null,
            contractAddress: metadata.contractAddress || null,
            price: null,
            percentChange24h: null,
            marketCap: null,
            volume24h: null
          });
        } else {
          tokenList.push({
            symbol: symbol,
            name: symbol,
            listingDate: null,
            chainName: null,
            contractAddress: null,
            price: null,
            percentChange24h: null,
            marketCap: null,
            volume24h: null
          });
        }
      } else {
        tokenList.push({
          symbol: symbol,
          name: symbol,
          listingDate: null,
          chainName: null,
          contractAddress: null,
          price: null,
          percentChange24h: null,
          marketCap: null,
          volume24h: null
        });
      }
    }

    // Send favorites with buttons
    await this.sendFavoritesWithButtons(chatId, tokenList);
  }

  /**
   * Send favorite tokens list with interactive buttons
   * @param {number} chatId - Telegram chat ID
   * @param {Array} tokenList - List of favorite tokens
   */
  async sendFavoritesWithButtons(chatId, tokenList) {
    let message = '⭐ *Favorite Tokens*\n\n';
    message += `Total: *${tokenList.length}* token(s)\n`;
    message += `Click a button to view token details\n\n`;
    message += `💡 *Manage:* Use \`/add TOKEN\` or \`/remove TOKEN\`\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create inline keyboard buttons
    const buttons = [];

    // Split into rows of 3 buttons each
    for (let i = 0; i < tokenList.length; i += 3) {
      const rowButtons = [];
      for (let j = 0; j < 3 && (i + j) < tokenList.length; j++) {
        const token = tokenList[i + j];
        rowButtons.push({
          text: `⭐ ${token.symbol}`,
          callback_data: `fav_${i + j}`
        });
      }
      buttons.push(rowButtons);
    }

    // Store tokens in memory for callback
    this.favoritesCache = tokenList;

    await this.bot.sendMessage(chatId, message, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
  }

  /**
   * Handle /add command - add token to favorites
   * @param {number} chatId - Telegram chat ID
   * @param {string} token - Token symbol to add
   */
  async handleAddFavorite(chatId, token) {
    // Validate token format
    if (!/^[A-Z0-9]+$/.test(token)) {
      await this.bot.sendMessage(chatId,
        '❌ Invalid token symbol!\n\n' +
        'Token symbols should only contain letters and numbers.\n' +
        'Example: `/add BTC` or `/add RVV`',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    const favorites = this.loadFavorites();

    // Check if already in favorites
    if (favorites.includes(token)) {
      await this.bot.sendMessage(chatId,
        `⚠️ \`${token}\` is already in your favorites list!\n\n` +
        'Use `/list_fav` to see all favorites.',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    // Check if token exists on Binance Alpha
    if (this.cexFilter) {
      try {
        const isOnBinanceAlpha = await this.cexFilter.isTokenOnExchange(`${token}/USDT`, 'binance');

        let message = '';

        if (isOnBinanceAlpha) {
          // Add to favorites
          favorites.push(token);
          this.saveFavorites(favorites);

          message = `✅ *${token}* added to favorites!\n\n`;
          message += `Total favorites: *${favorites.length}*\n\n`;
          message += '⭐ This token is on Binance Alpha and will be marked in alerts.\n\n';
          message += '💡 Use `/list_fav` to see all favorites.';
        } else {
          // Still add but with warning
          favorites.push(token);
          this.saveFavorites(favorites);

          message = `⚠️ *${token}* added to favorites!\n\n`;
          message += `Total favorites: *${favorites.length}*\n\n`;
          message += '⚠️ Warning: This token is NOT on Binance Alpha.\n';
          message += 'It may not trigger alerts unless it gets listed.\n\n';
          message += '💡 Use `/list_fav` to see all favorites.';
        }

        await this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });

      } catch (error) {
        // Add anyway if check fails
        favorites.push(token);
        this.saveFavorites(favorites);

        await this.bot.sendMessage(chatId,
          `✅ *${token}* added to favorites!\n\n` +
          `Total favorites: *${favorites.length}*\n\n` +
          '⚠️ Could not verify if token is on Binance Alpha.\n\n' +
          '💡 Use `/list_fav` to see all favorites.',
          { parse_mode: 'Markdown' }
        );
      }
    } else {
      // No CEX filter, just add
      favorites.push(token);
      this.saveFavorites(favorites);

      await this.bot.sendMessage(chatId,
        `✅ *${token}* added to favorites!\n\n` +
        `Total favorites: *${favorites.length}*\n\n` +
        '💡 Use `/list_fav` to see all favorites.',
        { parse_mode: 'Markdown' }
      );
    }
  }

  /**
   * Handle /remove command - remove token from favorites
   * @param {number} chatId - Telegram chat ID
   * @param {string} token - Token symbol to remove
   */
  async handleRemoveFavorite(chatId, token) {
    const favorites = this.loadFavorites();

    // Check if token is in favorites
    const index = favorites.indexOf(token);

    if (index === -1) {
      await this.bot.sendMessage(chatId,
        `❌ \`${token}\` is not in your favorites list!\n\n` +
        'Use `/list_fav` to see all favorites.',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    // Remove from favorites
    favorites.splice(index, 1);
    this.saveFavorites(favorites);

    let message = `✅ *${token}* removed from favorites!\n\n`;

    if (favorites.length > 0) {
      message += `Remaining favorites: *${favorites.length}*\n\n`;
      message += '💡 Use `/list_fav` to see all favorites.';
    } else {
      message += 'Your favorites list is now empty.\n\n';
      message += '💡 Add tokens with `/add TOKEN`';
    }

    await this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
  }

  /**
   * Handle /list_network command - show all available networks
   * @param {number} chatId - Telegram chat ID
   */
  async handleListNetworks(chatId) {
    if (!this.cexFilter) {
      await this.bot.sendMessage(chatId, '❌ CEX filter not available');
      return;
    }

    // Send "processing" message
    const processingMsg = await this.bot.sendMessage(chatId, `🔍 Loading networks...`);

    // Ensure Binance Alpha cache is fresh
    await this.cexFilter.ensureFreshCache('binance');

    // Get all unique chain names from Binance Alpha
    const chainNames = new Set();
    for (const [symbol, metadata] of this.cexFilter.metadata.binance.entries()) {
      if (metadata.chainName) {
        chainNames.add(metadata.chainName);
      }
    }

    // Convert to array and sort
    const networks = Array.from(chainNames).sort();

    // Delete processing message
    await this.bot.deleteMessage(chatId, processingMsg.message_id);

    if (networks.length === 0) {
      await this.bot.sendMessage(chatId, '❌ No networks found');
      return;
    }

    // Build message
    let message = `⛓️ *Binance Alpha Networks*\n\n`;
    message += `Found *${networks.length}* network(s)\n`;
    message += `Click a network to view tokens\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create inline keyboard buttons (3 per row)
    const buttons = [];
    for (let i = 0; i < networks.length; i += 3) {
      const rowButtons = [];
      for (let j = 0; j < 3 && (i + j) < networks.length; j++) {
        const network = networks[i + j];
        rowButtons.push({
          text: network,
          callback_data: `network_${network}`
        });
      }
      buttons.push(rowButtons);
    }

    await this.bot.sendMessage(chatId, message, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
  }

  /**
   * Show tokens for a specific network
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {string} chainName - Chain/network name
   * @param {number} offset - Starting offset (default 0)
   */
  async showTokensByNetwork(chatId, messageId, chainName, offset = 0) {
    if (!this.cexFilter) {
      return;
    }

    // Update message to show loading
    await this.bot.editMessageText(`🔍 Loading tokens for ${chainName}...`, {
      chat_id: chatId,
      message_id: messageId
    });

    // Ensure cache is fresh
    await this.cexFilter.ensureFreshCache('binance');

    // Get all tokens for this network
    const tokens = [];
    for (const [symbol, metadata] of this.cexFilter.metadata.binance.entries()) {
      if (metadata.chainName === chainName) {
        tokens.push({
          symbol: metadata.symbol,
          name: metadata.name,
          chainName: metadata.chainName,
          contractAddress: metadata.contractAddress,
          price: metadata.price ? parseFloat(metadata.price) : null,
          percentChange24h: metadata.percentChange24h ? parseFloat(metadata.percentChange24h) : null,
          marketCap: metadata.marketCap ? parseFloat(metadata.marketCap) : null,
          listingTime: metadata.listingTime,
          listingDate: metadata.listingTime ? new Date(metadata.listingTime).toLocaleString('en-US', {
            timeZone: 'Asia/Bangkok',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          }) : null
        });
      }
    }

    if (tokens.length === 0) {
      await this.bot.editMessageText(`❌ No tokens found for ${chainName}`, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: {
          inline_keyboard: [[
            { text: '← Back to Networks', callback_data: 'back_networks' }
          ]]
        }
      });
      return;
    }

    // Sort by listing time (newest first)
    tokens.sort((a, b) => (b.listingTime || 0) - (a.listingTime || 0));

    // Store in cache for callback
    this.networkTokensCache = tokens;
    this.currentNetwork = chainName;

    // Get tokens for current page
    const displayTokens = tokens.slice(offset, offset + 20);

    // Build message
    let message = `⛓️ *${chainName} Tokens*\n\n`;
    message += `Total: *${tokens.length}* token(s)\n`;
    if (tokens.length > 20) {
      message += `Showing: ${offset + 1}-${Math.min(offset + 20, tokens.length)}\n`;
    }
    message += `Click a token to view details\n\n`;
    message += `⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

    // Create inline keyboard buttons (4 per row)
    const buttons = [];

    for (let i = 0; i < displayTokens.length; i += 4) {
      const rowButtons = [];
      for (let j = 0; j < 4 && (i + j) < displayTokens.length; j++) {
        const token = displayTokens[i + j];
        const globalIndex = offset + i + j;
        rowButtons.push({
          text: `${globalIndex + 1}. ${token.symbol}`,
          callback_data: `nettoken_${globalIndex}`
        });
      }
      buttons.push(rowButtons);
    }

    // Add More button if there are more tokens
    if (offset + 20 < tokens.length) {
      buttons.push([{
        text: `📋 More (${tokens.length - offset - 20} remaining)`,
        callback_data: `network_more_${chainName}_${offset + 20}`
      }]);
    }

    // Add back button
    buttons.push([{
      text: '← Back to Networks',
      callback_data: 'back_networks'
    }]);

    await this.bot.editMessageText(message, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: buttons
      }
    });
  }

  /**
   * Show detailed info for a token from network view
   * @param {number} chatId - Chat ID
   * @param {number} messageId - Message ID to edit
   * @param {number} tokenIndex - Token index in cache
   */
  async showNetworkTokenInfo(chatId, messageId, tokenIndex) {
    if (!this.networkTokensCache || tokenIndex >= this.networkTokensCache.length) {
      return;
    }

    const token = this.networkTokensCache[tokenIndex];

    // Update message to show loading
    await this.bot.editMessageText(`🔍 Fetching data for ${token.symbol}...`, {
      chat_id: chatId,
      message_id: messageId
    });

    try {
      // Fetch live data from Gate.io
      const symbol = `${token.symbol}/USDT`;
      const ccxt = require('ccxt');
      const gate = new ccxt.gate({
        enableRateLimit: true,
        options: {
          defaultType: 'spot'
        }
      });

      // Fetch OHLCV data for technical analysis
      const ohlcv = await gate.fetchOHLCV(symbol, '5m', undefined, 200);

      let technicalSection = '';
      if (ohlcv && ohlcv.length >= 2) {
        const currentCandle = ohlcv[ohlcv.length - 1];
        const currentPrice = currentCandle[4];

        // Calculate technical indicators
        const TechnicalIndicators = require('./technicalIndicators');
        const closes = ohlcv.map(candle => candle[4]);
        const rsi = TechnicalIndicators.calculateRSI(closes, 14);
        const emas = TechnicalIndicators.calculateEMAs(closes, [9]);
        const macd = TechnicalIndicators.calculateMACD(closes);

        technicalSection = `\n\n📊 *Gate Spot Data:*\n`;
        technicalSection += `💰 Price: $${currentPrice.toFixed(8)}\n`;

        if (rsi !== null) {
          const rsiEmoji = rsi > 70 ? '🔥' : rsi > 50 ? '💪' : rsi < 30 ? '❄️' : '🔻';
          technicalSection += `• RSI(14): ${rsiEmoji} ${rsi.toFixed(2)}\n`;
        }

        if (emas.ema9 !== null) {
          technicalSection += `• EMA9: $${emas.ema9.toFixed(8)}\n`;
          const priceVsEma9 = ((currentPrice - emas.ema9) / emas.ema9 * 100);
          const emaEmoji = priceVsEma9 > 0 ? '✅' : '❌';
          technicalSection += `• Price vs EMA9: ${emaEmoji} ${priceVsEma9 > 0 ? '+' : ''}${priceVsEma9.toFixed(2)}%\n`;
        }

        if (macd !== null) {
          const macdEmoji = macd.histogram > 0 ? '🟢' : '🔴';
          technicalSection += `• MACD: ${macdEmoji} ${macd.histogram > 0 ? 'Bullish' : 'Bearish'}\n`;
        }
      }

      // Build message
      let message = `⛓️ *${token.chainName} - ${token.symbol}*\n\n`;

      if (token.name && token.symbol !== token.name) {
        message += `📝 *Name:* ${token.name}\n`;
      }

      if (token.listingDate) {
        message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
      }

      if (token.marketCap !== null && token.marketCap > 0) {
        const mcInMillions = token.marketCap / 1_000_000;
        message += `💰 *Market Cap:* $${mcInMillions.toFixed(2)}M\n`;
      }

      if (token.percentChange24h !== null) {
        const emoji = token.percentChange24h >= 0 ? '📈' : '📉';
        message += `${emoji} *24h Change:* ${token.percentChange24h >= 0 ? '+' : ''}${token.percentChange24h.toFixed(2)}%\n`;
      }

      message += technicalSection;

      // Add contract address with explorer link
      if (token.contractAddress) {
        const explorerLink = this.getBlockchainExplorerLink(token.chainName, token.contractAddress);
        if (explorerLink) {
          message += `\n📄 *Contract:* [View](${explorerLink})\n`;
        }
      }

      // Add trading links
      const gateSymbol = token.symbol.replace('/', '_') + '_USDT';
      const gateSpotLink = `https://www.gate.io/trade/${gateSymbol}`;
      message += `\n🔗 [Trade on Gate.io](${gateSpotLink})\n`;

      message += `\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

      // Back button
      const keyboard = {
        inline_keyboard: [[
          { text: `← Back to ${this.currentNetwork}`, callback_data: `network_${this.currentNetwork}` }
        ]]
      };

      await this.bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        reply_markup: keyboard
      });

    } catch (error) {
      // If Gate.io data fetch fails, show basic info
      let message = `⛓️ *${token.chainName} - ${token.symbol}*\n\n`;

      if (token.name && token.symbol !== token.name) {
        message += `📝 *Name:* ${token.name}\n`;
      }

      if (token.listingDate) {
        message += `📅 *Listed:* ${token.listingDate} (UTC+7)\n`;
      }

      if (token.marketCap !== null && token.marketCap > 0) {
        const mcInMillions = token.marketCap / 1_000_000;
        message += `💰 *Market Cap:* $${mcInMillions.toFixed(2)}M\n`;
      }

      if (token.percentChange24h !== null) {
        const emoji = token.percentChange24h >= 0 ? '📈' : '📉';
        message += `${emoji} *24h Change:* ${token.percentChange24h >= 0 ? '+' : ''}${token.percentChange24h.toFixed(2)}%\n`;
      }

      message += `\n⚠️ Gate.io data not available\n`;

      // Add contract address
      if (token.contractAddress) {
        const explorerLink = this.getBlockchainExplorerLink(token.chainName, token.contractAddress);
        if (explorerLink) {
          message += `\n📄 *Contract:* [View](${explorerLink})\n`;
        }
      }

      message += `\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

      const keyboard = {
        inline_keyboard: [[
          { text: `← Back to ${this.currentNetwork}`, callback_data: `network_${this.currentNetwork}` }
        ]]
      };

      await this.bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        reply_markup: keyboard
      });
    }
  }

  /**
   * Handle /info command - show token info with Gate spot data
   * @param {number} chatId - Telegram chat ID
   * @param {string} token - Token symbol
   */
  async handleTokenInfo(chatId, token) {
    const symbol = `${token}/USDT`;

    // Send "fetching" message
    const processingMsg = await this.bot.sendMessage(chatId, `🔍 Fetching data for ${symbol}...`);

    try {
      // Check Binance Alpha listing info
      let binanceAlphaInfo = null;
      if (this.cexFilter) {
        try {
          binanceAlphaInfo = await this.cexFilter.getBinanceAlphaInfo(symbol);
        } catch (error) {
          console.log(`[Info] No Binance Alpha data for ${symbol}`);
        }
      }

      // Initialize Gate exchange to fetch data
      const ccxt = require('ccxt');
      const gate = new ccxt.gate({
        enableRateLimit: true,
        options: {
          defaultType: 'spot'
        }
      });

      // Fetch OHLCV data for technical analysis (200 candles)
      const ohlcv = await gate.fetchOHLCV(symbol, '5m', undefined, 200);

      if (!ohlcv || ohlcv.length < 2) {
        await this.bot.deleteMessage(chatId, processingMsg.message_id);
        await this.bot.sendMessage(chatId, `❌ Insufficient data for ${symbol}`);
        return;
      }

      // Get current candle data
      const currentCandle = ohlcv[ohlcv.length - 1];
      const currentPrice = currentCandle[4]; // close price

      // Calculate technical indicators
      const TechnicalIndicators = require('./technicalIndicators');
      const closes = ohlcv.map(candle => candle[4]);
      const rsi = TechnicalIndicators.calculateRSI(closes, 14);
      const emas = TechnicalIndicators.calculateEMAs(closes, [9]);
      const macd = TechnicalIndicators.calculateMACD(closes);

      // Delete processing message
      await this.bot.deleteMessage(chatId, processingMsg.message_id);

      // Build message
      let message = `📊 *Gate Spot - ${symbol}*\n\n`;

      // Add Binance Alpha listing info if available
      if (binanceAlphaInfo) {
        message += `🟡 *Binance Alpha*\n`;
        if (binanceAlphaInfo.listingDate) {
          message += `• Listed: ${binanceAlphaInfo.listingDate} (UTC+7)\n`;
        }
        if (binanceAlphaInfo.chainName) {
          message += `• Chain: ${binanceAlphaInfo.chainName}\n`;
        }
        message += `\n`;
      }

      message += `💰 *Price:* $${currentPrice.toFixed(8)}\n\n`;

      // Technical indicators
      message += `📈 *Technical Indicators:*\n`;

      if (rsi !== null) {
        const rsiEmoji = rsi > 70 ? '🔥' : rsi > 50 ? '💪' : rsi < 30 ? '❄️' : '🔻';
        message += `• RSI(14): ${rsiEmoji} ${rsi.toFixed(2)}\n`;
      }

      if (emas.ema9 !== null) {
        const priceVsEma9 = ((currentPrice - emas.ema9) / emas.ema9 * 100);
        const emaEmoji = priceVsEma9 > 0 ? '✅' : '❌';
        message += `• EMA9: $${emas.ema9.toFixed(8)}\n`;
        message += `• Price vs EMA9: ${emaEmoji} ${priceVsEma9 > 0 ? '+' : ''}${priceVsEma9.toFixed(2)}%\n`;
      }

      if (macd !== null) {
        const macdEmoji = macd.histogram > 0 ? '🟢' : '🔴';
        message += `• MACD: ${macdEmoji} ${macd.histogram > 0 ? 'Bullish' : 'Bearish'}\n`;
        message += `  - Line: ${macd.macd.toFixed(8)}\n`;
        message += `  - Signal: ${macd.signal.toFixed(8)}\n`;
        message += `  - Histogram: ${macd.histogram.toFixed(8)}\n`;
      }

      // Trading link
      const gateSymbol = symbol.replace('/', '_');
      const gateSpotLink = `https://www.gate.io/trade/${gateSymbol}`;
      message += `\n🔗 [Trade on Gate.io](${gateSpotLink})\n`;

      message += `\n⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)`;

      await this.bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
        disable_web_page_preview: true
      });

    } catch (error) {
      await this.bot.deleteMessage(chatId, processingMsg.message_id);

      if (error.message.includes('does not have market symbol')) {
        await this.bot.sendMessage(chatId,
          `❌ Token ${symbol} not found on Gate.io spot market.\n\n` +
          'Please check the symbol and try again.',
          { parse_mode: 'Markdown' }
        );
      } else {
        await this.bot.sendMessage(chatId,
          `❌ Error fetching data for ${symbol}:\n\`${error.message}\``,
          { parse_mode: 'Markdown' }
        );
      }
    }
  }

  /**
   * Test telegram connection
   * @returns {Promise<boolean>}
   */
  async testConnection() {
    if (!this.enabled) {
      return false;
    }

    try {
      await this.sendMessage('✅ Telegram bot connected successfully!');
      return true;
    } catch (error) {
      console.error('Telegram test failed:', error.message);
      return false;
    }
  }
}

module.exports = TelegramNotifier;
