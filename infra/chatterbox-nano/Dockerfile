FROM python:3.11-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends git build-essential libgomp1 \
    && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/nano-env
ENV PATH="/opt/nano-env/bin:$PATH"
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
    torch==2.6.0 torchaudio==2.6.0
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt \
    && pip install --no-cache-dir --no-deps 'chatterbox-tts @ git+https://github.com/resemble-ai/chatterbox.git@ab55923c27757c90cfcc407baa57dc25a7d25217' \
    && pip check
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download(repo_id="ResembleAI/chatterbox-nano", revision="71ccd1d0081b430592cea481f4307e764e07bc64", local_dir="/opt/nano-model", allow_patterns=["*.json", "merges.txt", "t3_nano_v1.safetensors", "s3gen_meanflow.safetensors", "ve.safetensors", "LICENSE*"])' \
    && rm -rf /opt/nano-model/.cache

FROM python:3.11-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /opt/nano-env /opt/nano-env
COPY --from=build /opt/nano-model /opt/nano-model
ENV PATH="/opt/nano-env/bin:$PATH" \
    HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 \
    NUMBA_CACHE_DIR=/tmp/numba XDG_CACHE_HOME=/tmp \
    OMP_WAIT_POLICY=PASSIVE OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
WORKDIR /var/task
COPY handler.py .
ENTRYPOINT ["python", "-m", "awslambdaric"]
CMD ["handler.handler"]
