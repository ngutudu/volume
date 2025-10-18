const TelegramBot = require('node-telegram-bot-api');

class TelegramNotifier {
  constructor(config) {
    this.enabled = config.enabled && config.botToken && config.chatId;
    this.config = config; // Store full config for access to volumeSpike settings
    this.cexFilter = config.cexFilter; // Store CEX filter instance
    this.timeframe = config.timeframe; // Store timeframe for dynamic labels

    if (this.enabled) {
      this.bot = new TelegramBot(config.botToken, { polling: false });
      this.chatId = config.chatId;
    } else {
      console.log('Telegram notifications disabled - missing botToken or chatId');
    }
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
      isFavorite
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

    // Use special emoji for favorite tokens
    const emoji = isFavorite ? '⭐ 🚀' : '🚀';
    const priceEmoji = comparison.priceChangePercent > 0 ? '📈' : '📉';
    const favoriteTag = isFavorite ? ' *[⭐ FAVORITE]*' : '';
    const exchangeTag = exchangeListings.length > 0 ? ` *[🟡 ${exchangeListings.join(', ')}]*` : '';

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

    // Format OI data if available (handle both null and undefined)
    let oiSection = '';
    const hasCurrentOI = current.openInterest != null;
    const hasPreviousOI = previous.openInterest != null;
    const hasOIChange = comparison.oiChangePercent != null;

    // Debug logging
    console.log(`[Telegram] ${symbol} OI Debug:`, {
      currentOI: current.openInterest,
      previousOI: previous.openInterest,
      oiChangePercent: comparison.oiChangePercent,
      hasCurrentOI,
      hasPreviousOI,
      hasOIChange
    });

    if (hasCurrentOI || hasPreviousOI) {
      if (hasCurrentOI && hasPreviousOI && hasOIChange) {
        // Both OI values available - show comparison
        const oiEmoji = comparison.oiChangePercent > 0 ? '📈' : '📉';
        oiSection = `
${oiEmoji} *Open Interest (OI) - ${this.getTimeframeLabel(this.timeframe)} Candles:*
• Previous OI (Candle 1): ${previous.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Current OI (Candle 2): ${current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Change: *${comparison.oiChangePercent >= 0 ? '+' : ''}${comparison.oiChangePercent.toFixed(2)}%*
`;
      } else if (hasCurrentOI) {
        // Only current OI available
        oiSection = `
📊 *Open Interest (OI) - Current ${this.getTimeframeLabel(this.timeframe)}:*
• Current OI (Candle 2): ${current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Previous OI will be available in next alert
`;
      }
    }

    // Format market cap if available
    let marketCapSection = '';
    if (marketCap) {
      const marketCapBillions = marketCap / 1_000_000_000;
      marketCapSection = `
💰 *Market Cap:*
• $${marketCapBillions.toFixed(2)}B
`;
    }

    // Build links section
    let linksSection = `
🔗 *CEX Trading:*
• Gate: [Spot](${gateSpotLink}) | [Futures](${gatePerpsLink})
• Kucoin: [Spot](${kucoinSpotLink})`;

    // Add DEX screener link if available
    if (dexScreenerLink) {
      linksSection += `\n\n🔗 *DEX Charts:*\n• [DEXScreener](${dexScreenerLink})`;
    }

    const message = `
${emoji} *VOLUME SPIKE ALERT!*${favoriteTag}${exchangeTag}

*Token:* \`${symbol}\`${binanceListingSection}

*📊 Volume (${this.getTimeframeLabel(this.timeframe)} Candles):*
• Previous: $${previous.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
• Current: $${current.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
• Change: *+${comparison.volumeChangePercentUSDT?.toFixed(2)}%* ✅

${priceEmoji} *Price Change:*
• Previous: $${previous.close?.toFixed(6)}
• Current: $${current.close?.toFixed(6)}
• Change: *${comparison.priceChangePercent >= 0 ? '+' : ''}${comparison.priceChangePercent?.toFixed(2)}%*
${oiSection}${marketCapSection}
*⚙️ Alert Conditions Met:*
✅ Volume spike: ≥${threshold}%
✅ Price change: >${this.config?.volumeSpike?.minPriceChangePercent || 1}%
${linksSection}

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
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
