# Acorn Electron emulator

A browser-based 32 KB Acorn Electron emulator. It models the NMOS 6502, Electron memory map, keyboard matrix, ULA interrupts, modes 0–6, single-channel sound and standard UEF tape playback.

## Run locally

Use Node.js 22 or newer. There are no package dependencies.

```sh
node build.mjs
```

Open `dist/index.html` in a modern browser. The build runs offline checks first. To run them separately, use `node --test test.mjs`.

## Try it

- In the built-in demo, hold Space to change the palette and switch on sound to hear the note.
- Choose **Start BASIC** and load Electron OS and BASIC II. At the prompt try `PRINT 6*7`.
- Choose **Library** to run a program. **Back to BASIC** restores the suspended session. **URL or file** accepts HTTPS links, text listings, SSD and ADF discs, standard UEF tapes, gzipped tapes and ZIPs containing one program.
- In **Library → Classics**, choose **Run** for Chuckie Egg or Repton. These entries use the Stairway to Hell [Chuckie Egg](https://www.stairwaytohell.com/electron/c.html) and [Repton](https://www.stairwaytohell.com/electron/r.html) Electron cassettes via the [JSBeeb archive mirror](https://github.com/mattgodbolt/jsbeeb/blob/main/tools/README-sth-mirror.md). Press S then 1 in Chuckie Egg, or wait for the Space prompt in Repton.
- **Use my tape** overrides the online edition with a personal tape in this browser. Choose **Change tape → Forget saved tape** to restore the online edition. Clearing downloads leaves personal tapes alone.
- F12 sends Break, Tab sends Func and End sends Copy. Shift + Func toggles Caps Lock. The on-screen keyboard also works with touch.

The demo and Strings sample are included. Acorn firmware and third-party games are external. Use software you have permission to run. The browser can fetch ROMs and catalogue entries on request and checks the published files against stored SHA-256 values. Local tapes stay in the browser. If a host blocks direct loading, use a local file.

## PRISM

[Play the demo](https://acorn-electron.pages.dev/#prism) or choose **Play PRISM** below the display. It runs offline. The original power-on demo is unchanged. PRISM contains rapidly changing patterns. Sound is optional. Space or **Next scene** skips ahead, Break restarts the show and **Exit PRISM** restores the suspended machine, tape and speed.

The assembler in `src/prism.js` builds two 16 KB images, one for the paged ROM at &8000 and one for the OS socket at &C000. All seven scenes run in Mode 2. The CPU handles screen decompression, drawing, keyboard scanning and the single-channel score. A display-end interrupt plays the music even when a new scene is unpacking. Each scene lasts 512 video frames plus setup time.

| Scene | Technique |
| --- | --- |
| Ringrise | Timed palette changes behind a compressed title picture |
| Slipstream | Mirrored tunnel with animated depth bands |
| Double helix | Sine lookup tables and a ring of old point addresses |
| Plasma | A new palette every two scanlines |
| Midnight run | Shared colour cycles for windows, reflections and road stripes |
| Afterimage | Twelve line segments per cube with four overlapping bitplanes |
| World tour | Rotating checks and a sine scroller built from shifted glyph columns |

The production targets this emulator. Raster alignment and audio on a physical Electron are unverified. The demo replaces both firmware images and is not a BASIC program or a sideways ROM extension.

## Stairway to Hell

**Library → Archive** groups 958 external ZIPs into 758 entries. Set the filter to **Games** for 600 titles and compilations. Search by title, publisher or program inside a collection, then select an edition and press **Run**. For example, searching for Manic Mole selects it within Triple Decker 1. **Tape contents** starts a fresh machine at a named file. Data blocks may require the original program.

The [Electron archive](https://www.stairwaytohell.com/electron/homepage.html) is accessed through the [JSBeeb mirror](https://github.com/mattgodbolt/jsbeeb/blob/main/tools/README-sth-mirror.md). The main games index covers 656 ZIPs with 741 UEF files. The extra index includes educational and leisure software, cover tapes, 117 DFS discs and 20 ADFS discs. Alternate file exports, stand-alone data packs, utility collections and most non-game software are omitted. The static indexes hold metadata only. Each ZIP is fetched on demand and its digest checked before extraction.

Compatibility varies. Timing, sound and raster effects are approximate. Try a different release or disable fast tape loading if necessary. Some tapes, including Sphinx Adventure, can report BASIC errors. SSD and old-map ADF support is read-only and handles common MOS file calls. Direct controller access, full expansion hardware and cassette recording through the OS are unsupported. **Save UEF** exports a numbered BASIC program from &0E00.

## Cloudflare Pages

The intended [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) uses the following settings.

| Setting | Value |
| --- | --- |
| Project | `acorn-electron` |
| Production branch | `master` |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `node build.mjs` |
| Build output directory | `dist` |

With production deployments enabled, each push to the production branch triggers a build. Only the generated HTML and Pages response headers are published. No Cloudflare credentials are needed in the repository.

## Source

- `src/cpu.js` and `src/hardware.js` implement the processor and machine.
- `src/tape.js` and `src/fast.js` implement cassette I/O and accelerated loading.
- `src/disc.js` handles read-only disc images and MOS file calls.
- `src/games.js`, `src/extras.js` and `src/archive.js` index and group archive releases.
- `src/demo.js` generates the offline demo ROM.
- `src/catalogue.js`, `src/classics.js` and `src/library.js` define and load software.
- `src/page.html` and `src/ui.js` implement the interface.

Hardware references include the [Electron Service Manual](https://chrisacorns.computinghistory.org.uk/docs/Acorn/Manuals/Acorn_ElectronSM.pdf) and [MAME's Electron ULA implementation](https://github.com/mamedev/mame/blob/master/src/mame/acorn/electron_ula.cpp). The CPU has also been tested with [Klaus Dormann's 6502 functional test](https://github.com/Klaus2m5/6502_65C02_functional_tests).
