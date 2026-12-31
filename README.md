# CAD Viewer

A touch CAD app that runs in the browser, on a phone or computer. Make parts, change any earlier step, and open or save STEP, STL and 3MF. Everything stays on the device. No account, no server, no key.

## What it does
- **Build:** block, cylinder, cone, ball, and sketches pulled up or spun around. Holes (plain, countersunk, recessed), shapes and words raised or cut, push and pull, rounded and beveled edges, hollow, resize, move, copy, repeat, mirror, join, cut, split, scale, color.
- **Drag or type:** arrows on the part set sizes, with a live preview. Numbers take mm or inches, fractions included. Drag a number's label sideways to spin it.
- **Steps:** every change is a step. Tap one to change it and everything after it is redone.
- **Tell it:** type shop words ("plate 4 x 4 x 1/8 in, 4 corner holes 3/16"), or copy a message into any AI chat and paste the recipe it gives back. See `RECIPES.md`.
- **Learn, projects:** pick something useful (conduit strap, box with a lid, bracket, bin, control plate, stand), set your sizes, and a coach walks you through it step by step.
- **Learn, Transit camper:** a full van build in five stages, inside and out, from sizes you can change, plus a lift-up overhead cabinet, a galley cabinet with a sink, drawers and a fridge bay, and a plywood base cabinet, all from your own sizes. **Parts, Cut list** gives every panel and its size.
- **On a phone,** sizes are typed on a built-in number pad that shows the number, what the lesson asks for, and the part together. Lessons keep your place if the app closes.
- **Learn, take a model apart:** give it a finished STEP or STL part. It works out build steps, checks the rebuild against the original and says how close it is, then teaches it. Lessons can be saved and shared as a file.
- **Learn:** CAD 101, 14 short hands-on lessons with a coach that shows where to tap and checks the part, a quick question after each, and a final project.
- **Open:** STEP, IGES, STL, 3MF, OBJ, PLY, GLB. Several files at once are put together as a best guess: the deepest piece is the base, the rest are centered on it and lowered until they touch.
- **Look and measure:** cut it open, X-ray, hole sizes, distances, weight.
- **Save:** STL, 3MF with colors, STEP, a PDF shop drawing, a picture, or the project with its steps.

Recent work is saved in the browser on that device only (up to 30 entries, about 200 MB).

## What it does not do
Sketches have sizes and snapping, but no rules between lines such as "keep these equal". No lofts, sweeps, screw threads, moving assemblies, strength testing, or toolpaths for a CNC. It cannot open SolidWorks, Fusion or AutoCAD files; export those as STEP. Triangle files over 4,000 triangles cannot be made editable.

## What is where
- `index.html` page and styles. `viewer.js` the 3D stage, files, measuring, parts. `build.js` tools, drag handles, steps. `pad.js` the number pad. `sketch.js` drawing. `learn.js` the Learn pages and the course. `projects.js` the projects. `van.js` the van stages and the three cabinets. `guide.js` turns any list of steps into a walkthrough. `reverse.js` takes a model apart into steps. `say.js` plain words and recipes. `sheet.js` PDF and 3MF. `icons.js` icons.
- `edit/worker.js` the steps and how each is made. `edit/engine.*` and `edit/replicad.js` the CAD engine (23 MB, downloaded once). `edit/letters.ttf` lettering.
- `step-reader.*` reads STEP for viewing. `lib/` is three.js. `sw.js` keeps it working offline; change the name in it when fonts, icons or engines change.
- Licenses are in `LICENSES.txt`.

## Test
Serve this folder (`python -m http.server 8771`) and run `python tests/smoke.py`, `python tests/build.py`, `python tests/course.py` and `python tests/projects.py`. Needs Playwright with Chromium. This is not a physical iPhone test.
