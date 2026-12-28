"""What rainy air and wet surfaces do to light.

Water in the air scatters light on its way to the eye: the farther the source, the more of it spreads into a halo and
the more of the wall behind is replaced by lit mist. Curtains of heavier rain drift through, so that haze is never
even or still. A wet window adds its own lenses: each drop shows a small, upturned, brighter picture of what is
behind it."""
import numpy as np
from PIL import Image, ImageFilter
from common import noise, fbm


def scatter(img, strength, threshold=110.0, radii=((1.5, 0.5), (5, 0.3), (16, 0.2))):
    """Halos around light sources in wet air: narrow and wide spreading added together."""
    h, w = img.shape[:2]
    bright = Image.fromarray(np.clip((img - threshold) * 1.8, 0, 255).astype(np.uint8)).resize((w // 4, h // 4), Image.BOX)
    halo = sum(np.asarray(bright.filter(ImageFilter.GaussianBlur(r)).resize((w, h), Image.BILINEAR), np.float32) * k
               for r, k in radii)
    return img + halo * strength * (1 - np.clip(img, 0, 255) / 255)


class Curtains:
    """Patches of heavier rain drifting sideways, lit grey from the sky and warm from the streets below."""

    def __init__(self, w, h, rows, seed, top=(116, 138, 152), low=(132, 124, 118)):
        """rows: (y, density) pairs saying how much air lies in front of each part of the picture."""
        self.w = w
        big = fbm(w * 2, h, 210, 70, seed, 4)
        slant = (np.arange(h) * 0.45).astype(int)[:, None]
        big = big[np.arange(h)[:, None], (np.arange(w * 2)[None, :] + slant) % (w * 2)]
        self.field = np.clip(0.55 + 1.5 * big, 0, 1.4).astype(np.float32)
        ys = np.arange(h)
        self.density = np.interp(ys, [r[0] for r in rows], [r[1] for r in rows]).astype(np.float32)[:, None]
        mix = np.clip((ys - h * 0.35) / (h * 0.3), 0, 1)[:, None, None]
        self.colour = (np.array(top, np.float32) * (1 - mix) + np.array(low, np.float32) * mix).astype(np.float32)

    def apply(self, img, t, speed=38.0):
        x = int(t * speed) % self.w
        a = np.clip(self.field[:, x:x + self.w] * self.density, 0, 0.85)[..., None]
        return img + (self.colour - img) * a


class WetGlass:
    """Drops sitting on a window pane (and a few running down it)."""

    def __init__(self, w, h, region, count, seed):
        self.w, self.h, self.region = w, h, region
        r = np.random.default_rng(seed)
        x0, x1 = region
        self.still = [(r.uniform(x0, x1), r.uniform(0, h), r.triangular(1.0, 1.4, 4.6)) for _ in range(count)]
        self.running = [(r.uniform(x0, x1), r.uniform(0, h), r.uniform(3, 5), r.uniform(40, 150)) for _ in range(11)]
        self.cache = self._lenses(self.still)

    def _lenses(self, drops):
        dst, src, gain, add = [], [], [], []
        for cx, cy, rad in drops:
            n = int(rad) + 1
            yy, xx = np.mgrid[-n:n + 1, -n:n + 1]
            d = np.hypot(xx, yy / 1.15) / rad
            inside = d <= 1
            px, py = (cx + xx[inside]).astype(int), (cy + yy[inside]).astype(int)
            ok = (px >= 0) & (px < self.w) & (py >= 0) & (py < self.h)
            sx = np.clip(cx - xx[inside] * 3.2, 0, self.w - 1).astype(int)
            sy = np.clip(cy - yy[inside] * 3.2 - rad, 0, self.h - 1).astype(int)
            dd = d[inside]
            dst.append((py * self.w + px)[ok])
            src.append((sy * self.w + sx)[ok])
            gain.append((1.16 - 0.42 * np.clip((dd - 0.62) / 0.38, 0, 1))[ok])            # dark meniscus at the rim
            add.append((38 * np.exp(-(((xx[inside] + rad * 0.3) ** 2 + (yy[inside] + rad * 0.4) ** 2) / (rad * 0.3 + 0.4) ** 2)))[ok])
        return (np.concatenate(dst), np.concatenate(src), np.concatenate(gain).astype(np.float32)[:, None],
                np.concatenate(add).astype(np.float32)[:, None])

    def apply(self, img, t):
        out = img.reshape(-1, 3).copy()
        back = img.reshape(-1, 3)
        moving = []
        for x, y, rad, speed in self.running:
            y = (y + speed * t) % self.h
            moving.append((x, y, rad))
            for k in range(1, 9):                                   # the wet trail it leaves
                moving.append((x + np.sin((y - k * 6) * 0.11), y - k * 6, max(1.0, rad * 0.34)))
        for dst, src, gain, add in (self.cache, self._lenses(moving)):
            out[dst] = back[src] * gain + add
        return out.reshape(img.shape)


