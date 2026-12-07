FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --include=dev
COPY . .
EXPOSE 3000
VOLUME ["/data"]
ENV DATABASE_PATH=/data/spartan-app.db
CMD ["npm", "start"]
