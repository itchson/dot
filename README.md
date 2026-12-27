<h1 align="center">Dot</h1>

<p align="center"><strong>OpenAI Fan-made</strong> &nbsp;·&nbsp; A little fidget toy for your desktop and browser.</p>

<p align="center">
  <strong><a href="https://itchson.github.io/dot/">Play in your browser</a></strong>
  &nbsp; · &nbsp;
  <strong><a href="https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip">Download Desktop Dot Companion</a></strong>
  &nbsp; · &nbsp;
  <a href="https://github.com/itchson/dot/releases/latest">Release notes</a>
</p>

<p align="center">
  <a href="https://itchson.github.io/dot/"><img src="docs/desktop.gif" width="100%" alt="On a black desktop, the pointer selects Spin, carries Dot across the screen and opens the controls again."></a>
</p>

Dot floats over your windows. Flick it across the screen, drag it over to a second display or leave it in a corner. After a quiet minute, you might catch a yawn.

## Desktop Dot Companion

1. [Download the Windows x64 ZIP](https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip) and extract the whole folder.
2. Open **Dot.exe**. Keep the DLLs beside it.
3. **Right-click Dot** or click its notification area icon to change size, recenter, mute or quit.

The black background in the demo is for clarity. On your desktop, the space around Dot is transparent and clicks go through to your apps.

<details>
<summary>Windows requirements</summary>

The portable app is unsigned. It uses .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). It does not add itself to startup.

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

[Open Dot](https://itchson.github.io/dot/) and play immediately. Press **F** for full screen and click the black background to show the controls. On a touch screen, drag to stretch and use **Pin** to hold a pose.

[![The browser edition with sound, snapshot and full-screen buttons above Dot and five moods below.](docs/browser.jpg)](https://itchson.github.io/dot/)

## How it works

A 492-point spring mesh drives the surface, eyes and fine strands of fur. The same rig handles a blink, a six-point stretch and the impact of a throw. A local behavior tree chooses what Dot does between gestures. The sound follows the motion, down to the pitch of a stretch.

Both editions run locally after loading. No account or API key is required. Dot reacts to nearby pointer movement without reading the screen, microphone or files in your apps. The site has no analytics scripts.

[Build from source](docs/development.md) · [Explore the rig](docs/development.md#inside-the-rig) · [Report a bug](https://github.com/itchson/dot/issues)

## License and credits

An independent fan project inspired by [OpenAI’s dots](https://openai.com/index/introducing-dots/). This toy is unaffiliated with OpenAI and runs independently of Codex. It has no access to your projects, conversations or account.

The original project code is available under the [MIT License](LICENSE). The voice and effects were made with OpenAI Sound. The license does not grant rights to OpenAI’s mascot, marks or branding. Three.js, Inter and WebView2 retain their respective licenses. Their notices are included with the builds that use them.
