# Python with Pillow and numpy: labels and scores pictures (tools/label.py, tools/measure/score.py), joins films (tools/ci/film.py).
# It also still re-renders the 2D first-10s film (archive/render_first10s.py), which it was made for.
# Build from repo root: docker build -f sandbox/pil/Dockerfile -t ember3d-pil .
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY sandbox/pil/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY archive/render_first10s.py /app/render_first10s.py
WORKDIR /restore/pil
CMD ["python3", "/app/render_first10s.py", "--mp4", "/restore/pil/recreated_first10s.restored.mp4"]
