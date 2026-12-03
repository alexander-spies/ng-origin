# ng-origin brand assets

A flat, precise identity: a magenta shield around a location pin with a crosshair and a magenta origin point.

## Files

- `logo-horizontal-light.svg`, `logo-horizontal-dark.svg`: horizontal lockups
- `logo-stacked-light.svg`, `logo-stacked-dark.svg`: stacked lockups
- `logo-monochrome-black.svg`, `logo-monochrome-white.svg`: single-color lockups
- `logo-symbol.svg`: the symbol alone, with PNG renders `logo-symbol-512.png` and `logo-symbol-32.png`
- `logo-symbol-dark.svg`: the symbol alone for dark surfaces, with a white pin and crosshair
- `favicon.svg`: the symbol as the page's favicon, with a dark pin and crosshair that turn white when the browser
  prefers a dark color scheme; `logo-symbol-32.png` is the fallback
- `banner-light.svg`, `banner-dark.svg`: README banners, 1280 × 320
- `how-it-works-light.svg`, `how-it-works-dark.svg`: the workflow graphic, 1600 × 700
- `social-preview.svg`, `social-preview.png`: GitHub social preview, 1280 × 640
- `palette.css`: the brand colors as custom properties, see [PALETTE.md](PALETTE.md)
- [FONTS.md](FONTS.md): the fonts used and their license

## Usage

- Use the light variants on white or light surfaces and the dark variants on `#0D1117` or other dark surfaces.
- Keep clear space around the symbol of at least a quarter of its width.
- Minimum sizes: 180 px wide for the horizontal lockup, 24 × 24 px for the symbol alone.

## Typography

The wordmark is Inter Display SemiBold. All other text in these files is set in Inter and, for code and origin blocks,
JetBrains Mono. Every text is converted to outlined paths, so the files render the same everywhere without loading a
font.

## Core colors

- Origin Magenta: `#FF00C8`
- Origin Ink: `#1A1A1A`
- GitHub Dark: `#0D1117`
- White: `#FFFFFF`

The full palette with roles and contrast ratios is in [PALETTE.md](PALETTE.md).
