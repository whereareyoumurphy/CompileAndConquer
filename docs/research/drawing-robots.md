# Ways to draw detailed robots in the browser

Research for [issue #57](https://github.com/whereareyoumurphy/BattleBots/issues/57), part of the map in [issue #53](https://github.com/whereareyoumurphy/BattleBots/issues/53). It builds on the renderer section of `docs/research/framework-and-renderer.md` (branch `research/framework-and-renderer`) and does not repeat it.

Researched on 2026-12-28. This document reports facts and trade-offs. It does not make the choice; a later ticket does.

## Summary

- **Size on screen matters more than the drawing library.** A robot is 40 units across in a 1000-unit arena. With the whole arena in view it is about 15 CSS pixels wide on a 390-pixel-wide phone and 31 on an 800-pixel desktop view. In the theme pictures a robot fills roughly a fifth to a third of the scene's width. Detail like that is only visible if the camera moves in, the arena shrinks, or robots are drawn larger than the circle that shots hit.
- **Three routes can give the angled view.** They mainly trade art work against download size:

| Route | Library cost (gzip) | Headings | Art needed | Main trade-off |
|---|---|---|---|---|
| Canvas 2D with sprites | 0 | As many as were drawn | Body and turret pictures for every direction | Smallest code, but many images, and glow and tinting are done by hand |
| WebGL 2D library (PixiJS) with sprites | about 178 kB | As many as were drawn | The same pictures | Adds cheap tinting, filters and blending; the sprite problem stays |
| 3D models, fixed angled camera (three.js) | about 159 kB with the model loader, 164 kB with glow | Any | One model with a separate turret | One model serves every heading, but needs 3D art and lighting work |

- **A flat top-down view is the exception.** One body picture and one turret picture can then be rotated to any heading, at no library cost. It gives up the angled camera.
- **For sprites, 32 directions is a real-world floor and 64 is smooth.** The open-source Red Alert remake uses 32 for tank bodies and 32 for turrets; Factorio uses 64 for both.
- **Getting consistent art is the hard part.** Image generators are weakest where sprites need them most: the same robot from 32 exact angles. A 3D model gives exact angles, either live or rendered to sprites.
- **WebGL 2 works on current phones. WebGPU is not yet universal** and nothing here needs it.
- **Nothing was benchmarked, on any device.** Phone frame rate is the largest unknown and needs a prototype.

## How to read this

- **Versions, dates and licences** come from the npm registry and GitHub API on 2026-12-28.
- **Bundle sizes** were measured for this ticket using the earlier document's method: esbuild 0.28.2, minified ESM, gzip level 9. Entries draw one sprite, or load one glTF model with lights and a camera. Art is not included.
- **"Calculated"** marks arithmetic from numbers in this repo. **"Reasoning"** marks a judgement with no source behind it.
- Many web pages were read through a tool that extracts passages. Check the licence text itself before relying on it for a purchase.

## What the pictures ask for

All four pictures show an angled camera, a floor with depth, robots with height and shadows, glowing shield arcs, muzzle flashes, sparks, smoke trails and see-through radar arcs. Pictures 1 and 2 (grimdark) use worn, textured metal. Pictures 3 and 4 (anime) use clean panels, dark outlines and bright neon edges.

- The effects are mostly soft, additive shapes. Every route can draw them.
- The anime look suits flat "toon" shading. The grimdark look relies on painted texture, which is harder to make consistently (reasoning).
- Most of the robots shown are walkers with arms. Only the tracked robot in picture 1 has an obvious turret on a separate body. A walker needs a waist that can turn all the way round, plus a walk cycle. A tracked or hovering robot needs neither legs nor a walk cycle.
- Some designs resemble well-known tabletop and anime franchises. That is an observation, not legal advice. Games Workshop's guidelines page could not be fetched.

### Robot size (calculated)

From `robotRadius: 20` in `packages/engine/src/ruleset.ts`, arenas of 1000 by 1000 and 1200 by 800, and the view's 0.97 fit:

| View | Square-on camera | Arena turned 45 degrees (diamond) |
|---|---|---|
| 390 px wide phone, 1000-unit arena | 15 px | 11 px |
| 390 px wide phone, 1200-unit arena | 13 px | 9 px |
| 800 px desktop view, 1000-unit arena | 31 px | 22 px |

These are CSS pixels; a phone with a pixel ratio of 3 has three times as many physical pixels across. The diamond layout costs about 30% of the scale because the arena's diagonal must fit. A square-on camera that is only tilted keeps the full width and shortens the arena's height on screen.

Drawing robots larger than their hit circle makes shots appear to strike inside the picture, and neighbours appear to overlap. A following or zooming camera avoids that, but hides part of the battle.

## Drawing approaches

### Canvas 2D with sprites

- No library, and the current `BattleView` interface stays as it is.
- MDN advises pre-drawing repeated shapes to an offscreen canvas, caching scaled sizes, and avoiding `shadowBlur` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)).
- **Glow must be faked on iPhones.** Canvas `filter` (blur and similar) is behind a preference in Safari, including on iOS ([browser compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/CanvasRenderingContext2D.json)). Pre-drawn soft glow pictures with an additive `globalCompositeOperation` work instead; that has long been supported.
- Colours per robot need tinted copies made at load time.
- WebKit caps one canvas at 8192 by 8192 pixels in area on iOS ([WebKit source](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/CanvasBase.cpp)). That matters only for very large sheets.

