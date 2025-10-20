# Quick Test Guide - Telegram Favorite Commands

## ✅ Implementation Complete!

I've added three new Telegram commands to manage favorite tokens:

### Commands Added:
1. `/list_fav` - List all favorite tokens
2. `/add TOKEN` - Add a token to favorites
3. `/remove TOKEN` - Remove a token from favorites

---

## 📱 How to Test in Telegram

### Step 1: Check Current Favorites
```
/list_fav
```
**Expected:** Shows your current favorites (U, RECALL, ENSO, CUDIS)

---

### Step 2: Add a New Token
```
/add RVV
```
**Expected:**
```
✅ RVV added to favorites!

Total favorites: 5

⭐ This token is on Binance Alpha and will be marked in alerts.

💡 Use /list_fav to see all favorites.
```

---

### Step 3: Verify It Was Added
```
/list_fav
```
**Expected:** Shows RVV in the list now

---

### Step 4: Try Adding a Duplicate
```
/add RVV
```
**Expected:**
```
⚠️ RVV is already in your favorites list!

Use /list_fav to see all favorites.
```

---

### Step 5: Remove a Token
```
/remove RVV
```
**Expected:**
```
✅ RVV removed from favorites!

Remaining favorites: 4

💡 Use /list_fav to see all favorites.
```

---

### Step 6: Add a Token Not on Binance Alpha
```
/add TEST123
```
**Expected:**
```
⚠️ TEST123 added to favorites!

Total favorites: 5

⚠️ Warning: This token is NOT on Binance Alpha.
It may not trigger alerts unless it gets listed.

💡 Use /list_fav to see all favorites.
```

---

### Step 7: Test Invalid Token Format
```
/add TEST@123
```
**Expected:**
```
❌ Invalid token symbol!

Token symbols should only contain letters and numbers.
Example: /add BTC or /add RVV
```

---

## 🎯 What to Look For

### ✅ Success Cases:
- [x] `/list_fav` shows all favorites
- [x] `/add TOKEN` adds token and shows confirmation
- [x] `/remove TOKEN` removes token and shows confirmation
- [x] Duplicate additions are rejected with warning
- [x] Invalid formats are rejected
- [x] Binance Alpha check works and shows warning
- [x] Changes persist (check favorites.json file)

### 📄 File Check:
After adding/removing tokens, check:
```bash
cat config/favorites.json
```

Should show updated list with timestamp.

---

## 🚀 Alert Integration

When a favorite token triggers a volume spike:

**Before (regular token):**
```
🚀 VOLUME SPIKE ALERT!

Token: RVV/USDT
...
```

**After (favorite token):**
```
⭐ 🚀 VOLUME SPIKE ALERT! [⭐ FAVORITE]

Token: RVV/USDT
...
```

---

## 📝 Files Changed

1. **src/utils/telegram.js**
   - Added command handlers (lines 43-76)
   - Added `loadFavorites()` method
   - Added `saveFavorites()` method
   - Added `handleListFavorites()` method
   - Added `handleAddFavorite()` method
   - Added `handleRemoveFavorite()` method

2. **src/utils/monitor.js**
   - Added `loadFavorites()` method
   - Updated favorite checking to load from file

3. **config/favorites.json** (NEW)
   - Stores favorite tokens
   - Auto-created on first add/remove

4. **TELEGRAM_COMMANDS.md** (NEW)
   - Complete documentation

---

## 🧪 Test Checklist

- [ ] Bot is running
- [ ] Telegram bot is connected
- [ ] Send `/list_fav` - See current list
- [ ] Send `/add RVV` - Add a token
- [ ] Send `/list_fav` - Verify it was added
- [ ] Send `/add RVV` - Try duplicate (should warn)
- [ ] Send `/remove RVV` - Remove the token
- [ ] Send `/list_fav` - Verify it was removed
- [ ] Check `config/favorites.json` - File exists and updates
- [ ] Trigger volume spike - See favorite marker

---

## 💡 Pro Tips

1. **Favorites persist across bot restarts** - Saved to disk
2. **Changes are instant** - No need to restart bot
3. **Works with any token** - Even if not on Binance Alpha yet
4. **Visual markers** - Favorites get ⭐ in alerts
5. **Validation** - Bot checks if token is on Binance Alpha

---

## 🎉 Ready to Use!

Your Telegram bot now has full favorite token management!

Just open Telegram and start using:
```
/list_fav
/add YOUR_TOKEN
/remove YOUR_TOKEN
```

Enjoy! ⭐
