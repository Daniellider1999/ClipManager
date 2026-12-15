<p align="center">
  <img src="docs/readme/banner.webp" alt="ClipManager: post your clips to Reels, TikTok and Shorts from one Windows app" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Daniellider1999/ClipManager/releases/latest"><img src="https://img.shields.io/github/v/release/Daniellider1999/ClipManager?style=for-the-badge&label=version&color=FB7C90&labelColor=1b1030" alt="Latest version"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-7C9CFF?style=for-the-badge&labelColor=1b1030" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-2DCDB8?style=for-the-badge&labelColor=1b1030" alt="Built with Tauri 2, Rust and React">
  <img src="https://img.shields.io/badge/license-MIT-A6DC4A?style=for-the-badge&labelColor=1b1030" alt="MIT license">
</p>

> [!WARNING]
> **ClipManager is no longer maintained (December 2026).** Development has stopped and the app's Google, TikTok and
> Meta connections have been shut down, so signing in to the platforms from the released app no longer works.
> The code stays here under the MIT license for anyone who wants to learn from it or run it with their own API keys.
> If you just want to post clips to several platforms, look at an actively maintained tool such as
> [Postiz](https://github.com/gitroomhq/postiz-app).

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#current-limits">Current limits</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#for-developers">For developers</a>
</p>

---

ClipManager is free and open source. It takes the videos on your PC and posts them to **Instagram Reels**, **TikTok** and **YouTube Shorts**.
Write the caption once, check how the clip will look in each app, then post it right away or plan it for later.
Uploads go straight from your computer to the platforms, with no ClipManager server in between.

## Features

### See it before you post it

Preview a clip on a phone or a PC with each app's buttons and caption on top. Turn on **safe zones** to see
which parts of the picture will be covered.

<img src="docs/readme/phones.webp" alt="The same clip previewed as an Instagram Reel, a TikTok, a YouTube Short, and with safe zones marked" width="100%">

### One clip, three platforms

Pick a clip, tick the platforms and write one shared caption, or a different one for each. ClipManager warns you
when a clip is too long or has the wrong shape for a platform.

<img src="docs/readme/library.webp" alt="Library with a grid of clips and the posting panel" width="100%">

### Plan ahead and keep track

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/readme/home.webp" alt="Home dashboard"><br><b>Dashboard</b><br>What's next, how often you post and where every clip stands. Choose, reorder and resize the tiles.</td>
    <td width="50%" valign="top"><img src="docs/readme/calendar.webp" alt="Calendar view"><br><b>Calendar</b><br>Planned and posted clips by day, coloured by platform.</td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/board.webp" alt="Board view"><br><b>Board</b><br>Follow clips from Inbox to Published, with failed uploads in their own column.</td>
    <td valign="top"><img src="docs/readme/queue.webp" alt="Upload queue"><br><b>Upload queue</b><br>Live progress, speed and time left. Cancel or retry any upload.</td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/insights.webp" alt="Insights page"><br><b>Insights</b><br>Followers, views, likes and comments for your latest videos.</td>
    <td valign="top"><img src="docs/readme/light.webp" alt="Light theme"><br><b>Your look</b><br>Dark, midnight or light theme, six accent colours and three navigation layouts.</td>
  </tr>
</table>

<sub>Screenshots show demo data.</sub>

### And also

- 📁 **Watch folder:** new videos in a folder you choose appear in the library on their own
- 🖱️ **Drag and drop** for MP4, MOV, M4V and WebM files
- 🌙 **Runs in the tray**, so planned posts still go out after you close the window
- 🔄 **Updates itself** with one click when a new version is out
- 🌍 **English and German**

## Getting started

1. **Download** the `.exe` from the [latest release](https://github.com/Daniellider1999/ClipManager/releases/latest) and run it. It doesn't need admin rights.
   Windows may warn about an unknown publisher, because the installer isn't code-signed: click **More info**, then **Run anyway**.
2. **Connect** your accounts on the **Accounts** page. Sign-in happens in your browser, and you only need the platforms you use.
3. **Import** clips by dragging them in, or set a watch folder.
4. **Post now or schedule.** Keep ClipManager running (the tray is fine) for planned Instagram and TikTok posts.
   YouTube gets the video right away and publishes it at the planned time itself.

## Current limits

ClipManager is new, and the platforms are still reviewing it. The **Accounts** page in the app always shows the current state.

| | What works today | What to know |
|---|---|---|
| **YouTube** | Public, unlisted and private uploads | Google shows an "unverified app" warning at sign-in. All users together share 100 uploads a day. |
| **TikTok** | Sending clips to your TikTok drafts, to finish in the TikTok app | Sign-in isn't open to every account yet. Posting directly needs a private account, and only you can see the post. |
| **Instagram** | Public Reels | Invited testers only, with a Creator or Business account. The app walks you through the setup. |

## Privacy

- Your videos, captions and statistics stay on your PC and go only to the platforms you connect.
- Sign-ins are kept in **Windows Credential Manager**.
- There is no tracking, no advertising and no ClipManager account.

Read the full [Privacy Policy](https://daniellider1999.github.io/ClipManager/privacy.html) and
[Terms of Service](https://daniellider1999.github.io/ClipManager/terms.html).

## Help

Found a bug or have an idea? [Open an issue](https://github.com/Daniellider1999/ClipManager/issues) and include your
version (Settings › About) and the error message, if there was one.

---

## For developers

Built with [Tauri 2](https://tauri.app): a Rust backend and a React + TypeScript interface.

```mermaid
flowchart LR
  A[Your clips] --> B[ClipManager<br>on your PC]
  B --> C[Upload queue]
  C --> D[Instagram Reels]
  C --> E[TikTok]
  C --> F[YouTube Shorts]
  D & E & F -. statistics .-> B
```

### Build it yourself

You need Node 20+, Rust (the `stable-x86_64-pc-windows-msvc` toolchain, pinned in `src-tauri/rust-toolchain.toml`) and
Visual Studio Build Tools with the C++ workload.

```powershell
npm install
npm run tauri dev      # run in development
npm run tauri build    # installer: src-tauri\target\release\bundle\nsis\
```

The repository doesn't contain API keys. In your own build, add your Google and TikTok keys under
**Accounts › Use your own API keys**, and connect Instagram with an access token.

<details>
<summary><b>How each platform works</b></summary>

| | Instagram | TikTok | YouTube |
|---|---|---|---|
| Sign-in | Facebook Login for Business, or an access token | Login Kit for Desktop (PKCE) | Google desktop OAuth (PKCE) |
| Upload | Resumable reel container, then `media_publish` | Content Posting API: one chunk up to 64 MB, 10 MB chunks above; direct post or drafts | Resumable upload, 8 MB chunks |
| Schedule | Sent by ClipManager at the time | Sent by ClipManager at the time | Uploaded right away, published by YouTube (`publishAt`) |

- Tokens are stored in Windows Credential Manager (`ClipManager/<platform>-access|refresh`), everything else in
  `%APPDATA%\com.clipmanager.app\state.json`.
- The sign-in redirect is `http://127.0.0.1:47615/callback`. Register it in your TikTok app; Google desktop clients accept
  loopback addresses on their own.
- The TikTok form follows TikTok's content sharing guidelines: creator info is fetched each time, privacy has no default,
  interaction options start unticked, and commercial content can be disclosed.

</details>

<details>
<summary><b>Code map</b></summary>

| Path | What it does |
|---|---|
| `src-tauri/src/youtube.rs`, `tiktok.rs`, `instagram.rs` | Sign-in, upload and statistics per platform |
| `src-tauri/src/queue.rs` | Background worker and token refresh |
| `src-tauri/src/net.rs` | Upload progress and chunk reading |
| `src-tauri/src/commands.rs` | Everything the interface calls |
| `src/views/` | The app's pages |
| `src/components/Preview.tsx` | Phone and PC preview with app UI and safe zones |
| `src/components/Inspector.tsx` | Posting panel for a clip |

</details>

<details>
<summary><b>Releasing an update</b></summary>

Installed copies check GitHub Releases at start and every 6 hours. To ship a new version:

```powershell
npm run release -- patch "Fixed the TikTok caption limit" "Faster thumbnails"   # or minor / major
```

This bumps the version, commits and pushes a tag whose notes become the release notes. The tag starts
`.github/workflows/release.yml`, which builds the installer, signs the update with the `TAURI_SIGNING_PRIVATE_KEY` secret
and publishes the release with `latest.json`.

The signing key lives in `%USERPROFILE%\.tauri\clipmanager.key`, never in the repo. **Back it up:** without it, installed
copies can't accept updates and everyone has to reinstall once.

</details>

## License

[MIT](LICENSE): use, change and share the code freely, as long as you keep the copyright notice.

---

<p align="center"><sub>ClipManager is an independent project. It is not affiliated with or endorsed by Meta, Instagram, TikTok, Google or YouTube.</sub></p>
