# VeriLoop: web app + EDA tools in one image.   docker build -t veriloop . && docker run --env-file .env -p 8000:8000 veriloop
FROM node:20-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends iverilog yosys verilator build-essential \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml ./
RUN pip install --no-cache-dir fastapi "uvicorn[standard]" openai cocotb python-dotenv pydantic
COPY backend ./backend
COPY eval ./eval
COPY --from=ui /ui/dist ./frontend/dist
ENV VERILOOP_DB=/data/veriloop.db VERILOOP_RUNS=/data/runs
VOLUME /data
EXPOSE 8000
CMD ["uvicorn", "backend.api:app", "--host", "0.0.0.0", "--port", "8000"]
