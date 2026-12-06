FROM node:22-slim
WORKDIR /app
COPY package.json server.mjs numbers.json ./
COPY tools ./tools
COPY proof ./proof
COPY web ./web
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
CMD ["node", "server.mjs"]
