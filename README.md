<h1 align="center">Desktop Dot Companion</h1>

<p align="center"><strong>OpenAI Fan-made</strong> &nbsp;·&nbsp; A little fidget toy for your desktop and browser.</p>

<p align="center">
  <strong><a href="https://itchson.github.io/dot/">Play in your browser</a></strong>
  &nbsp; · &nbsp;
  <strong><a href="https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip">Download Desktop Dot Companion</a></strong>
  &nbsp; · &nbsp;
  <a href="https://itchson.github.io/dot/demo.mp4">Watch with sound (0:19)</a>
</p>

<p align="center">
  <a href="https://itchson.github.io/dot/"><img src="docs/desktop.gif" width="100%" alt="On a black desktop, the pointer selects Spin, carries Dot across the screen and opens the controls again."></a>
</p>

I vibe-coded Desktop Dot Companion with **[Codex](https://openai.com/codex/)** and **[GPT-6.3 Astra](https://openai.com/index/introducing-gpt-6-3-astra/)**. Every voice and sound effect came from **[OpenAI Sound](https://deploymentsafety.openai.com/sound)**.

Try pulling a cheek with the sound on. The farther you stretch it, the higher Dot’s voice goes. Let go and watch it fly.

## Run it on Windows

1. [Download the Windows x64 ZIP](https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip) and extract the whole folder.
2. Open **Dot.exe**. Keep the DLLs beside it.
3. **Right-click Dot** or click its notification area icon to change size, recenter, mute or quit.

Dot floats above your apps. The black background is just for the demo. Click through the space around Dot, drag it between displays or leave it to nap in a corner. It runs as a standalone app, even if you don’t have Codex installed.

<details>
<summary>Windows requirements</summary>

The [portable app](https://github.com/itchson/dot/releases/latest) is unsigned. It uses .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). It does not add itself to startup.

</details>

## Play

**Throw Dot.** Left-drag and let go in motion. A fast flick sends Dot tumbling. Pause before releasing to set it down gently.

![Dot stretches with the throw, bounces against both edges and settles.](docs/throw.gif)

| Stretch and pin | Wink and spin |
| :--- | :--- |
| ![Dot stretches an eye and cheek, then springs back.](docs/stretch.gif) | ![Dot winks, spins around and faces forward again.](docs/spin.gif) |
| **Right-drag** a cheek or an eye. Release to launch. Hold **Shift** to pin up to six points, then release Shift to spring back. | **Click an eye** for a wink. **Double-click** for a spin. Leave Dot in **Auto** to see what it does on its own. |

Press **A** for Auto, **1–4** for Calm, Curious, Playful or Sleepy, and **M** to toggle sound.

## In your browser

[Open the interactive demo](https://itchson.github.io/dot/). Press **F** for full screen and click the black background to show the controls. On a touch screen, drag to stretch and use **Pin** to hold a pose.

[![The browser edition with sound, snapshot and full-screen buttons above Dot and five moods below.](docs/browser.jpg)](https://itchson.github.io/dot/)

## How it was made

**Six lobes and two eyes.** One of the trickiest parts was keeping Dot soft when you tug two spots in opposite directions. With Codex and GPT-6.3 Astra, I built a [492-point spring mesh](src/soft-body.js) that limits how sharply each patch can stretch or compress. Three.js draws the skin, eyes and fine strands of fur over that moving surface.

**A voice without a mouth.** I used OpenAI Sound to generate five recordings of sound effects and two vocal performances, then cut them into [30 short clips](src/cues.json). The [audio engine](src/sound.js) follows the mesh as it moves. A gentle tap gets a different sound from a hard landing, and consecutive bounces can draw a surprised squeak, a grunt or just a soft thud.

**A little downtime.** The [behavior tree](src/companion.js) tracks recent play, nearby movement and time alone. Watch Dot lean toward your pointer or start to yawn after a quiet minute. Grab it mid-yawn and the rig blends straight back into play.

[Watch the 19-second demo with sound](https://itchson.github.io/dot/demo.mp4)

Both editions run locally after loading. No account or API key is required. Dot reacts to nearby pointer movement without reading the screen, microphone or files in your apps. The site has no analytics scripts.

[Build from source](docs/development.md) · [Explore the rig](docs/development.md#inside-the-rig) · [Report a bug](https://github.com/itchson/dot/issues)

## License and credits

An independent fan project inspired by [OpenAI’s dots](https://openai.com/index/introducing-dots/). This toy is unaffiliated with OpenAI and runs independently of Codex. It has no access to your projects, conversations or account.

The original project code is available under the [MIT License](LICENSE). The license does not grant rights to OpenAI’s mascot, marks or branding. Three.js, Inter and WebView2 retain their respective licenses. Their notices are included with the builds that use them.
