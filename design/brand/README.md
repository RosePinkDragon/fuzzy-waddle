# Brand art

Sources from the Desi Hangman brand pack. Palette: amber `#FFBD46`, dark teal `#18312E`, cream `#FFF3D7`, red-orange `#E05239`.

| File | Used for |
|---|---|
| `icon.svg`, `logo.svg`, `mobile.svg`, `web.svg` | The pack as delivered: app icon, logo and layout mockups. |
| `android-foreground.svg`, `android-monochrome.svg`, `android-background.svg` | Android adaptive icon layers, 1024x1024. The figure sits inside the central 66% safe circle. The monochrome layer is one colour. |
| `ios-figure.svg` | Figure layer of `assets/expo.icon` (Icon Composer file) on a solid amber fill. |

The PNGs in `assets/images/` and `public/` are rendered from these SVGs at their stated sizes. The native icons were checked as pictures only, not on a device or in Xcode.

`public/og-image.png` is the 1200x630 link card: the app icon with the name under it, stacked in the middle 630px so chat apps that crop the card to a square (WhatsApp) show it whole. It is rendered from `icon.svg` on dark teal `#18312E`.
