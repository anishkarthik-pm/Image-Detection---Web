# PWA Icons

Place your PWA icon files here in the following sizes:

- icon-72.png (72x72)
- icon-96.png (96x96)
- icon-128.png (128x128)
- icon-144.png (144x144)
- icon-152.png (152x152)
- icon-192.png (192x192) - **Required for PWA**
- icon-384.png (384x384)
- icon-512.png (512x512) - **Required for PWA**

## Generate Icons

### Option 1: Using Online Tool

Visit: https://realfavicongenerator.net/
- Upload a square PNG image (1024x1024 recommended)
- Download generated icons
- Extract to this directory

### Option 2: Using ImageMagick

```bash
# Install ImageMagick
# macOS: brew install imagemagick
# Ubuntu: sudo apt-get install imagemagick

# Convert from source image
convert source.png -resize 72x72 icon-72.png
convert source.png -resize 96x96 icon-96.png
convert source.png -resize 128x128 icon-128.png
convert source.png -resize 144x144 icon-144.png
convert source.png -resize 152x152 icon-152.png
convert source.png -resize 192x192 icon-192.png
convert source.png -resize 384x384 icon-384.png
convert source.png -resize 512x512 icon-512.png
```

### Option 3: Simple Script

Create a simple 512x512 icon with your app logo/branding, then use this script:

```bash
#!/bin/bash
# Generate all icon sizes from icon-512.png

for size in 72 96 128 144 152 192 384; do
  convert icon-512.png -resize ${size}x${size} icon-${size}.png
done
```

## Design Guidelines

- Use simple, recognizable design
- High contrast for visibility
- Works well at small sizes
- Consider maskable icon format for Android
- Transparent or solid background
- SVG source recommended for scaling

## Temporary Workaround

Until you create proper icons, the app will work without them. The PWA installation prompt may not appear, but all detection functionality will work normally.

To create a quick placeholder:

```bash
# Create a simple colored square (requires ImageMagick)
convert -size 512x512 xc:#0066ff icon-512.png
convert -size 192x192 xc:#0066ff icon-192.png
```
