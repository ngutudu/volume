# Use Node.js LTS version
FROM node:18-alpine

# Create app directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy app source
COPY . .

# Expose port (not really needed for Telegram bot, but good practice)
EXPOSE 3000

# Start the bot
CMD ["npm", "start"]
