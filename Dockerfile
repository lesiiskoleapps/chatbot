FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY server/package*.json server/
COPY client/package*.json client/
RUN npm --prefix server install --omit=dev && npm --prefix client install
COPY . .
RUN npm --prefix client run build
ENV PORT=5000
EXPOSE 5000
CMD ["node", "server/src/local.js"]
