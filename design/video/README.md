# arc explainer video

The 61 s product explainer for the final presentation (16:9, text on screen, music + texting sounds).

| Path | What it is |
|---|---|
| `out/arc_explainer_final_v1_1920x1080.mp4` | **Final cut**, 1080p, supersampled from 4K frames, with sound |
| `SKILL.md`, `references/` | The `arc-video` skill: how the video is planned, built and reviewed (brand, claims, components, stage, review) |
| `stage/arc-explainer.html` | The stage: every frame is a pure function of `t` (`window.seek(t)`) |
| `render/` | `render_final.py` (2× PNG frames piped to ffmpeg → 4K + 1080p), `make_audio.py` + `sfx_lib.py` (music bed and texting sounds on the stage's cues), `sfx_options.py` |
| `storyboard/` | Storyboard builder and frame capture scripts |

**Not in the repo** (too big, or not ours to redistribute):
- the frame sequences the stage plays, in `stage/assets/shots/`: in-situ animation, app recording, pebble spin, about 135 MB. They're made from the renders.
- the 4K master, which is over GitHub's 100 MB limit;
- the music and keyboard-sound files (Pixabay licence: fine inside the video, not as loose files).

They are in Cristóbal's project folder (`PHYGITAL/video/`); ask him if you need them.
