const TelegramBot = require('node-telegram-bot-api');

const token = '8250454845:AAGupD-Ch4MVxcegFUco8_aFEHWKShs7ll8';
const bot = new TelegramBot(token, { polling: true });

console.log('Bot is running! Send any message to your bot on Telegram...');
console.log('Waiting for messages...\n');

bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  const userName = msg.from.username || msg.from.first_name;

  console.log('═'.repeat(60));
  console.log('✅ FOUND YOUR CHAT ID!');
  console.log('═'.repeat(60));
  console.log(`User: ${userName}`);
  console.log(`Chat ID: ${chatId}`);
  console.log(`Chat Type: ${msg.chat.type}`);
  console.log('═'.repeat(60));
  console.log('\nCopy this to your .env file:');
  console.log(`TELEGRAM_CHAT_ID=${chatId}`);
  console.log('═'.repeat(60));

  bot.sendMessage(chatId, `✅ Your Chat ID is: ${chatId}\n\nYou can now use this bot!`);

  // Stop after first message
  setTimeout(() => {
    console.log('\nStopping bot...');
    bot.stopPolling();
    process.exit(0);
  }, 2000);
});

// Handle errors
bot.on('polling_error', (error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
