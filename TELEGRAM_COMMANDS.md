# Telegram Bot Commands - Favorite Tokens Management

## 📋 Available Commands

### 1. `/list_fav` - List All Favorite Tokens
Shows all tokens currently marked as favorites.

**Usage:**
```
/list_fav
```

**Example Response:**
```
⭐ Favorite Tokens List

Total: 4 token(s)

1. U
2. RECALL
3. ENSO
4. CUDIS

💡 Commands:
• Add token: /add TOKEN
• Remove token: /remove TOKEN

⏰ 10/20/2025, 19:30:00 (UTC+7)
```

---

### 2. `/add TOKEN` - Add Token to Favorites
Adds a token to your favorites list. The bot will check if the token exists on Binance Alpha.

**Usage:**
```
/add RVV
/add BTC
```

**Example Response (Token on Binance Alpha):**
```
✅ RVV added to favorites!

Total favorites: 5

⭐ This token is on Binance Alpha and will be marked in alerts.

💡 Use /list_fav to see all favorites.
```

**Example Response (Token NOT on Binance Alpha):**
```
⚠️ XYZ added to favorites!

Total favorites: 5

⚠️ Warning: This token is NOT on Binance Alpha.
It may not trigger alerts unless it gets listed.

💡 Use /list_fav to see all favorites.
```

---

### 3. `/remove TOKEN` - Remove Token from Favorites
Removes a token from your favorites list.

**Usage:**
```
/remove RVV
/remove BTC
```

**Example Response:**
```
✅ RVV removed from favorites!

Remaining favorites: 4

💡 Use /list_fav to see all favorites.
```

---

## 🌟 What Happens When You Add a Favorite?

### Visual Marking in Alerts
When a favorite token triggers a volume spike alert, it will be marked with a ⭐ emoji:

```
⭐ 🚀 VOLUME SPIKE ALERT! [⭐ FAVORITE]

Token: RVV/USDT
🟡 Binance Alpha Listing: 2025-01-15 10:00:00 (UTC+7)

📊 Volume (M5 Candles):
• Previous: $26,828
• Current: $33,081
• Change: +23.31% ✅

📈 Price Change:
• Previous: $0.012238
• Current: $0.01241
• Change: +1.41%
...
```

### Persistence
- Favorites are saved to `config/favorites.json`
- Automatically loaded on bot restart
- Changes take effect immediately
- Used by the monitoring system in real-time

---

## 📁 Storage Location

Favorites are stored in:
```
/home/adminpc/Code/ultimate-bot/config/favorites.json
```

**File Format:**
```json
{
  "tokens": [
    "U",
    "RECALL",
    "ENSO",
    "CUDIS"
  ],
  "lastUpdated": "2025-10-20T12:30:00.000Z"
}
```

---

## 🔒 Validation & Error Handling

### Valid Token Format
- Only letters and numbers (A-Z, 0-9)
- Automatically converted to uppercase
- Examples: `RVV`, `BTC`, `U`, `RECALL`

### Error Messages

**Invalid Format:**
```
❌ Invalid token symbol!

Token symbols should only contain letters and numbers.
Example: /add BTC or /add RVV
```

**Already in Favorites:**
```
⚠️ RVV is already in your favorites list!

Use /list_fav to see all favorites.
```

**Not in Favorites (when removing):**
```
❌ XYZ is not in your favorites list!

Use /list_fav to see all favorites.
```

---

## 🔄 How It Works

### Adding a Token:
1. User sends `/add RVV`
2. Bot validates token format
3. Bot checks if already in favorites
4. Bot checks if token exists on Binance Alpha (optional)
5. Token is added to `favorites.json`
6. Config is updated in memory
7. Confirmation message sent

### Checking Favorites During Alert:
1. Volume spike detected
2. Bot loads favorites from file
3. Checks if token is in favorites list
4. Adds ⭐ emoji to alert if it's a favorite
5. Sends enhanced Telegram message

---

## 💡 Tips

1. **Add tokens you want to track closely** - They'll be visually marked in alerts
2. **No limit on favorites** - Add as many as you want
3. **Instant effect** - Changes apply immediately without restart
4. **Persists across restarts** - Favorites are saved to disk
5. **Works with any token** - Even if not currently on Binance Alpha

---

## 🧪 Testing the Commands

### Manual Testing:
```bash
# In Telegram, send:
/list_fav
/add RVV
/add U
/list_fav
/remove U
/list_fav
```

### Expected Flow:
1. `/list_fav` → Shows current favorites (or empty list)
2. `/add RVV` → Adds RVV, shows confirmation
3. `/add U` → Adds U, shows confirmation
4. `/list_fav` → Shows RVV and U in list
5. `/remove U` → Removes U, shows confirmation
6. `/list_fav` → Shows only RVV

---

## 📝 Implementation Details

### Files Modified:
- `src/utils/telegram.js` - Added command handlers and favorite management
- `src/utils/monitor.js` - Load favorites from file during alerts
- `config/favorites.json` - Storage file (created automatically)

### Functions Added:
- `setupCommandHandlers()` - Added `/list_fav`, `/add`, `/remove` handlers
- `loadFavorites()` - Load favorites from JSON file
- `saveFavorites(tokens)` - Save favorites to JSON file
- `handleListFavorites(chatId)` - Show favorites list
- `handleAddFavorite(chatId, token)` - Add token to favorites
- `handleRemoveFavorite(chatId, token)` - Remove token from favorites

---

## 🚀 Quick Start

1. Open Telegram
2. Find your bot
3. Send `/list_fav` to see current favorites
4. Send `/add TOKEN` to add a token
5. Volume spike alerts will now mark your favorites with ⭐

**Example:**
```
/add RVV
/add U
/add RECALL
/list_fav
```

All set! Your favorite tokens will now be highlighted in alerts! ⭐
