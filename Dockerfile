FROM node:22 AS builder
ENV LANG=C.UTF-8 DEBIAN_FRONTEND=noninteractive
WORKDIR /app
COPY clinviro-frontend/package.json clinviro-frontend/package-lock.json /app/
COPY clinviro-frontend/vendor /app/vendor
RUN npm ci
COPY clinviro-frontend /app
RUN npm run build

FROM python:3.13-slim-trixie AS pybuilder
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy
RUN pip install --no-cache-dir uv==0.13.15
WORKDIR /build
COPY pyproject.toml uv.lock /build/
RUN uv sync --frozen --no-dev --no-cache --compile-bytecode

FROM python:3.13-slim-trixie
ENV LANG=C.UTF-8 PYTHONUNBUFFERED=1 PATH=/opt/venv/bin:$PATH
RUN apt-get update -q && \
    DEBIAN_FRONTEND=noninteractive apt-get install -qy --no-install-recommends \
      ca-certificates cron curl lego ncbi-blast+ netcat-traditional \
      nginx pandoc postgresql-client && \
    rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/* && \
    mkdir -p /etc/lego
COPY --from=pybuilder /opt/venv /opt/venv
WORKDIR /app
VOLUME /etc/lego
COPY dockerfiles/* /app/
RUN crontab /app/crontab && mkdir -p /app/logs
COPY clinviro /app/clinviro
COPY --from=builder /app/build /app/html
ENV FLASK_APP=/app/clinviro/__init__.py \
    DATABASE_URI=postgresql+psycopg2://postgres@db/postgres \
    ELASTICSEARCH_HOST=es:9200 \
    DEPOT_STORAGE_PATH=/app/depotdata
ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["prod"]
