# CAD Viewer

Opens 3D part files in the browser, on a phone or computer: STEP, IGES, STL, 3MF, OBJ, PLY and GLB. Spin the part, measure holes and distances, cut it open, hide or pull apart its parts, check size and weight, and save as STL. Files stay on the device.

## Editing
The **Edit** tab changes STEP files and makes new parts. Tap a hole to resize, move, countersink or fill it. Tap a flat face to add a hole, raise or cut a shape or text, push or pull it, or round and bevel its edges. **New part** makes a block, a cylinder or a drawn outline. There is undo and redo, and every change is also kept in Recent work. Save as STEP from the Edit tab or as STL from Info.

It does not edit STL or other triangle files, change curved faces, combine two parts, or keep a list of past steps once a file is closed. It cannot open SolidWorks, Fusion or AutoCAD files; export those as STEP.

**Several files at once** are put together as a best guess: the deepest piece is the base, the rest are centered on it, tried both ways up and lowered until they touch. Files whose names differ only by a color count as one piece. It does not handle side-mounted or off-center parts.

**Recent work** is saved in the browser on that device only (up to 30 entries, about 200 MB).

## What is where
- `index.html` is the page and the viewer. `edit.js` is the Edit tab.
- `edit/` is the CAD engine: `worker.js` holds the edits, `engine.js` and `engine.wasm` (23 MB, downloaded the first time a part is edited) are Open CASCADE, `replicad.js` is the library on top, `letters.ttf` is the lettering.
- `step-reader.js` and `step-reader.wasm` read STEP, IGES and BREP files. The big one downloads the first time a STEP file is opened, then stays saved.
- `lib/` is three.js, which draws the 3D. `fonts/` is Barlow. `sw.js` makes it work offline.
- Licenses are in `LICENSES.txt`.

## Test
Serve this folder (`python -m http.server 8771`) and run `python tests/smoke.py` and `python tests/edit.py`. Needs Playwright with Chromium. This is not a physical iPhone test.
