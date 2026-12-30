# CAD Viewer

Opens 3D part files in the browser, on a phone or computer: STEP, IGES, STL, 3MF, OBJ, PLY and GLB. Spin the part, measure holes and distances, cut it open, hide or pull apart its parts, check size and weight, and save as STL. Files stay on the device.

It only views and measures. It does not edit parts, and it cannot open SolidWorks, Fusion or AutoCAD files; export those as STEP.

## What is where
- `index.html` is the whole app.
- `step-reader.js` and `step-reader.wasm` read STEP, IGES and BREP files. The big one downloads the first time a STEP file is opened, then stays saved.
- `lib/` is three.js, which draws the 3D. `fonts/` is Barlow. `sw.js` makes it work offline.
- Licenses are in `LICENSES.txt`.

## Test
Serve this folder (`python -m http.server 8771`) and run `python tests/smoke.py`. Needs Playwright with Chromium. This is not a physical iPhone test.
