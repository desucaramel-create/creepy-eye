# ============================================================
#  Program : Eye - Crimson
#  A creepy ASCII eye that follows your mouse.
#  Language: Python (tkinter, no paid libraries needed)
# ============================================================

import math
import random
import time
import tkinter as tk

# ---------- settings ----------
COLS        = 76          # width of the eye, in characters
ROWS        = 30          # height of the eye, in characters
BG          = "#030304"   # black background
CRIMSON     = "#e8102e"   # iris red
CRIMSON_HI  = "#ff2438"
SCLERA      = "#cfcdbd"   # pale eye white
TEAL        = "#19d3c5"   # teal tint on the iris edge
                          # in STARE and OVERDRIVE
PUPIL_MIN   = 0.13        # smallest pupil (OVERDRIVE)
PUPIL_MAX   = 0.31        # largest pupil (STALK, calm)

DENSITY = " .:-=+*#%@"    # dark -> bright characters


def hash_noise(x, y):
    """Stable pseudo-random value per cell, so the eye
    texture does not flicker every frame."""
    n = math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return n - math.floor(n)


class CrimsonEye:
    def __init__(self, root):
        root.title("Eye - Crimson")
        root.configure(bg=BG)

        self.mx, self.my = 0.0, 0.0      # mouse, -1..1
        self.px, self.py = 0, 0          # mouse, in pixels
        self.sx, self.sy = 0.0, 0.0      # smoothed gaze
        self.speed = 0.0
        self.last_t = time.time()
        self.last_move = time.time()
        self.last_log = 0.0
        self.pupil = 0.31                # STALK starts large
        self.state = "STALK"
        self.blink_at = time.time() + 3
        self.blink_t = 0.0

        self.view = tk.Text(root, width=COLS, height=ROWS,
                            bg=BG, fg=SCLERA, bd=0,
                            font=("Consolas", 11, "bold"))
        self.view.pack()
        for tag, colour in [("s1", "#8f8d80"), ("s2", SCLERA),
                            ("i1", CRIMSON_HI), ("i2", CRIMSON),
                            ("i3", "#6d0211"), ("teal", TEAL),
                            ("lid", "#3d3d44"), ("hi", "#ffffff")]:
            self.view.tag_config(tag, foreground=colour)

        self.log = tk.Text(root, height=7, bg="#0e0e11",
                           fg="#b9b6aa", bd=0,
                           font=("Consolas", 9))
        self.log.pack(fill="x")

        root.bind("<Motion>", self.on_mouse)
        self.tick()

    def on_mouse(self, event):
        w = max(root.winfo_width(), 1)
        h = max(root.winfo_height(), 1)
        self.px, self.py = event.x, event.y   # pixels, for the log
        nx = (event.x / w) * 2 - 1
        ny = (event.y / h) * 2 - 1
        # speed from the RAW mouse: distance per second,
        # before any smoothing, so fast sweeps register
        now = time.time()
        dt = max(now - self.last_t, 0.001)
        dist = math.hypot(nx - self.mx, ny - self.my)
        self.speed = dist / dt
        self.last_t = now
        self.mx, self.my = nx, ny
        self.last_move = time.time()

    def update_state(self):
        idle = time.time() - self.last_move
        centred = math.hypot(self.mx, self.my) < 0.25
        if self.speed > 3:
            self.state = "OVERDRIVE"
            target_pupil = 0.13          # smallest pupil
        elif idle > 2 and centred:
            self.state = "STARE"
            target_pupil = 0.14
        else:
            self.state = "STALK"
            target_pupil = PUPIL_MAX     # 0.31, largest pupil
        # pupil eases toward its target size
        self.pupil += (target_pupil - self.pupil) * 0.15

    def lid_open(self, now):
        # base opening per state: OVERDRIVE droops the most
        # (half-closed), STARE is slightly narrowed,
        # STALK is wide open
        if self.state == "OVERDRIVE":
            base = 0.48
        elif self.state == "STARE":
            base = 0.85
        else:
            base = 1.0
        if now > self.blink_at:
            self.blink_t += 0.25
            if self.blink_t >= 2:
                self.blink_t = 0
                self.blink_at = now + random.uniform(2.4, 5.2)
        if 0 < self.blink_t < 2:
            return (0.08 + 0.92 * abs(self.blink_t - 1)) * base
        return base

    def render(self, now):
        self.update_state()
        lid = self.lid_open(now)
        cx, cy = COLS / 2, ROWS / 2
        gx = cx + self.sx * COLS * 0.18   # iris centre
        gy = cy + self.sy * ROWS * 0.28

        self.view.delete("1.0", "end")
        for y in range(ROWS):
            for x in range(COLS):
                nx = (x - cx) / (COLS * 0.46)
                ny = (y - cy) / (ROWS * 0.48)
                y_limit = max(0.0, 1 - abs(nx) ** 2.2) ** 0.55
                if abs(ny) >= y_limit * lid or abs(nx) >= 1:
                    self.view.insert("end", " ")
                    continue
                # iris distance (y stretched: chars are tall)
                ix, iy = x - gx, (y - gy) * 1.9
                d = math.hypot(ix, iy) / (COLS * 0.155)
                if d < self.pupil * 1.35:
                    self.view.insert("end", " ", ())  # black hole
                elif d < 1:
                    ch = DENSITY[min(9, int((1 - d) * 10))]
                    if (self.state in ("STARE", "OVERDRIVE")
                            and d > 0.82
                            and hash_noise(x, y) > 0.2):
                        tag = "teal"   # teal tint, iris edge
                    else:
                        tag = "i1" if d < 0.55 else "i2"
                    self.view.insert("end", ch, tag)
                else:
                    n = hash_noise(x, y)
                    ch = DENSITY[1 + int(n * 3)]
                    self.view.insert("end", ch,
                                     "s2" if n > 0.4 else "s1")

    def write_log(self):
        # ONE line per update, pixel x/y, exactly like the video:
        # [MOUSE:IN] x= 776 y= 484 | yaw=+0.01 pitch=+0.04
        #   | pupil=0.31 | [STALK]
        self.log.insert("end",
            f"[MOUSE:IN] x={self.px:4d} y={self.py:4d} | "
            f"yaw={self.sx:+.2f} pitch={self.sy:+.2f} | "
            f"pupil={self.pupil:.2f} | [{self.state}]\n")
        self.log.see("end")

    def tick(self):
        # ease the gaze toward the mouse
        self.sx += (self.mx - self.sx) * 0.12
        self.sy += (self.my - self.sy) * 0.12
        self.speed *= 0.9
        now = time.time()
        self.render(now)
        # log at most 4 lines per second
        if now - self.last_log >= 0.25:
            self.last_log = now
            self.write_log()
        root.after(50, self.tick)


root = tk.Tk()
CrimsonEye(root)
root.mainloop()
