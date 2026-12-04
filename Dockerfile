# Packaged live demo: the Leash web console (static) served by nginx.
# docker build -t leash-web --build-arg VITE_CHAIN_ID=44005 . && docker run -p 8080:80 leash-web
FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_CHAIN_ID=44005
ENV VITE_CHAIN_ID=$VITE_CHAIN_ID
COPY package.json package-lock.json ./
COPY agent/package.json agent/
COPY web/package.json web/
RUN npm ci
COPY shared shared
COPY deployments deployments
COPY web web
RUN npm -w web run build

FROM nginx:1.27-alpine
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
