FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

RUN mkdir -p /app/content
VOLUME ["/app/content"]

EXPOSE 3002

CMD ["node", "src/index.js"]
