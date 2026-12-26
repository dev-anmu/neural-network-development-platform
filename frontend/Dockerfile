FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node frontend/package.json frontend/package-lock.json frontend/.npmrc ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY --chown=node:node frontend/ ./

# Development stage
FROM base AS development
EXPOSE 4200
CMD ["npm", "run", "start", "--", "--host", "0.0.0.0", "--poll", "500"]

# Build stage
FROM base AS build
ARG BASE_HREF=/
RUN npm run build -- --configuration=production --base-href="${BASE_HREF}"
ARG APP_REVISION=local
RUN printf '%s\n' "$APP_REVISION" > dist/webnet-builder-frontend/browser/assets/revision.txt

# Production stage — static SPA behind nginx on 8080
FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS production
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/webnet-builder-frontend/browser /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O - http://127.0.0.1:8080/index.html | grep -q '<app-root'
CMD ["nginx", "-g", "daemon off;"]
