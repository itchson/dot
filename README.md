<h1 align="center">Dot</h1>

<p align="center">A fan-made fidget toy for your browser and desktop.</p>

<p align="center">
  <strong><a href="https://itchson.github.io/dot/">Play in your browser</a></strong>
  &nbsp; · &nbsp;
  <strong><a href="https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip">Download Desktop Dot Companion</a></strong>
  &nbsp; · &nbsp;
  <a href="https://github.com/itchson/dot/releases/latest">Release notes</a>
</p>

<p align="center">
  <a href="https://itchson.github.io/dot/"><img width="49%" src="docs/stretch.gif" alt="Dot stretches an eye and cheek, then springs back"><img width="49%" src="docs/spin.gif" alt="Dot winks, spins around and settles"></a>
</p>

Flick Dot across the screen. Pull a cheek and let go to launch it. Leave it alone for a minute and you might catch a yawn.

In the browser, Dot plays on a black stage. On Windows, it floats over your apps. You can click through the space around it, carry it between displays, or leave it asleep in a corner.

## Play

| Gesture | What happens |
| --- | --- |
| Left-drag | Carry Dot. Release in motion to throw, or pause to set it down. |
| Right-drag | Stretch the body or either eye. Release to launch along the pull. |
| Hold **Shift** | Keep up to six stretches pinned. Release Shift to spring back. |
| Click an eye | Wink. |
| Double-click | Spin. |
| **A** or **1**–**4** | Switch between Auto, Calm, Curious, Playful and Sleepy. |
| **M** | Toggle sound. |

**In the browser**, press **F** for full screen. Click the black background to bring back the controls. On a touch screen, drag to stretch and use **Pin** to hold a pose.

## Desktop Dot Companion

1. [Download Desktop Dot Companion for Windows x64](https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip) and extract the whole folder.
2. Open **Dot.exe**. Keep the DLLs beside it.
3. Right-click Dot or click its notification area icon to change size, recenter, mute or quit.

The portable app is unsigned. It uses .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). It does not add itself to startup.

## How it works

A 492-point spring mesh drives the surface, eyes and fine strands of fur. The same rig handles a blink, a six-point stretch and the impact of a throw. A local behavior tree chooses what Dot does between gestures. The sound follows the motion, down to the pitch of a stretch.

Both editions run locally after loading. No account or API key is required. Dot reacts to nearby pointer movement without reading the screen, microphone or files in your apps. The site has no analytics scripts.

[Build from source](docs/development.md) · [Explore the rig](docs/development.md#inside-the-rig) · [Report a bug](https://github.com/itchson/dot/issues)

## License and credits

An independent fan project inspired by [OpenAI’s dots](https://openai.com/index/introducing-dots/). This toy is unaffiliated with OpenAI and runs independently of Codex. It has no access to your projects, conversations or account.

The original project code is available under the [MIT License](LICENSE). The voice and effects were made with OpenAI Sound. The license does not grant rights to OpenAI’s mascot, marks or branding. Three.js, Inter and WebView2 retain their respective licenses. Their notices are included with the builds that use them.