### WebGL or WebGPU 2D libraries

- PixiJS 8.24.0 (2026-12-18, MIT) remains the main candidate. A minimal sprite entry measured 178 kB gzip. Its WebGL renderer is recommended for production; WebGPU and Canvas are both labelled experimental ([PixiJS renderers](https://pixijs.com/8.x/guides/components/renderers)).
- It adds tinting, blend modes, filters and masks. Its own guidance warns that filters are expensive, that sprite masks are "really expensive", and that older phones may need smaller textures and antialiasing off ([PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips)).
- Phaser 4.3.0 (MIT) measured 427 kB gzip. The earlier objection stands: it brings a second game loop.
- None of these supplies the missing sprite directions.

### 3D models from a fixed angled camera

This is still a flat battle. The engine's x and y become positions on a floor, and headings become rotations about the vertical axis. An orthographic camera keeps distances even across the arena, so walls and ranges stay readable.

| Library | Version (published) | Licence | Min / gzip | Notes |
|---|---|---|---|---|
| three.js, WebGL | 0.188.0 (2026-12-21) | MIT | 632 kB / 159 kB | 164 kB gzip with the bloom (glow) pass |
| three.js, WebGPU renderer | same | MIT | 1,078 kB / 282 kB | Falls back to WebGL 2 where WebGPU is missing |
| Babylon.js core and glTF loader | 9.40.0 (2026-12-14) | Apache-2.0 | 1,358 kB / 330 kB | Entry chunk only; loads more on demand |
| PlayCanvas | 2.25.0 (2026-12-17) | MIT | 2,155 kB / 566 kB | Full engine |
| OGL | 1.0.11 (2025-01-27) | Unlicense | 71 kB / 21 kB | Very small, but you write lighting and materials yourself; last code push April 2025 |

- **Maintenance.** three.js, Babylon.js and PlayCanvas all had code pushed within the last week. three.js is still 0.x and most releases remove or change something; its [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) recommends upgrading at most 10 releases at a time. Release 188 removed several older WebGL effect passes and pointed to WebGPU replacements. Bloom was not among them.
- **Looks.** three.js has a built-in toon material ([source](https://github.com/mrdoob/three.js/blob/r188/src/materials/MeshToonMaterial.js)), which suits pictures 3 and 4. Dark outlines are extra work.
- **Many robots from one file.** `SkeletonUtils.clone` copies a rigged model while sharing its geometry and materials ([source](https://github.com/mrdoob/three.js/blob/r188/examples/jsm/utils/SkeletonUtils.js)). A robot needs its own copy of a material to have its own colour.
- **What gets easier:** shadows, robots passing behind walls, and shields as real curved surfaces.
- **What gets harder:** lighting, model preparation, and labels, which must be placed over the 3D view.

### Phone support

- **WebGL 2**: on iPhones and in Chrome and Samsung Internet on Android, about 97% of tracked use ([caniuse data](https://github.com/Fyrd/caniuse/blob/main/features-json/webgl2.json)). three.js's `WebGLRenderer` requires it.
- **WebGPU**: on iPhones from iOS 26, in Chrome for Android and Samsung Internet 24 or later; off by default in Firefox for Android. About 87% ([caniuse data](https://github.com/Fyrd/caniuse/blob/main/features-json/webgpu.json)).
- **Pixel count**: the three.js manual points out that a phone with a ratio of 3 draws nine times the pixels, and shows how to cap the drawing size ([source](https://github.com/mrdoob/three.js/blob/dev/manual/pages/responsive.html)).
- **Memory**: WebGL cannot report free video memory. MDN suggests budgeting carefully, handling a lost context, offering quality settings, and assuming textures no larger than 4096 pixels ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)).

## Pointing body and turret at any heading

| Approach | What it needs |
|---|---|
| Flat top-down picture | One body and one turret picture, rotated in code. Any heading. Painted light and shadow turn with the picture, so shading must be neutral. |
| Angled view, sprites | A set of pictures per direction for the body, and another for the turret. They are layered at draw time, so the sets add up rather than multiply. |
| Angled view, 3D | One model whose turret is a separate part. Two rotation values. Any heading. |
| Angled view, drawn in code | Simple solid shapes, or a stack of flat slices each rotated and squashed. Any heading. Suits blocky robots (reasoning; not tested). |

A picture rotated on screen does not work in an angled view, because a robot turning on the floor shows different sides.

### How many sprite directions

- OpenRA, the open-source Red Alert remake, uses 32 facings for tank bodies and 32 for their turrets ([sequence file](https://github.com/OpenRA/OpenRA/blob/bleed/mods/ra/sequences/vehicles.yaml)).
- Factorio uses 64 directions for its car, tank and gun turret ([vehicles](https://github.com/wube/factorio-data/blob/master/base/prototypes/entity/entities.lua), [turrets](https://github.com/wube/factorio-data/blob/master/base/prototypes/entity/turrets.lua)).

Calculated for this game, where the turret is about 30 units long:

| Directions | Step | Largest error | Muzzle out of place by up to | Aim appears off at 300 units by up to | Memory for one part, one frame: 128 px / 256 px |
|---|---|---|---|---|---|
| 8 | 45° | 22.5° | 11.5 units | 115 units | 0.5 / 2 MB |
| 16 | 22.5° | 11.3° | 5.9 units | 59 units | 1 / 4 MB |
| 32 | 11.3° | 5.6° | 2.9 units | 29 units | 2 / 8 MB |
| 64 | 5.6° | 2.8° | 1.5 units | 15 units | 4 / 16 MB |

- Accurate aim is the point of this game, so turret error shows more than body error. The two can use different counts.
- At full speed the turret turns 12 degrees a tick and the body 6, so 32 directions change picture about once a tick for the turret. Slow turns will visibly step.
- **Walk cycles multiply the count.** An 8-frame walk in 32 directions is 256 body pictures. With 32 turret pictures that is 18 MB of memory at 128 px, or 72 MB at 256 px, per robot design. Tinting at draw time avoids paying again for each colour. These are uncompressed sizes; downloads are smaller.
- Turret pictures only line up if the turret turns about the body's centre, or if an offset is stored for each body direction.

## Getting the art

| Way | Cost | Consistency | Fits |
|---|---|---|---|
| Drawn in code | Time only | Exact | Any route; simple shapes, closer to the anime look than the grimdark one |
| Asset packs | Free to modest | Good within a pack, poor across packs | Depends on the pack |
| Image generation | Cents per picture | Weak across angles | Portraits, floors, textures, flat top-down parts |
| 3D models rendered to sprites | Model plus a render script | Exact angles and lighting | Both sprite routes |
| 3D models used live | Model | Exact | 3D route |

### Drawn in code

No licence question, tiny download, and recolouring and damage are free to vary. The ceiling is lower: painted grime like pictures 1 and 2 is not realistic this way (reasoning).

### Asset packs

No pack was found that matches the pictures, has a separate turret, and comes in enough directions. The nearest:

| Pack | What it is | Licence | Gap |
|---|---|---|---|
| [Quaternius Animated Mech Pack](https://quaternius.com/packs/animatedmech.html) | 4 animated 3D mechs | CC0 | Low-poly style. Whether the torso turns separately was not checked |
| [Quaternius Sci-Fi Essentials](https://quaternius.com/packs/scifiessentialskit.html) | 65 models including robots; only part is free | CC0 | Not mechs |
| [RTS Vehicles](https://generalgames.itch.io/vehicle-sprite-sheets) | Tanks in 32 rotations at 4 camera angles, with separate body and turret sheets; pay what you want | Free and commercial use, edits allowed, no resale without significant edits | Tanks, small files, a plain look |
| [Kenney Top-down Tanks Redux](https://kenney-assets.itch.io/top-down-tanks-redux) | 180+ flat sprites including tanks and barrels | CC0 | Top-down only, cartoon style |
| [Layer Lab tank pack](https://layerlab.itch.io/2d-pixel-tank-pack) | 55 pixel-art tanks with separate turrets, plus shield and smoke items | Free and commercial use, no redistribution, no AI training | Pixel art; view angle not stated |
| [Stellar Mech](https://astek-game-studio.itch.io/stellar-mech-mm-gun-100-high-res-2d-pixel-art) | One angled mech, 256 px, 11 animations, from $3 | Game use only, no redistribution | 8 directions; no separate turret mentioned |
| [hackeddesign Mech](https://hackeddesign.itch.io/mech) | Low-poly 3D mech | CC BY-NC-SA | Non-commercial only |

The licence points that matter here:

- **CC0** has no conditions. Quaternius's other licence, QAL, differs only in barring direct resale ([FAQ](https://quaternius.com/faq.html)).
- **Paid stores allow other engines, but not handing out the files.** Fab's standard licence is not limited to Unreal, and bars offering an asset on its own ([Fab EULA](https://www.fab.com/eula)). Unity allows its store's assets in other engines, but says users should not be able to extract the raw files ([Unity support](https://support.unity.com/hc/en-us/articles/34387186019988-Can-I-use-the-assets-I-buy-on-the-Asset-Store-outside-of-Unity), [EULA](https://unity.com/legal/as-terms)).
- **A static website serves its files openly**, so anyone can save a model or sprite sheet. Whether that breaks a "no extraction" or "no redistribution" term was not settled. Ask the seller, or prefer CC0. Shipping rendered sprites instead of the model exposes less.
- **A public code repository would also redistribute the art.** This one is private today.

### Image generation

- **Consistency is the weak point.** OpenAI's guide says its models "may occasionally struggle to maintain visual consistency" for recurring characters and "may have difficulty placing elements precisely" ([guide](https://developers.openai.com/api/docs/guides/image-generation)). Google accepts up to 14 reference images, which helps, but its guide does not promise exact angles ([guide](https://aistudio.google.com/docs/image-generation)). Asking for 32 evenly spaced views of one robot, with a matching turret set, is therefore risky (reasoning; not tested).
- **Transparent backgrounds** are offered by OpenAI, and by one Google model. All Google output carries an invisible SynthID watermark.
- **Cost** is small: about $0.05 for a 1024 px high-quality picture from OpenAI's newest listed model.
- **Ownership.** OpenAI assigns its rights in the output to you, but says others may get similar output ([terms](https://openai.com/policies/terms-of-use/)). Google does not claim ownership and says much the same about similarity ([terms](https://aistudio.google.com/docs/terms)).
- **Copyright.** The US Copyright Office says prompts alone do not make a person the author; human arrangement or changes can be protected ([Copyright Office, 2025](https://www.copyright.gov/newsnet/2025/1060.html)). Purely generated art may therefore be free for others to copy. Other countries were not checked.

### 3D models, generated or made

- **Generated models.** Meshy's free plan licenses output under CC BY 4.0 with credit to Meshy, and its terms say Meshy owns that output; paid plans give ownership ([terms](https://www.meshy.ai/terms-of-use), [help page](https://help.meshy.ai/en/articles/9992001-can-i-use-my-generated-assets-for-commercial-projects)). Microsoft's TRELLIS is mostly MIT and exports GLB, but needs an NVIDIA card with 16 GB ([README](https://github.com/microsoft/TRELLIS)). Tencent's Hunyuan3D 2.1 licence excludes the EU, UK and South Korea ([licence](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE)).
- A generated model is likely to need its turret cut free and its surfaces tidied before it can be used (reasoning; not tested).
- **Rendering to sprites.** A script turns the model a fixed step at a time and saves the body and turret separately. Changing a model means re-rendering, not redrawing. Adding directions costs only download and memory.
- **One model keeps both routes open.** The same model can be rendered to sprites or drawn live, so starting from a model puts off the choice of renderer.

## Showing damage

| Method | Sprites | 3D |
|---|---|---|
| Smoke, sparks and fire that grow as health falls | Easy | Easy |
| Scorch marks and dents | Overlay per direction, or a second full set per damage level | Swap the texture, once for all headings |
| Parts falling off | Another full set | Hide a part of the model |
| Wreck | One more set, or one picture if wrecks keep a fixed heading | Second model, or the same one darkened and tilted |

- Each painted damage level multiplies the sprite count. Effects layered on top do not, and they show at phone size, where dents will not (reasoning).
- **Effects must follow from the recording.** `sceneAt` gives the same picture whether the viewer plays or scrubs to a moment. An ordinary particle system keeps its own running state and breaks that. Smoke and sparks need to be calculated from the time since the event. This holds for every route. A walk cycle has the same need: its frame should come from distance travelled.

## Telling eight robots apart

- `ROBOT_COLOURS` already holds eight colours. The pictures only ever show two robots, so they do not test this.
- **Sprites:** paint the robot in neutral colours with a separate mask for the coloured panels, then tint the mask. Factorio does this with "mask" layers marked `apply_runtime_tint` ([source](https://github.com/wube/factorio-data/blob/master/base/prototypes/entity/entities.lua)). PixiJS tints directly; Canvas 2D needs eight tinted copies made at load.
- **3D:** give each robot its own copy of the panel material.
- **Colour should not be the only cue.** WCAG 1.4.1 says so ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)). Names, a floor ring, a number or a different body shape can back it up.
- Dark, worn metal leaves less room for team colour than clean anime panels. A glowing floor ring in the robot's colour works with either (reasoning).
- Different body shapes multiply the art. They might also suggest differences in ability that the rules do not have.

## What any angled view changes in the code

- `battleView.ts` would be largely rewritten. `scene.ts` mostly stands, since it gives positions and headings in arena units.
- Clicking a robot needs the camera's angle undone. Tall robots also need the click tested against the picture, not only the floor circle.
- Walls gain height and can hide robots behind them. They need to be low, see-through or cut away.
- Robots, walls and effects must be drawn back to front. 3D does this for solid shapes automatically.
- Radar arcs and blast rings lie on the floor, so they become squashed shapes.

## Trade-offs in short

- **Canvas 2D sprites** cost nothing to download as code and move the work into the art.
- **PixiJS** makes effects and tinting easier for about 178 kB, but does not reduce the art.
- **3D** costs about the same as PixiJS, removes the direction problem and makes damage and colour cheap. It needs a suitable model and is the least like the current code.
- **Top-down** is the cheapest way to look better, and the furthest from the pictures.
- The painted finish of the pictures is beyond what any route gives for free. The camera, glow, smoke and colour are within reach of all the angled routes.

## Questions for the decision tickets

1. Does the camera show the whole arena, follow the action, or both? On a phone this decides whether robot detail is worth making.
2. May robots be drawn larger than the circle that shots hit?
3. Are robots walkers, or tracked or hovering machines? Walkers cost far more art on the sprite routes.
4. Grimdark or anime? Anime is easier to draw in code or with toon shading, and leaves more room for robot colours.
5. Will the game or its repository ever be public or commercial? That limits which licences are safe.

## Not verified

- No frame rate, battery or memory use was measured, on a phone or a desktop. A prototype on a real phone is the way to find out.
- No asset pack was downloaded. Whether the Quaternius mechs have a torso that can turn separately, and whether Kenney's tank bodies and barrels are separate files, needs opening the packs.
- No image or model generator was tried.
- Kenney's and Blender's own sites, Midjourney's terms and Games Workshop's guidelines refused automated reading. Kenney's licence was read from its itch.io page. Blender's position on ownership of renders and Midjourney's terms are not reported here for that reason.
- Whether serving paid store assets from a static website meets their terms.
- PlayCanvas and Babylon.js sizes are for one minimal entry each and could probably be trimmed.
