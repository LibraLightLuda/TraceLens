FROM node:24-bookworm-slim AS build
WORKDIR /service
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run models && npm test && npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
WORKDIR /service
ENV NODE_ENV=production HOST=0.0.0.0 PORT=47183
COPY --from=build /service/node_modules node_modules
COPY --from=build /service/dist dist
COPY server.mjs providers.mjs package.json ./
COPY src/format.js src/format.js
USER node
EXPOSE 47183
HEALTHCHECK CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.mjs"]
