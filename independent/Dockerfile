FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node . /app/independent
RUN mkdir -p /data && chown node:node /data
USER node
ENV NEXORA_HOST=0.0.0.0 NEXORA_DB=/data/nexora-demo.sqlite PORT=8080
EXPOSE 8080
CMD ["node","independent/server.mjs"]
