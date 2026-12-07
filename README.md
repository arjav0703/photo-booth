# MXW01 Photo Booth

Small photobooth project for the MXW01 thermal cat printer.

It has a simple web page that uses your laptop camera, lets you take a photo (with a 3s timer), preview it, and then print it on the thermal printer. It also supports photo strips (takes multiple shots and prints them one by one).

This is adapted from https://github.com/jeremy46231/MXW01-catprinter/ and uses the same printer code from this repo.

![Cat Printer](./media/hackoclock.jpg)

## Setup

You’ll need Python 3.10+.

```bash
# install deps (uv recommended)
uv sync

# or if you already have the venv in this repo
source .venv/bin/activate
```

## Run the photobooth

```bash
.venv/bin/python app.py
```

Then open `http://127.0.0.1:8080` in your browser.

Make sure the printer is on and nearby. The app will try to auto-discover it over Bluetooth (you can also pass a device name/address in the UI settings).

## How to use

- **Start camera** and allow camera access
- Pick **Ratio** (Portrait is default, Landscape optional)
- Click **Start 3s timer** (or **Snap now**) to capture
- Check the preview, then hit **Print photo**
- For strips: choose `2/3/4 photos`, click **Start strip**, then print when ready

You can also tweak dithering/intensity in “Printer settings” if the print looks too light/dark.

## CLI (original script)

You can still print an image directly from the terminal:

```bash
.venv/bin/python print.py path/to/image.png --show-preview
```

Use `--help` to see all options.

## Notes

- The printer is black & white thermal, so photos are dithered for best results.
- On macOS, Bluetooth permissions may be needed for the terminal/python app.
- Protocol notes are in [PROTOCOL.md](./PROTOCOL.md) if you’re curious.
