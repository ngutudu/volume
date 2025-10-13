const fs = require('fs');
const path = require('path');

class Logger {
  constructor(logLevel = 'info') {
    this.logLevel = logLevel;
    this.levels = {
      error: 0,
      warn: 1,
      info: 2,
      debug: 3
    };
    this.logsDir = path.join(__dirname, '../../logs');
    this.ensureLogsDirectory();
  }

  ensureLogsDirectory() {
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }
  }

  shouldLog(level) {
    return this.levels[level] <= this.levels[this.logLevel];
  }

  formatMessage(level, message, data) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...(data && { data })
    };
    return JSON.stringify(logEntry);
  }

  writeToFile(level, message) {
    const filename = `${new Date().toISOString().split('T')[0]}.log`;
    const filepath = path.join(this.logsDir, filename);
    fs.appendFileSync(filepath, message + '\n');
  }

  log(level, message, data) {
    if (!this.shouldLog(level)) return;

    const formattedMessage = this.formatMessage(level, message, data);
    const consoleMessage = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`;

    // Console output with colors
    switch (level) {
      case 'error':
        console.error('\x1b[31m%s\x1b[0m', consoleMessage, data || '');
        break;
      case 'warn':
        console.warn('\x1b[33m%s\x1b[0m', consoleMessage, data || '');
        break;
      case 'info':
        console.log('\x1b[36m%s\x1b[0m', consoleMessage, data || '');
        break;
      case 'debug':
        console.log('\x1b[90m%s\x1b[0m', consoleMessage, data || '');
        break;
    }

    // Write to file
    this.writeToFile(level, formattedMessage);
  }

  error(message, data) {
    this.log('error', message, data);
  }

  warn(message, data) {
    this.log('warn', message, data);
  }

  info(message, data) {
    this.log('info', message, data);
  }

  debug(message, data) {
    this.log('debug', message, data);
  }

  /**
   * Log volume data in a formatted way
   */
  logVolume(volumeData) {
    if (volumeData.error) {
      this.warn(`Volume fetch failed: ${volumeData.symbol} on ${volumeData.exchange}`, {
        error: volumeData.error
      });
      return;
    }

    // Handle new data structure with current/previous
    if (volumeData.current && volumeData.comparison) {
      const changeIndicator = volumeData.comparison.isIncreasing ? '↑' : '↓';
      const changeColor = volumeData.comparison.isIncreasing ? '\x1b[32m' : '\x1b[31m';
      const resetColor = '\x1b[0m';

      // Format numbers with proper commas
      const currentVol = volumeData.current.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00';
      const previousVol = volumeData.previous.volumeUSDT?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00';
      const changePercent = volumeData.comparison.volumeChangePercentUSDT?.toFixed(2) || '0.00';
      const price = volumeData.current.close?.toFixed(4) || '0.00';

      // Format timestamps
      const currentTime = new Date(volumeData.current.timestamp).toLocaleTimeString();
      const previousTime = new Date(volumeData.previous.timestamp).toLocaleTimeString();

      const message = [
        `\n${'─'.repeat(80)}`,
        `${volumeData.exchange} | ${volumeData.symbol}`,
        `  Previous M15 [${previousTime}]: $${previousVol} USDT`,
        `  Current M15  [${currentTime}]: $${currentVol} USDT`,
        `  Change: ${changeColor}${changeIndicator} ${changePercent}%${resetColor} | Price: $${price}`,
        `${'─'.repeat(80)}`
      ].join('\n');

      console.log(message);

      // Log to file
      this.info(`${volumeData.exchange} | ${volumeData.symbol} | Prev: $${previousVol} | Curr: $${currentVol} | Change: ${changePercent}% | Price: $${price}`);
    } else {
      // Fallback for old data structure
      const message = `${volumeData.exchange} | ${volumeData.symbol} | Volume: ${volumeData.volume?.toFixed(2)} | USDT: ${volumeData.volumeUSDT?.toFixed(2)} | Price: ${volumeData.close?.toFixed(2)}`;
      this.info(message);
    }
  }
}

module.exports = Logger;
