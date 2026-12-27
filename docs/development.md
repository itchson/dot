# Building Desktop Dot Companion

The project was vibe-coded with Codex and GPT-6.3 Astra. All vocal takes and sound effects were generated with OpenAI Sound. These tools were used during development. Playback and animation run locally.

The browser page and Windows app share one Three.js scene. Both builds bundle the renderer, procedural materials, animation, input and sound locally. The interaction loop has no API or account dependency.

## Browser

Use Node.js 24 and pnpm 11. Run these commands from the project root.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
```

Open `Dot.html` directly or serve `dist/` from a static host. To preview the site locally with Python, run `python -m http.server 8000 --bind 127.0.0.1 --directory dist` and open [localhost](http://127.0.0.1:8000/).

The Pages branch mirrors `dist/`. The share preview is `preview.jpg`, and `demo.mp4` loads only when someone opens the demo link. The app itself fits into a single HTML file. The production build excludes the diagnostic scene handle.

## Windows x64

The desktop build uses PowerShell 7, the .NET Framework x64 compiler and the WebView2 SDK. The build script downloads the pinned SDK from NuGet on first use and verifies its SHA-256 digest.

```powershell
pnpm run build:desktop
```

Run `Dot/Dot.exe`. Quit it before rebuilding, or use `./desktop/build.ps1 -Destination work/preview` to target another folder. The transparent host uses WebView2 composition and WPF mouse capture. Transparent pixels let clicks pass through to the desktop. The host passes desktop coordinates and nearby pointer movement to the scene. It never samples the screen.

## Integration checks

The browser check needs Python, Playwright and Chromium. Set `DOT_TEST_BROWSER` to use an existing Chromium executable.

```sh
python -m pip install playwright
python -m playwright install chromium
node build.mjs --test
python test/browser.py
python test/browser.py cpu
```

On Windows, the diagnostic app opens briefly, sends test inputs and checks the native hit mask. Snapshots and logs stay in the ignored `work/` directory.

```powershell
./desktop/build.ps1 -Check -Destination work/verify
Start-Process -FilePath "$PWD/work/verify/Dot.exe" -WindowStyle Hidden -Wait
Get-Content work/desktop.log
```

## Inside the rig

- [Shape](../src/shape.js) generates a welded surface with six lobes. The neutral depth is an artistic estimate of about 47% of the width. Change `halfDepth` to tune the side profile.
- [Soft body](../src/soft-body.js) steps 492 particles at 120 Hz. Compliant links, volume compensation and limits on principal strain reduce creases during opposing pulls. A compact radial kernel transfers motion to the denser visible surface. Extreme pulls meet resistance. This is a surface model without full volumetric self-collision.
- [Eyes](../src/eye.js) follow the moving skin. The [input handler](../src/input.js) uses barycentric coordinates to find the material point under a press, including individual parts of an eye.
- [Flight](../src/flight.js) measures release velocity from a short history. The current projected silhouette determines contact with a wall. On the desktop, drag across a display boundary to move to another screen.
- [Behavior](../src/companion.js) prioritizes interaction and impacts over idle gestures. [Motion](../src/motion.js) blends expressions using damped springs. Full rotations use a separate quaternion sweep.
- [Pile](../src/pile.js) grows fine strands from the live mesh in one draw. [Stage](../src/stage.js) scales detail for slower devices. Once asleep, Dot draws fewer frames while keeping its physics step and surface detail.
- [Sound](../src/sound.js) decodes a lossless bank at 24 kHz. The 30 clips were edited from custom OpenAI Sound takes. Web Audio varies pitch, level and pan with motion and tension. Impact voices omit the two most recent reaction families.

## Further reading

[XPBD](https://matthias-research.github.io/pages/publications/XPBD.pdf) and [Small Steps in Physics Simulation](https://diglib.eg.org/items/322424d5-a24f-490a-a6bb-542233852032) informed the solver. [Velocity skinning](https://velocityskinning.com/velocity/), [spring transitions](https://theorangeduck.com/page/spring-roll-call) and [Three.js physical materials](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) cover the animation and shading techniques.
