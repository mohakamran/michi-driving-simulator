# The trailer

One minute, 1920×1080, 30 frames a second. Every driving and menu shot is the C++ game itself, drawn frame by frame
(eight pictures are mixed into each frame, so fast movement is soft as in a film camera). Nothing is downloaded or bought:
the music is made of sums and noise in `music.py`, the engine, tyres and rain are the game's own sound, and the voice is the game's instructor.

```bash
PYTHON=/path/to/python-with-numpy michi-cpp/tools/trailer/make.sh ~/trailer-work
```

| File | What it is |
| --- | --- |
| `shots.txt` | The shots: place, vehicle, time, weather, speed, camera, keys and mouse |
| `film.txt` | The cut: which shot when, the words on the picture, the flashes. 120 beats a minute, so cuts fall on 0.5 s steps |
| `music.py` | The soundtrack and the mix, levelled to −14 LUFS, true peak below −1 dB |
| `edit.mm` | Puts it together: logo, words, "how to get the game", H.264 + AAC, contact sheets and frame checks |
| `film_mac.mm`, `filmsound_mac.mm`, `prepare.py` | Turn a copy of the game's source into the program that plays and records the shots |
| `download-page.jpg` | The Download page of the website, for the last scene. Take it again when that page changes (1280×1000 window, 1.5×) |

After a change to the menu or the logo: `make.sh WORK shots b1 b2 b3 b4 e6`, then `make.sh WORK cut`.

## The website's pictures and films

`site.sh WORK` films `site.txt` with the same program and writes the home page's films (`frontend/public/video/hero.mp4`, `walk.mp4`), the
four maps, the five skies and a portrait of every vehicle into `frontend/public`. With shot names it does only those; `site.sh WORK files` only
converts again. A new vehicle needs one more `v_…` shot, named after its id.
