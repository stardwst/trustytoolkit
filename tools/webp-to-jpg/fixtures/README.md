# WebP sample

`transparent.webp` was made for the specs with libwebp, without loss. It is 64 by 48 pixels. The
pixel at `x` and `y` is red `4x`, green `5y` and blue `xy`, each cut to a byte. Its alpha is 0 in the
first 16 columns, `7x + y` cut to a byte up to column 40, and 255 in the rest.
