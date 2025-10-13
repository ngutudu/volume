# Ultimate Volume Tracker Bot

A trading bot that tracks M15 (15-minute) volume for cryptocurrency tokens on Gate.io exchange using JavaScript/Node.js.

## Features

- 📊 Real-time M15 volume tracking for multiple tokens
- 🔔 Volume threshold alerts
- 📝 Comprehensive logging system
- ⚡ Event-driven architecture
- 🔄 Automatic error handling and recovery
- 📈 Volume history tracking

## Project Structure

```
ultimate-bot/
├── config/
│   └── config.js          # Configuration settings
├── src/
│   ├── exchanges/
│   │   └── gate.js        # Gate.io exchange tracker
│   └── utils/
│       ├── volumeAggregator.js  # Volume data aggregation
│       ├── monitor.js     # Volume monitoring logic
│       └── logger.js      # Logging system
├── logs/                  # Log files (auto-generated)
├── index.js              # Main bot entry point
├── .env.example          # Environment variables template
└── package.json          # Project dependencies
```

## Installation

1. **Clone or navigate to the project directory:**
   ```bash
   cd /home/adminpc/Code/ultimate-bot
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```

   Edit `.env` file (optional - only needed for private API endpoints):
   ```env
   GATE_API_KEY=your_gate_api_key
   GATE_API_SECRET=your_gate_api_secret
   ```

4. **Configure tokens to track:**

   Edit `config/config.js` and add tokens to the `tokens` array:
   ```javascript
   tokens: [
     'BTC/USDT',
     'ETH/USDT',
     'SOL/USDT',
     // Add more tokens here
   ]
   ```

## Usage

**Start the bot:**
```bash
node index.js
```

**Stop the bot:**
Press `Ctrl+C` to gracefully shutdown

## Configuration

Edit [config/config.js](config/config.js) to customize:

- **Tracked tokens:** Add/remove tokens from the `tokens` array
- **Update interval:** Change `updateInterval` (default: 15000ms = 15 seconds)
- **Log level:** Set `logLevel` to `'error'`, `'warn'`, `'info'`, or `'debug'`
- **Volume alerts:** Add volume thresholds in `volumeThresholds` object

Example configuration:
```javascript
tokens: [
  'BTC/USDT',
  'ETH/USDT',
],

updateInterval: 60000, // Check every 15 seconds
logLevel: 'info',

volumeThresholds: {
  'BTC/USDT': 10000,  // Alert if volume > 10,000 USDT
  'ETH/USDT': 5000,   // Alert if volume > 5,000 USDT
}
```

## Output

The bot displays:
- Exchange status
- Real-time volume data for tracked tokens
- Volume alerts when thresholds are exceeded
- All data is logged to files in the `logs/` directory

Example output:
```
Gate.io | BTC/USDT | Volume: 125.50 | USDT: 5,250,000.00 | Price: 41,832.50
Gate.io | ETH/USDT | Volume: 2,450.30 | USDT: 6,125,750.00 | Price: 2,500.00
```

## API Documentation

### Exchange Tracker Methods

- `getM15Volume(symbol)` - Get M15 volume for a specific token
- `getMultipleVolumes(symbols)` - Get volumes for multiple tokens
- `checkStatus()` - Check if exchange is operational

### Volume Aggregator Methods

- `getVolumeFromAllExchanges(symbol)` - Get volume from all exchanges
- `getAggregatedVolume(symbol)` - Get combined volume data
- `getMultipleTokenVolumes(symbols)` - Get volumes for multiple tokens

### Monitor Events

- `volumeUpdate` - Emitted on each volume update
- `volumeAlert` - Emitted when volume exceeds threshold
- `error` - Emitted on errors

## Logs

Logs are automatically saved to the `logs/` directory with daily rotation:
- Format: `YYYY-MM-DD.log`
- Contains JSON formatted entries with timestamps

## Adding More Exchanges

To add Binance or Bybit support:

1. Create new tracker files in `src/exchanges/`:
   - `src/exchanges/binance.js`
   - `src/exchanges/bybit.js`

2. Update [index.js](index.js) to initialize additional trackers:
   ```javascript
   const binanceTracker = new BinanceTracker(config.exchanges.binance);
   aggregator.addTracker(binanceTracker);
   ```

## Troubleshooting

**No data returned:**
- Check if the token symbol is correct (format: `BASE/QUOTE`, e.g., `BTC/USDT`)
- Verify the token is listed on Gate.io
- Check network connection

**API errors:**
- Ensure API keys are correct (if using private endpoints)
- Check rate limits
- Verify exchange status

## License

ISC

## Support

For issues or questions, please check the logs in the `logs/` directory for detailed error information.
