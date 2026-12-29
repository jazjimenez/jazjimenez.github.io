# Baked lighting

The room on the site is drawn with **lighting baked in Blender**: Cycles works out sunlight through the window, light bouncing off the walls, soft shadows and the night lamps once, offline. The site then shows every surface as *its texture × its lightmap*. That looks close to a photo and costs the browser almost nothing: no realtime lights, shadows or ambient occlusion.

## Files

| File | What it is |
| --- | --- |
| `room_source.glb` | The room exported from the live site (the source geometry). |
| `bake_room.py` | Blender script: detailed models → rounded edges → lightmap UVs → Cycles bake (day + night) → denoise → export. |
| `bake_textures.mjs` | Pre-bakes runtime canvases (corkboard, monitor/laptop screens, 4 outside window backdrops), fetches the 4 official TMDB film posters from `content.ts`, and converts the lightmaps + outside backdrops to Ink-only grayscale WebP. |
| `optimize_glb.mjs` | Ink-only post-bake optimizer: drops all opaque color textures and vertex normals, bakes monochrome Ink luminance into `COLOR_0`, collapses matte/glossy buckets, packs alpha cutouts + posters into grayscale WebP atlases, embeds corkboard/screen WebPs, and re-encodes with 16-bit UV quantization + Meshopt. |
| `models.py` | The detailed bed (cloth-simulated blanket), ergonomic office chair (see-through mesh back, padded seat and armrests, five-star base) and acoustic guitar on a stand, built procedurally. They replace the simple shapes from the site (`model_bed`, `model_chair`, `model_guitar`). |
| `../site/public/room/room_baked.glb` | Room geometry + textures (including pre-baked corkboard, posters and screens) + a 2nd UV set for the lightmaps. |
| `../site/public/room/outside_{day,day_rain,night,night_rain}.webp` | Pre-baked Manila window backdrops, loaded lazily once inside the room. |
| `../site/public/room/lightmap_{day,night,cozy}.webp` | The baked light (WEBP keeps them small). |
| `../site/public/room/lightmaps.json` | Brightness scale for each lightmap. |

The two screens, the movie posters, the corkboard and the outside window backdrop are pre-baked offline by `bake_textures.mjs` directly from `site/src/data/content.ts` (so editing posters, projects or corkboard notes only needs `npm run bake-all` in `blender/`, never a full Cycles re-bake). In Blender the screens still act as soft light sources at night (`screen_lights()`).

If the files in `site/public/room/` are missing, the site falls back to the realtime-lit room automatically.

## Re-baking after you change the room

The room is still built in code (`site/src/room/*.tsx`). After changing furniture, layout or materials:

1. **Export the room from the browser.** Run `npm run dev` in `site/`, open `http://localhost:5173/?realtime` (the realtime-lit room), and in the browser console run:

   ```js
   await __room.exportScene()
   ```

   This saves `blender/room_source.glb` (dev server only).

2. **Download Poly Haven models (once) & bake** (auto-detects GPU on `OPTIX`/`CUDA`/`HIP`/`ONEAPI`/`METAL`, or falls back to multi-core CPU; bakes day, night and cozy lighting):

   ```bash
   cd blender && npm install && npm run fetch-assets
   npm run bake-full
   ```

   For a fast verification preview (`1024px` / `48` samples into gitignored `blender/preview_bake/`, leaving production 4K lightmaps untouched):

   ```bash
   npm run bake-preview
   ```

3. **Pre-bake runtime textures & optimize the baked GLB** (pre-bakes corkboard/screens/posters/outside backdrops, merges static & `clk_*` meshes, packs non-repeating textures into WebP atlases, strips unused normal maps, and re-encodes with 16-bit UV quantization + Meshopt):

   ```bash
   npm run bake-all
   ```

   After editing only `content.ts` (posters, projects, corkboard notes/photos), re-run `npm run bake-all` in `blender/` — no Cycles re-bake needed.

4. Reload the site.

## Tuning

- **Brightness:** `EXPOSURE` in `site/src/room/BakedScene.tsx`.
- **Sun direction, sky, lamp strengths:** `setup_day()` / `setup_night()` in `bake_room.py`. Keep the sun direction in sync with `SUN_POSITION` in `site/src/room/layout.ts`, because the sunbeam effect uses it too.
- **Glow at night:** `HOT` colors in `BakedScene.tsx`.

## Link-preview image

`site/public/og.jpg` is the 1200×630 card that shows up when the site's link is shared (LinkedIn, Messenger, Slack…). It's rendered from the baked room with the same night lighting, camera and title as the welcome page. After a re-bake or a poster change, re-render it:

```bash
sh blender/og/make_og.sh
```
