# Dharti Agri Rentals API - production image (uv + FastAPI).
# Build:  docker build -t dharti-api ./backend
# Run:    docker run --env-file backend/.env -p 8000:8000 dharti-api

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1

# Dependencies first for layer caching (lockfile is the source of truth).
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

# Application code only - .dockerignore keeps secrets/venv/uploads out.
COPY app ./app
COPY alembic.ini ./
COPY migrations ./migrations
COPY README.md ./

ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8000

# Render injects $PORT; local runs default to 8000. No HEALTHCHECK directive
# on purpose: the port is dynamic, and Render performs its own HTTP health
# check against /health (configured in the dashboard).
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
