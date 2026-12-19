# PLAY — образ для деплою (Render, Railway, Fly.io, VPS)
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
# БД SQLite створюється в /app/data (змонтуйте том, щоб дані не зникали при перезапуску)
CMD ["npm", "start"]
