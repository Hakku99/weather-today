# How the art was made

The presenter and the studio were generated with a local image model, then turned into real pixel art and animated with scripts. Weather, hair clips and the skyline are drawn by code.

![The presenter in her current colours, without a hair clip](presenter-master.png)

This 160x206 image is the master sprite, in the colours the site uses. **Every presenter frame must come from the master**: redraw a part of it, never generate the whole character again, or her face will change between poses.

The scripts and the other sources are in `tmp/art-src/`, which is not in the repository. Some intermediate files (`px/` and most of `art/`) were not kept, so the process cannot be repeated from the first step. `build3.js` still works: it rebuilds every frame of the shipped sprite exactly.

## Generation

Python scripts (`gen4.py` to `gen9.py`) send the node graph to a local ComfyUI over its HTTP API. To make the source of the master in the ComfyUI interface, open [presenter-workflow.json](presenter-workflow.json): it reproduces `talk2.png` pixel for pixel. The masked redraws exist only in the scripts.

| Setting | Value |
| --- | --- |
| Model | `susamix_ex_v4_anima.safetensors` |
| Text encoder | `qwen_3_06b_base.safetensors`, type `stable_diffusion` |
| VAE | `qwen_image_vae.safetensors` |
| Sampler | `euler`, scheduler `simple`, 30 steps, CFG 4.0 |
| Source of the master | 832x1088, seed 2, denoise 1.0 (`talk2.png`) |

Its prompt:

```text
masterpiece, best quality, score_8, safe, pixel art, 1girl, solo, chibi, very cute, kawaii, girl weather presenter, full body, facing viewer, standing, front view, arms at sides, happy, open mouth, long cream blonde hair, two low fluffy twintails, light blue ribbons, blue eyes, big round sparkling eyes, long eyelashes, blush, white cloud shaped hair ornament on the right, mint green sailor collar blazer, big yellow ribbon bow, navy frilled long skirt, white lace trim, white socks, brown shoes, big head, big pixels, low resolution, 128x128 sprite, thick dark outline, flat colors, limited palette, white background, simple background
```

Negative prompt:

```text
nsfw, worst quality, low quality, score_1, score_2, score_3, blurry, jpeg artifacts, 3d, realistic, text, watermark, signature, multiple views, multiple girls, cleavage, boy, male focus, cropped, shadow
```

## Presenter

1. **Find the pixels.** `grid.js` measures the pixel grid of the generated image. `down2.js` samples one colour per cell, removes the background and limits the palette.
2. **Make the master.** `lockbase.js` cleans the result. `cloud.js` separates the hair clip and rebuilds the hair behind it.
3. **Redraw only what moves.** The master is enlarged 6.5 times to 960x1088, and a mask limits the model to the arms, legs (`gen8.py`) or face (`gen9.py`). The rest stays locked.
4. **Build the frames.** `build3.js` first corrects the colours of the master, because the generator gave hair and skin the same one. It then combines the redrawn parts with the master into 160x206 frames and records how far the head moves in each one. The idle extras (glancing, humming, yawning, fixing the bow and the reactions to the weather) are built the same way: the script slides the master's own irises, reuses the closed eyes, and draws sleeves, cuffs and hands in the master's palette. Only the tears of the yawn (`lock/tear8.png`), the frightened eyes (`lock/flinch.png`) and the smiling closed eyes (`lock/smile.png`) come from the model. Whole redrawn eyes and hands were rejected, because their colour and shape changed.
5. **Check them.** `verify.js` compares the head and palette of every frame with the master.
6. **Add the hair clips.** `clips.js` draws one clip per kind of weather. They are a separate layer that follows the head.

The results are `presenter.png` and `hair-clips.png` in [src/studio/art](../src/studio/art). [presenter.ts](../src/studio/presenter.ts) lists the frames in order.

## Studio

1. `gen4.py` generates the room, and `gen5.py` makes the day and night versions from it (seed 3, denoise 0.72 and 0.8).
2. `recolor.js` derives a day and a night image from the night version, so both share one layout. `gen6.py` refines them at 2512x1440 (seed 3, denoise 0.55).
3. `layers.js` and `camera.js` split them into the room, the window glass and the camera.
4. `kl.js` and `ceiling.mjs` draw the Kuala Lumpur skyline. `ceiling.mjs` also lowers the ceiling.
5. `floor.js` draws the seams that run to the back of the stage, in the same place by day and by night.
6. `page-backdrop.mjs` draws the clouds behind the page.

## Model license

The model is a fine-tune of Anima. According to the [Anima model card](https://huggingface.co/circlestone-labs/Anima), the model and its derivatives are for non-commercial use, but the generated images may be used commercially. Read the current license before generating new art. The license of this project's own art is in [LICENSE.md](../LICENSE.md).
