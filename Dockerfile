# Runs Murphy the same way on any machine:
#   docker build -t murphy .
#   docker run --rm murphy --missions 1000
FROM python:3.13-slim
WORKDIR /app
COPY src src
ENV PYTHONPATH=src PYTHONUNBUFFERED=1
USER nobody
ENTRYPOINT ["python", "-m", "murphy.engine.murphy"]
