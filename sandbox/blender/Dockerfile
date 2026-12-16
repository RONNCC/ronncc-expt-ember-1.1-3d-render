# Headless Blender that imports a .glb, renders one frame through a named camera
# and prints scene stats. Debian trixie ships Blender 4.3 natively for arm64 and
# amd64 (blender.org Linux builds are x86_64 only, which would need emulation).
#
#   docker build -t ember3d-blender sandbox/blender
#   docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-blender \
#     /restore/gltf/world3d/S03.glb Camera_S03 <frame> /restore/blender/S03_f<frame>.png
FROM debian:trixie-slim

# xvfb + mesa: EEVEE/Workbench need an OpenGL context; llvmpipe provides it on CPU.
# ffmpeg: SSIM comparison against film frames (--entrypoint ffmpeg).
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      blender python3-numpy xvfb libgl1-mesa-dri libegl1 ffmpeg curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY import_render.py /opt/import_render.py

ENV ENGINE=BLENDER_EEVEE_NEXT
# Plain Xvfb, not xvfb-run: xvfb-run waits forever for Xvfb's SIGUSR1 when it is PID 1.
ENV DISPLAY=:99
ENTRYPOINT ["sh", "-c", "Xvfb :99 -screen 0 1280x720x24 -nolisten tcp & \
  while [ ! -e /tmp/.X11-unix/X99 ]; do sleep 0.1; done; \
  exec blender -b --factory-startup --python-exit-code 1 -P /opt/import_render.py -- \"$@\"", "sh"]
