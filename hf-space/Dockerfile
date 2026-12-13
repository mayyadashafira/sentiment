FROM python:3.11-slim
# Hugging Face Spaces menjalankan kontainer sebagai pengguna UID 1000
RUN useradd -m -u 1000 user
ENV PYTHONUNBUFFERED=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2
WORKDIR /home/user/app
# PyTorch versi CPU (jauh lebih kecil daripada build CUDA bawaan PyPI)
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=user . .
USER user
EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860", "--no-access-log"]
