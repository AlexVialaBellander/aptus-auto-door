FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
RUN npm run build

FROM python:3.14-slim
WORKDIR /door
COPY pyproject.toml uv.lock ./
RUN --mount=from=ghcr.io/astral-sh/uv:0.9,source=/uv,target=/usr/local/bin/uv uv sync --frozen --no-dev --no-cache
COPY models ./models
COPY door ./door
COPY example ./example
COPY start ./
COPY --from=web /web/dist ./web/dist
RUN useradd --uid 1000 door && install -d -o door -m 700 data
ENV DOOR_HOST=0.0.0.0 PYTHONUNBUFFERED=1
ENTRYPOINT ["/door/start"]
