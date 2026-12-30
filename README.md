# CAD Viewer

Opens 3D part files in the browser, on a phone or computer: STEP, IGES, STL, 3MF, OBJ, PLY and GLB. Spin the part, measure holes and distances, cut it open, hide or pull apart its parts, check size and weight, and save as STL. Files stay on the device.

It only views and measures. It does not edit parts, and it cannot open SolidWorks, Fusion or AutoCAD files; export those as STEP.

**Several files at once** are put together as a best guess: the deepest piece is the base, the rest are centered on it, tried both ways up and lowered until they touch. Files whose names differ only by a color count as one piece. It does not handle side-mounted or off-center parts.

**Recent work** is saved in the browser on that device only (up to 30 entries, about 200 MB).

## What is where
- `index.html` is the whole app.
- `step-reader.js` and `step-reader.wasm` read STEP, IGES and BREP files. The big one downloads the first time a STEP file is opened, then stays saved.
- `lib/` is three.js, which draws the 3D. `fonts/` is Barlow. `sw.js` makes it work offline.
- Licenses are in `LICENSES.txt`.

## Test
Serve this folder (`python -m http.server 8771`) and run `python tests/smoke.py`. Needs Playwright with Chromium. This is not a physical iPhone test.
