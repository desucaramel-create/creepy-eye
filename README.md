# Eye - Crimson

A creepy ASCII eye that follows your mouse, inspired by
[@the_pythonic's TikTok](https://www.tiktok.com/@the_pythonic/video/7715464432167570708)
("Creepy eye ASCII art — Python creative coding demo").

## What it is

- `eye_crimson.py` — the real program. A big almond-shaped eye drawn from tiny
  ASCII characters in a window titled **Eye - Crimson**. Crimson iris,
  black pupil, pale sclera, black background, with a teal tint on the
  iris edge when it stares hard.
- The pupil and iris track the mouse. The eyelid narrows and droops,
  the pupil grows and shrinks (0.13–0.31), and the eye switches between
  `[STALK]`, `[STARE]` and `[OVERDRIVE]`.
- A log pane prints live telemetry:
  `[MOUSE:IN] x= 776 y= 484 | yaw=+0.01 pitch=+0.04 | pupil=0.31 | [STALK]`
- `index.html` + `css/style.css` — the web version of the same eye,
  styled with CSS, so it opens on a phone and follows touch.

## Run the Python program

```sh
python eye_crimson.py
```

Python 3.8+ with tkinter (ships with most Windows and macOS installs).
Move the mouse over the window. That is all it does.

## Files

- `eye_crimson.py` — the Python program
- `index.html`, `css/style.css`, `js/main.js` — the web version
