# ClipManager

A Windows desktop app that uploads clips from your PC to Instagram Reels, TikTok and YouTube Shorts, with
upload progress, scheduling, account stats and a preview that shows the clip as it will appear on a phone
or a PC, with or without each app's on-screen UI.

Built with Tauri 2 (Rust backend, React + TypeScript frontend). The installer is a per-user NSIS setup
(no admin rights needed).

## Build

Requirements: Node 20+, Rust (the `stable-x86_64-pc-windows-msvc` toolchain, pinned in
`src-tauri/rust-toolchain.toml`), Visual Studio Build Tools with the C++ workload.

```powershell
npm install
npm run tauri dev      # run in development
npm run tauri build    # installer: src-tauri\target\release\bundle\nsis\ClipManager_1.0.0_x64-setup.exe
```

## Releasing an update

Installed copies check GitHub Releases at start and every 6 hours, and show
"Update available → Update now" in the sidebar. To ship a new version:

```powershell
npm run release -- patch "Fixed the TikTok caption limit" "Faster thumbnails"   # or minor / major
```

This bumps the version, commits, and pushes a tag whose notes become the release notes (the app shows
them in the update prompt). The tag starts `.github/workflows/release.yml`, which builds the installer
on GitHub, signs the update with the `TAURI_SIGNING_PRIVATE_KEY` secret and publishes the release with
`latest.json`.

The signing key lives in `%USERPROFILE%\.tauri\clipmanager.key` (never in the repo). **Back it up**: if
it's lost, installed copies can't accept updates any more and everyone has to reinstall once.

## How it works

| | Instagram | TikTok | YouTube |
|---|---|---|---|
| Sign-in | Access token from the Meta app dashboard, renewed weekly (60-day life) | Browser sign-in (Login Kit for Desktop, PKCE) | Browser sign-in (Google desktop OAuth, PKCE) |
| Upload | Resumable reel container → `rupload.facebook.com` → `media_publish` | Content Posting API, one chunk up to 64 MB, 10 MB chunks above; direct post or send to drafts | Resumable upload, 8 MB chunks |
| Schedule | Sent by ClipManager at the time | Sent by ClipManager at the time | Uploaded now, YouTube publishes at the time (`publishAt`) |
| Stats | Followers, posts, likes, views per post | Followers, likes, videos, views per video | Subscribers, views, videos, likes per video |

- Tokens are stored in Windows Credential Manager (`ClipManager/<platform>-access|refresh`), everything
  else in `%APPDATA%\com.clipmanager.app\state.json`.
- Sign-in redirect: `http://127.0.0.1:47615/callback` (register it in the TikTok app; Google desktop
  clients accept loopback addresses on their own).
- Closing the window keeps the app in the tray so scheduled Instagram/TikTok posts still go out. The
  "Start with Windows" option launches it minimised.
- The TikTok posting form follows TikTok's content sharing guidelines: creator info is fetched each time,
  privacy has no default, comment/duet/stitch start unticked and are greyed out when the creator disabled
  them, and commercial-content disclosure is offered.

## Platform limits to know

- **YouTube:** an API project may upload 100 videos a day by default, shared by everyone using its keys
  (raising that needs Google's audit; uploads can be public without one since 2 November 2026). With the
  consent screen in "Testing", Google expires the sign-in every 7 days; set it to "In production".
- **TikTok:** until TikTok audits the app, direct posts are private ("Only me"), the TikTok account must
  be private while posting, and at most 5 accounts can post per day. "Send to TikTok drafts" avoids that.
- **Instagram:** only Professional (Creator/Business) accounts can publish through the API.

## Code map

- `src-tauri/src/youtube.rs`, `tiktok.rs`, `instagram.rs`: sign-in, upload and stats per platform
- `src-tauri/src/queue.rs`: background worker, token refresh
- `src-tauri/src/net.rs`: progress-reporting upload bodies, chunk reading
- `src-tauri/src/commands.rs`: everything the UI calls
- `src/components/Preview.tsx`: phone/PC preview with app UI and safe zones
- `src/components/Inspector.tsx`: per-clip composer
