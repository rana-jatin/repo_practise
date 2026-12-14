# Sandbox image: only the tools needed to run the challenge tests.
# It holds no app code, no answers and no data. Each test run gets a fresh
# container from this image with no network (see app/sandbox.py).
FROM node:22-bookworm-slim AS node

FROM python:3.12-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN pip install --no-cache-dir "pytest>=8,<10" "django>=5.0,<6" "flask>=3,<4" \
 && rm -rf /root/.cache \
 && node --version && python -c "import pytest, django, flask"
USER 65534:65534
WORKDIR /work
