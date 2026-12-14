# RepoPractise hosted: the web app.
# Works with both sandboxes:
#   SANDBOX=docker  (VPS) the app starts a fresh runner container per test run
#   SANDBOX=uidpool (Railway/Render) tests run inside this container as throwaway users
FROM node:22-bookworm-slim AS node
FROM docker:cli AS dockercli

FROM python:3.12-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
RUN pip install --no-cache-dir "pytest>=8,<10" "django>=5.0,<6" "flask>=3,<4" \
        "psycopg[binary]>=3.2,<4" "psycopg-pool>=3.2,<4" && rm -rf /root/.cache
WORKDIR /app
COPY app ./app
COPY challenges ./challenges
COPY serve.py admin.py ./
RUN chmod 700 /app/app/vault && chmod 600 /app/app/vault/*.vault
ENV DATA_DIR=/data PORT=8000 PYTHONUNBUFFERED=1
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request,os;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8000')+'/healthz',timeout=4)"
CMD ["python", "serve.py"]
