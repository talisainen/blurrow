# Blurrow

**Face blur for photos.** A desktop program for blurring faces in as few steps as possible.
Drag in a photo, draw around the faces with the mouse and press **Save**: a copy with the faces
blurred appears next to the original. No confirmation dialogs, no settings menus. Made for people
who have a lot of photos to process and want to save time.

![Blurrow](docs/screenshot.jpg)

* Opens **JPEG, PNG and HEIC** (iPhone photos).
* A face is blurred so that it cannot be recognised or "restored" by sharpening. The edges of
  each area are feathered, so they do not stand out in the picture.
* Photos are processed only on your computer; nothing is sent to the internet.
* Runs on Windows 10/11 and macOS 11 or later. The program is about 5 MB.

## Download

| System | File |
|---|---|
| Windows, no installation | [Blurrow-portable.exe](https://github.com/talisainen/blurrow/releases/latest/download/Blurrow-portable.exe) |
| Windows, installer | [Blurrow-setup.exe](https://github.com/talisainen/blurrow/releases/latest/download/Blurrow-setup.exe) |
| macOS (Apple Silicon and Intel) | [Blurrow-mac.dmg](https://github.com/talisainen/blurrow/releases/latest/download/Blurrow-mac.dmg) |

All versions: [Releases](https://github.com/talisainen/blurrow/releases).

* **Windows:** `Blurrow-portable.exe` runs straight away. `Blurrow-setup.exe` installs the
  program and adds it to the Start menu.
* **macOS:** open the `.dmg` and drag **Blurrow** into Applications.

### Warning on first launch
The program is not signed with a paid developer certificate, so the system warns about it.

* **Windows:** "Windows protected your PC" → **More info** → **Run anyway**. Or remove the
  "downloaded from the internet" mark beforehand: right-click the file → **Properties** → tick
  **Unblock**. A copy you build on your own computer shows no warning at all.
* **macOS:** right-click the program → **Open** → **Open**. If macOS says the program "is
  damaged", run `xattr -cr "/Applications/Blurrow.app"` in Terminal.

---

## How to use

There is a short guide in the program itself: the **?** button next to **Open**, or the **F1** key.

### 1. Open a photo
* Drag a JPEG, PNG or HEIC file onto the window, **or**
* press **Open** (Ctrl+O, ⌘O on a Mac), **or** click the empty window.

Opening another photo closes the current one **without saving**.

### 2. Mark the faces
Choose the tool with the switch at the top centre.

* **Free-form** (selected at start; key **F**). Hold down the left mouse button and draw around
  a face. When you let go, the outline closes by itself.
* **Ellipse** (key **E**). Drag from one corner to the other. Hold **Shift** for a circle.

Mark as many areas as you need. Each one is blurred as soon as you release the mouse button.
The yellow dashed lines show the areas' borders. They are shown only on screen and are never
saved. The **Outlines** switch turns them off.

### 3. Correct if needed
* **Delete one area:** **right-click** inside it.
* **Undo the last area:** the **↶** button (Ctrl+Z, ⌘Z on a Mac).
* **Delete all areas:** the bin button.
* **Blur strength** (1–10, default 7): the higher, the less detail is left.
* **Feather %** (0–50 %, default 20 %): the width of the soft edge around an area, as a
  percentage of the area's size.

The sliders change all areas at once, and you see the result on screen.

### 4. Save
Press **Save** (Ctrl+S, ⌘S on a Mac). The program asks nothing:

* the file is saved **in the same folder as the original photo**;
* its name is the original one with **`_blurred`** added, always as JPEG:
  `IMG_0042.HEIC` → `IMG_0042_blurred.jpg`, `party.png` → `party_blurred.jpg`;
* with **Save to _blurred folder** ticked (bottom right, under the file name), the copy goes
  into a **`_blurred`** subfolder of that folder instead:
  `Holiday/IMG_0042.HEIC` → `Holiday/_blurred/IMG_0042_blurred.jpg`. The folder is created if
  it does not exist yet. The box is unticked at first, and the program remembers your choice;
* **the original photo is never changed**;
* a file with the same name (from an earlier save, for example) is replaced;
* the copy carries none of the photo's metadata (EXIF): no location (GPS), date or camera model.

While saving, the button says **Saving…**. Then it turns green for a couple of seconds with
**Saved**, and a notification in the corner of the window shows the full path of the file.

### Keys

| Key | Action |
|---|---|
| F | Free-form tool |
| E | Ellipse tool |
| Shift (while drawing an ellipse) | circle |
| Right mouse button | delete the area under the pointer |
| Ctrl+Z / ⌘Z | undo the last area |
| Ctrl+O / ⌘O | open a photo |
| Ctrl+S / ⌘S | save |
| F1 or ? | help |

---

## How the blur works

An ordinary Gaussian blur only softens a picture, and some of the detail can be recovered. Here
the detail is **destroyed**: the area is shrunk until the face covers only a few "cells" (about
8 across at strength 7), then enlarged back and smoothed. The fine features of the face are
simply no longer there.

The feathering lies **outside** the outlined area. Everything you outlined is fully blurred, and
the transition to the rest of the picture starts beyond the outline. All sizes are relative to
each area's size, so a small face in a group photo and a large one in a portrait are blurred
equally reliably.

---

## Building it yourself

The program is written in TypeScript and React (the interface and the photo processing) and Rust
(the window and file access, through [Tauri](https://tauri.app)).

### Once: preparation

**Windows**
1. Install **Rust**: https://rustup.rs. The installer offers to install *Visual Studio Build
   Tools* with "Desktop development with C++". Accept.
2. Install **Node.js**, the LTS version: https://nodejs.org.
3. In PowerShell, turn on the **pnpm** package manager: `corepack enable`. If that fails with a
   permissions error, run `npm install -g pnpm` instead.

WebView2, the browser engine the program's window runs on, is already part of Windows 10 and 11.

**macOS**
1. `xcode-select --install`: Apple's developer tools.
2. Install **Rust** (https://rustup.rs) and **Node.js** LTS (https://nodejs.org), then run
   `corepack enable`.

### Every time: build
In a terminal, **in the project folder**:

```
pnpm install
pnpm tauri build
```

The first build takes 5–10 minutes, later ones 1–2 minutes.

| System | Result |
|---|---|
| Windows | `src-tauri\target\release\blurrow.exe`, and the installer in `src-tauri\target\release\bundle\nsis\` |
| macOS | `src-tauri/target/release/bundle/macos/Blurrow.app` and `src-tauri/target/release/bundle/dmg/` |

**Trying it out without a build:** `pnpm tauri dev`. The program's window opens, and when you
change and save a file in `src`, the window updates by itself.

---

## Building on GitHub

A Windows program can only be built on Windows, and a Mac program only on a Mac. GitHub can do
the build for whichever system you do not have.

* **GitHub Actions** gives free Windows and macOS computers. What they do is written in
  `.github/workflows/build.yml`: the same `pnpm install` and `pnpm tauri build`.
* A build starts by itself on every change to the `main` branch, or by hand: **Actions** tab →
  **Build** → **Run workflow**. After 10–15 minutes, `Blurrow-windows` and `Blurrow-macos`
  appear at the bottom of the run's page, under **Artifacts**. They are kept for 90 days and
  can only be downloaded by people signed in to GitHub with access to the repository.
* **To publish a version** for the download links above: **Releases** → **Draft a new
  release** → in **Choose a tag** type a new tag such as `v1.1.0` → **Publish release**. The
  build starts, and 10–15 minutes later the three files are attached to the release.

In a private repository the free allowance is 2,000 minutes a month. A Mac minute counts as ten,
so one full build (about 4 minutes on a Mac and 10 on Windows) uses about 50 minutes, enough for
about 40 builds a month. Public repositories have no limit.

---

## Project layout

| Path | Contents |
|---|---|
| `src/App.tsx` | the program's screen: panels, buttons, drawing with the mouse |
| `src/Help.tsx` | the help window |
| `src/engine/blur.ts` | the blur algorithm |
| `src/engine/image-io.ts` | opening JPEG/PNG/HEIC and writing JPEG |
| `src/platform.ts` | talking to the system: reading a file, saving, drag and drop, the Open dialog |
| `src/components/liquid-glass/` | the glass interface elements from the Liquid Glass UI library, copied unchanged |
| `src-tauri/src/lib.rs` | the Rust part: reading and writing files |
| `src-tauri/tauri.conf.json` | name, window size, icons, installer formats |
| `app-icon.png` | the source icon. After changing it, run `pnpm tauri icon app-icon.png` |

## Limitations

* The glass effect needs WebGL2 (Windows 10/11, macOS 12 and later). Without it the elements
  are drawn plainly, and the program works as usual.
* iPhone HEIC photos are taken in a wide colour space (Display P3). The decoder converts them
  to ordinary sRGB, so the saved copy can look slightly less saturated than the original. JPEG
  and PNG are not affected.
* From a HEIC file holding several pictures (a burst, for example), the primary picture is opened.

## Licence

Blurrow is free and open source under the [MIT licence](LICENSE), © 2026 Aleksei Talisainen:
you may use, copy, change and share it, also commercially, as long as the copyright notice stays.

### Parts used

* Glass elements: [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass),
  © Bilal Abdullah Gürşen, MIT licence (`src/components/liquid-glass/LICENSE`).
* HEIC decoder: [libheif-js](https://github.com/catdad-experiments/libheif-js) / libheif,
  LGPL-3.0 licence.
* The program's window: [Tauri](https://tauri.app), MIT / Apache-2.0 licences.
