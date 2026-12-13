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
- Choose **Library** to run a program. **Back to BASIC** restores the suspended session. **URL or file** accepts HTTPS links, text listings, standard UEF tapes, gzipped tapes and ZIPs containing one program.
- In **Library → Classics**, choose **Run** for Chuckie Egg or Repton. These entries use the Stairway to Hell [Chuckie Egg](https://www.stairwaytohell.com/electron/c.html) and [Repton](https://www.stairwaytohell.com/electron/r.html) Electron cassettes via the [JSBeeb archive mirror](https://github.com/mattgodbolt/jsbeeb/blob/main/tools/README-sth-mirror.md). Press S then 1 in Chuckie Egg, or wait for the Space prompt in Repton.
- **Use my tape** overrides the online edition with a personal tape in this browser. Choose **Change tape → Forget saved tape** to restore the online edition. Clearing downloads leaves personal tapes alone.
- F12 sends Break, Tab sends Func and End sends Copy. Shift + Func toggles Caps Lock. The on-screen keyboard also works with touch.

The demo and Strings sample are included. Acorn firmware and third-party games are external. Use software you have permission to run. The browser can fetch ROMs and catalogue entries on request and checks the published files against stored SHA-256 values. Local tapes stay in the browser. If a host blocks direct loading, use a local file.

Timing, sound and raster effects are approximate. Special cassette loaders, OS-level cassette recording, disks and expansion hardware are unsupported. **Save UEF** exports a numbered BASIC program from &0E00.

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
- `src/demo.js` generates the offline demo ROM.
- `src/catalogue.js`, `src/classics.js` and `src/library.js` define and load software.
- `src/page.html` and `src/ui.js` implement the interface.

Hardware references include the [Electron Service Manual](https://chrisacorns.computinghistory.org.uk/docs/Acorn/Manuals/Acorn_ElectronSM.pdf) and [MAME's Electron ULA implementation](https://github.com/mamedev/mame/blob/master/src/mame/acorn/electron_ula.cpp). The CPU has also been tested with [Klaus Dormann's 6502 functional test](https://github.com/Klaus2m5/6502_65C02_functional_tests).
