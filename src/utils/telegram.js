const TelegramBot = require('node-telegram-bot-api');

class TelegramNotifier {
  constructor(config) {
    this.enabled = config.enabled && config.botToken && config.chatId;
    this.config = config; // Store full config for access to volumeSpike settings

    if (this.enabled) {
      this.bot = new TelegramBot(config.botToken, { polling: false });
      this.chatId = config.chatId;
    } else {
      console.log('Telegram notifications disabled - missing botToken or chatId');
    }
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
      marketCap
    } = alertData;

    const emoji = '🚀';
    const priceEmoji = comparison.priceChangePercent > 0 ? '📈' : '📉';

    // Generate Gate.io perpetual/futures trading link
    // Convert symbol format: BTC/USDT -> BTC_USDT
    const gateSymbol = symbol.replace('/', '_');
    const gatePerpsLink = `https://www.gate.io/futures/usdt/${gateSymbol}`;

    // Format OI data if available (handle both null and undefined)
    let oiSection = '';
    const hasCurrentOI = current.openInterest != null;
    const hasPreviousOI = previous.openInterest != null;
    const hasOIChange = comparison.oiChangePercent != null;

    if (hasCurrentOI || hasPreviousOI) {
      if (hasCurrentOI && hasPreviousOI && hasOIChange) {
        // Both OI values available - show comparison
        const oiEmoji = comparison.oiChangePercent > 0 ? '📈' : '📉';
        oiSection = `
${oiEmoji} *Open Interest (OI) - M15 Candles:*
• Previous OI (Candle 1): ${previous.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Current OI (Candle 2): ${current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Change: *${comparison.oiChangePercent >= 0 ? '+' : ''}${comparison.oiChangePercent.toFixed(2)}%*
`;
      } else if (hasCurrentOI) {
        // Only current OI available
        oiSection = `
📊 *Open Interest (OI) - Current M15:*
• Current OI (Candle 2): ${current.openInterest.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} contracts
• Previous OI will be available in next alert
`;
      }
    }

    // Format market cap if available
    let marketCapSection = '';
    if (marketCap != null) {
      const mcInMillions = marketCap / 1000000;
      const mcInBillions = marketCap / 1000000000;
      const formattedMC = mcInBillions >= 1
        ? `$${mcInBillions.toFixed(2)}B`
        : `$${mcInMillions.toFixed(2)}M`;
      marketCapSection = `\n💰 *Market Cap:* ${formattedMC}\n`;
    }

    const message = `
${emoji} *VOLUME SPIKE ALERT!*

*Exchange:* ${exchange}
*Token:* \`${symbol}\`${marketCapSection}
*📊 Volume (M15 Candles):*
• Previous: $${previous.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
• Current: $${current.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
• Change: *+${comparison.volumeChangePercentUSDT?.toFixed(2)}%* ✅

${priceEmoji} *Price Change:*
• Previous: $${previous.close?.toFixed(6)}
• Current: $${current.close?.toFixed(6)}
• Change: *${comparison.priceChangePercent >= 0 ? '+' : ''}${comparison.priceChangePercent?.toFixed(2)}%*
${oiSection}
*⚙️ Alert Conditions Met:*
✅ Volume spike: ≥${threshold}%
✅ Price change: >${this.config?.volumeSpike?.minPriceChangePercent || 1}%

🔗 [Open on Gate.io](${gatePerpsLink})

⏰ ${new Date().toLocaleString()}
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

⏰ ${new Date().toLocaleString()}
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

⏰ ${new Date().toLocaleString()}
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
