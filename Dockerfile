FROM node:12 AS builder
ENV LANG=C.UTF-8 DEBIAN_FRONTEND=noninteractive
WORKDIR /app
COPY clinviro-frontend/package.json clinviro-frontend/yarn.lock /app/
RUN yarn install
COPY clinviro-frontend /app
RUN yarn build

FROM python:3.13-slim-trixie
ENV LANG=C.UTF-8 PYTHONUNBUFFERED=1
RUN apt-get update -q && \
    DEBIAN_FRONTEND=noninteractive apt-get install -qy --no-install-recommends \
      ca-certificates cron curl lego ncbi-blast+ netcat-traditional \
      nginx pandoc postgresql-client && \
    rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/* && \
    mkdir -p /etc/lego
COPY requirements.txt /tmp/
RUN pip install --no-cache-dir -r /tmp/requirements.txt && \
    rm /tmp/requirements.txt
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
