import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config"

// Regenerate icons with: npx @vite-pwa/assets-generator
// The icon art (public/icon.svg) already has its own chalk background, so no padding.
const bg = { background: "#f2f0e6" }
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: bg },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: bg },
  },
  images: ["public/icon.svg"],
})
