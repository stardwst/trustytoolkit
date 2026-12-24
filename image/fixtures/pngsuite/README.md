# PngSuite

Test images for programs that read PNGs, by Willem van Schaik, from
[schaik.com/pngsuite](http://www.schaik.com/pngsuite/) (version of 19 July 2017). [LICENSE](LICENSE) lets
anyone copy, change and hand them out.

They cover every color type and number of bits, interlacing, the ways to store a row, see-through colors,
gamma, and odd sizes. Those that start with `x` are broken and have to be refused.

`pixels.json` has a SHA-256 of the pixels of each of the others: red, green, blue and opacity, 8 bits each,
with 16 bits rounded to the closest number of 8. They were checked against libvips, through sharp, which
gives the same for every one.
