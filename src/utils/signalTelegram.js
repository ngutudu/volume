/**
 * SIGNAL-BOT Telegram Handler
 *
 * Sends uptrend signal alerts to Telegram
 */

const TelegramBot = require('node-telegram-bot-api');
const TechnicalIndicators = require('./technicalIndicators');

class SignalTelegram {
  constructor(config, cexFilter = null) {
    this.config = config;
    this.cexFilter = cexFilter;
    this.enabled = config.telegram.enabled;

    if (this.enabled) {
      this.bot = new TelegramBot(config.telegram.botToken, { polling: false });
      this.chatId = config.telegram.chatId;
      this.timeframe = config.timeframe;
      console.log('📱 SIGNAL-BOT Telegram notifications enabled');
    } else {
      console.log('📱 SIGNAL-BOT Telegram notifications disabled');
    }
  }

  /**
   * Convert timeframe to readable format (e.g., '5m' -> 'M5', '1h' -> 'H1')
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
   * Send a message to Telegram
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
   * Send uptrend signal alert to Telegram
   */
  async sendUptrendSignal(signalData) {
    const {
      symbol,
      exchange,
      current,
      previous,
      uptrend,
      indicators,
      marketCap,
      isFavorite,
      priceChangePercent
    } = signalData;

    // Emoji based on trend strength
    const trendEmoji = uptrend.strength === 'STRONG' ? '🚀🚀🚀' : '📈📈';
    const favoriteTag = isFavorite ? ' *[⭐ FAVORITE]*' : '';

    // Price change emoji
    const priceEmoji = priceChangePercent > 0 ? '📈' : '📉';

    // Generate trading links
    const gateSymbol = symbol.replace('/', '_');
    const gateSpotLink = `https://www.gate.io/trade/${gateSymbol}`;
    const gatePerpsLink = `https://www.gate.io/futures/USDT/${gateSymbol}`;

    const kucoinSymbol = symbol.replace('/', '-');
    const kucoinSpotLink = `https://www.kucoin.com/trade/${kucoinSymbol}`;

    // Market cap section
    let marketCapSection = '';
    if (marketCap) {
      const marketCapBillions = marketCap / 1_000_000_000;
      marketCapSection = `
💰 *Market Cap:*
• $${marketCapBillions.toFixed(2)}B
`;
    }

    // Technical Analysis Section
    let technicalSection = `
📊 *Technical Analysis (${this.getTimeframeLabel(this.timeframe)}):*
• *Trend:* ${TechnicalIndicators.getTrendEmoji(uptrend)} ${uptrend.strength} UPTREND
• *Confidence:* ${uptrend.confidence}%
`;

    // Add key indicators
    if (indicators) {
      if (indicators.rsi !== null && indicators.rsi !== undefined) {
        const rsiEmoji = indicators.rsi > 70 ? '🔥' : indicators.rsi > 60 ? '💪' : '✅';
        technicalSection += `• *RSI(14):* ${rsiEmoji} ${indicators.rsi.toFixed(2)}`;

        if (indicators.rsi > 70) {
          technicalSection += ' (Overbought - Use caution)';
        } else if (indicators.rsi >= 60) {
          technicalSection += ' (Strong momentum)';
        } else {
          technicalSection += ' (Healthy)';
        }
        technicalSection += '\n';
      }

      // EMA analysis
      if (indicators.ema9 !== null && current?.close) {
        const priceVsEma9 = ((current.close - indicators.ema9) / indicators.ema9 * 100);
        const emaEmoji = priceVsEma9 > 5 ? '🔥' : priceVsEma9 > 0 ? '✅' : '❌';
        technicalSection += `• *Price vs EMA9:* ${emaEmoji} ${priceVsEma9 > 0 ? '+' : ''}${priceVsEma9.toFixed(2)}%\n`;
      }

      if (indicators.ema21 !== null && current?.close) {
        const priceVsEma21 = ((current.close - indicators.ema21) / indicators.ema21 * 100);
        const emaEmoji = priceVsEma21 > 5 ? '🔥' : priceVsEma21 > 0 ? '✅' : '❌';
        technicalSection += `• *Price vs EMA21:* ${emaEmoji} ${priceVsEma21 > 0 ? '+' : ''}${priceVsEma21.toFixed(2)}%\n`;
      }

      // MACD
      if (indicators.macd && indicators.macd.histogram !== null) {
        const macdEmoji = indicators.macd.histogram > 0 ? '🟢' : '🔴';
        const macdTrend = indicators.macd.isRising ? '📈 Rising' : '📉 Falling';
        technicalSection += `• *MACD:* ${macdEmoji} ${indicators.macd.histogram > 0 ? 'Bullish' : 'Bearish'} (${macdTrend})\n`;
      }
    }

    // Signal breakdown
    technicalSection += `\n🎯 *Signal Quality:*\n`;
    const signals = uptrend.signals;
    const signalCount = Object.values(signals).filter(v => v === true).length;
    const totalSignals = Object.keys(signals).length;
    technicalSection += `• Signals Passed: ${signalCount}/${totalSignals}\n`;

    // Key signals
    if (signals.emaAlignment) technicalSection += `• ✅ EMA Aligned (9>21>50)\n`;
    if (signals.priceAboveEMA9) technicalSection += `• ✅ Price above EMA9\n`;
    if (signals.rsiBullish) technicalSection += `• ✅ RSI in bullish zone\n`;
    if (signals.macdBullish) technicalSection += `• ✅ MACD bullish\n`;

    // Links section
    const linksSection = `
🔗 *Trading Links:*
• Gate: [Spot](${gateSpotLink}) | [Futures](${gatePerpsLink})
• Kucoin: [Spot](${kucoinSpotLink})`;

    const message = `
${trendEmoji} *UPTREND SIGNAL DETECTED!*${favoriteTag}

*Token:* \`${symbol}\`
*Exchange:* ${exchange}

${priceEmoji} *Price:*
• Current: $${current.close?.toFixed(6)}
• Previous: $${previous.close?.toFixed(6)}
• Change: *${priceChangePercent >= 0 ? '+' : ''}${priceChangePercent?.toFixed(2)}%*
${marketCapSection}${technicalSection}
${linksSection}

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)

_🎯 SIGNAL-BOT: Pure technical analysis signals_
    `.trim();

    return await this.sendMessage(message);
  }

  /**
   * Send error notification
   */
  async sendError(errorMessage) {
    const message = `
⚠️ *SIGNAL-BOT ERROR*

\`\`\`
${errorMessage}
\`\`\`

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
    `.trim();

    return await this.sendMessage(message);
  }

  /**
   * Send bot status update
   */
  async sendStatus(status) {
    const message = `
ℹ️ *SIGNAL-BOT STATUS*

${status}

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
    `.trim();

    return await this.sendMessage(message);
  }

  /**
   * Send bot startup notification
   */
  async sendStartup(config) {
    const message = `
🚀 *SIGNAL-BOT STARTED*

*Configuration:*
• Timeframe: ${this.getTimeframeLabel(config.timeframe)}
• Min Confidence: ${config.uptrendDetection.minConfidence}%
• Update Interval: ${config.updateInterval / 1000}s
• Cooldown: ${config.alertCooldown / 1000 / 60} minutes
• Tokens: ${config.tokens.length}

*Monitoring for:*
• STRONG uptrend signals (≥70% confidence)
• RSI in bullish range (50-70)
• MACD bullish signals
• Price above key EMAs

⏰ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour12: false })} (UTC+7)
    `.trim();

    return await this.sendMessage(message);
  }
}

module.exports = SignalTelegram;
