FROM public.ecr.aws/lambda/python:3.12 AS build
RUN dnf install -y git gcc gcc-c++ make libgomp && dnf clean all
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --target /opt/python -r /tmp/requirements.txt \
    && pip install --no-cache-dir --target /opt/python --no-deps 'chatterbox-tts @ git+https://github.com/resemble-ai/chatterbox.git@ab55923c27757c90cfcc407baa57dc25a7d25217' \
    && PYTHONPATH=/opt/python pip check
RUN PYTHONPATH=/opt/python python -c 'from huggingface_hub import snapshot_download; snapshot_download(repo_id="ResembleAI/chatterbox-nano", revision="71ccd1d0081b430592cea481f4307e764e07bc64", local_dir="/opt/nano-model", allow_patterns=["*.json", "merges.txt", "t3_nano_v1.safetensors", "s3gen_meanflow.safetensors", "ve.safetensors", "LICENSE*"])' \
    && rm -rf /opt/nano-model/.cache

FROM public.ecr.aws/lambda/python:3.12
RUN dnf install -y libgomp && dnf clean all
COPY --from=build /opt/python /opt/python
COPY --from=build /opt/nano-model /opt/nano-model
ENV PYTHONPATH=/opt/python \
    HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 \
    NUMBA_CACHE_DIR=/tmp/numba XDG_CACHE_HOME=/tmp \
    OMP_WAIT_POLICY=PASSIVE OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
COPY handler.py ${LAMBDA_TASK_ROOT}
CMD ["handler.handler"]
