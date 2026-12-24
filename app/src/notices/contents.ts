import type { FullText } from "./terms.ts"

/** Someone's work that is part of something else. */
export type Work = {
  name: string
  version?: string
  /** SPDX identifiers, joined by "AND". Where the authors offer a choice, the one that is used. */
  license: string
  /** Needed where the text doesn't say it. */
  copyright?: string[]
  source: string
  /** A file in `texts`, or with a leading "./" in the package itself. */
  text?: string
  /** Instead of `text`, one that several works share. */
  shared?: FullText
  /** The files it is in, below the package's folder. */
  files?: string[]
}

/** What an npm package doesn't say about itself, or says wrongly. */
export type Contents = Partial<Pick<Work, "license" | "copyright" | "source" | "files">> & {
  /** The version somebody looked into. Another one fails the build until somebody looks again. */
  reviewed: string
  works?: Work[]
}

const github = (path: string) => `https://github.com/${path}`

const emscripten = (version?: string): Work => ({
  name: "Emscripten's runtime, with musl and LLVM's libraries",
  version,
  license: "MIT AND Apache-2.0 WITH LLVM-exception",
  source: github("emscripten-core/emscripten"),
  shared: "emscripten",
})

const rust: Work = {
  name: "Rust's standard library",
  license: "MIT AND Unicode-3.0",
  source: github("rust-lang/rust"),
  shared: "rust",
}

const jpegCredit = "This software is based in part on the work of the Independent JPEG Group."

/**
 * What is inside of packages: libraries compiled to WebAssembly, copied code, and fonts. The list
 * comes from their sources, file by file, and from the names left in the compiled files. A library's
 * own LICENSE can leave out what single files say. Every font, WebAssembly
 * or data file that reaches the browser has to be in somebody's `files`.
 */
export const contents: Record<string, Contents> = {
  "@cantoo/pdf-lib": {
    reviewed: "2.11.1",
    works: [
      {
        name: "Decoders and encryption from pdf.js",
        license: "Apache-2.0",
        copyright: ["Copyright 2012 Mozilla Foundation", "Copyright 1996-2003 Glyph & Cog, LLC"],
        source: github("mozilla/pdf.js"),
      },
      {
        name: "Font metrics from @pdf-lib/standard-fonts and Adobe",
        license: "MIT AND APAFML",
        source: github("Hopding/standard-fonts"),
        text: "afm",
        files: ["es/packages/standard-fonts/*.compressed.json"],
      },
      { name: "UPNG.js", license: "MIT", source: github("photopea/UPNG.js"), text: "UPNG.js" },
      {
        name: "SVG paths from PDFKit",
        license: "MIT",
        source: github("foliojs/pdfkit"),
        text: "pdfkit",
      },
      {
        name: "base64-arraybuffer",
        license: "MIT",
        source: github("niklasvh/base64-arraybuffer"),
        text: "base64-arraybuffer",
      },
    ],
  },
  "@fontsource-variable/google-sans": {
    reviewed: "5.3.5",
    // The package runs its two lines together. This one is in the font files.
    copyright: [
      "Copyright 2025 The Google Sans Project Authors (github.com/googlefonts/googlesans)",
    ],
    source: github("googlefonts/googlesans"),
    files: ["files/*.woff2"],
  },
  "@fontsource/caveat": {
    reviewed: "5.3.1",
    source: github("googlefonts/caveat"),
    files: ["files/*.woff"],
  },
  "@jsquash/jpeg": {
    reviewed: "1.6.0",
    copyright: ["Copyright 2023 jamsinclair", "Copyright 2020 Google Inc."],
    source: github("jamsinclair/jSquash"),
    files: ["codec/dec/mozjpeg_dec.wasm", "codec/enc/mozjpeg_enc.wasm"],
    works: [
      {
        name: "MozJPEG, with libjpeg-turbo",
        version: "3.3.1",
        license: "IJG AND BSD-3-Clause AND Zlib",
        copyright: [
          jpegCredit,
          "Copyright (C) 2009-2017 D. R. Commander",
          "Copyright (C) 2011-2016 Siarhei Siamashka",
          "Copyright (C) 2015-2016 Matthieu Darbois",
          "Copyright (C) 2015 Google, Inc.",
          "Copyright (C) 2014 Mozilla Corporation",
          "Copyright (C) 2013-2014 MIPS Technologies, Inc.",
          "Copyright (C) 2013 Linaro Limited",
          "Copyright (C) 2009-2011 Nokia Corporation and/or its subsidiary(-ies)",
          "Copyright (C) 2009 Pierre Ossman for Cendio AB",
          "Copyright (C) 1999-2006 MIYASAKA Masaru",
          "Copyright (C) 1991-2016 Thomas G. Lane, Guido Vollbeding",
        ],
        source: github("mozilla/mozjpeg"),
        text: "mozjpeg",
      },
      emscripten("3.1.57"),
    ],
  },
  "@jsquash/oxipng": {
    reviewed: "2.3.0",
    copyright: ["Copyright 2023 jamsinclair", "Copyright 2020 Google Inc."],
    source: github("jamsinclair/jSquash"),
    files: ["codec/pkg/squoosh_oxipng_bg.wasm"],
    works: [
      {
        name: "OxiPNG",
        version: "9.1.1",
        license: "MIT",
        source: github("shssoichiro/oxipng"),
        text: "oxipng",
      },
      {
        name: "libdeflate",
        version: "1.20",
        license: "MIT",
        source: github("ebiggers/libdeflate"),
        text: "libdeflate",
      },
      {
        name: "libdeflater and libdeflate-sys",
        version: "1.20.0",
        license: "Apache-2.0",
        copyright: ["By Adam Kewley"],
        source: github("adamkewley/libdeflater"),
      },
      {
        name: "Smaller Rust crates",
        license: "MIT",
        source: "https://crates.io",
        text: "oxipng-crates",
      },
      rust,
    ],
  },
  "@jsquash/webp": {
    reviewed: "1.5.0",
    copyright: ["Copyright 2023 jamsinclair", "Copyright 2020 Google Inc."],
    source: github("jamsinclair/jSquash"),
    files: ["codec/dec/webp_dec.wasm", "codec/enc/webp_enc_simd.wasm"],
    works: [
      {
        name: "libwebp",
        version: "1.1.0, commit d2e245e",
        license: "BSD-3-Clause",
        source: "https://chromium.googlesource.com/webm/libwebp",
        text: "libwebp",
      },
      // Nothing says which one. The script around the decoder has a form that only these write.
      emscripten("3.1.31 to 3.1.36"),
    ],
  },
  culori: {
    reviewed: "4.0.2",
    works: [
      {
        name: "Okhsl and Okhsv",
        license: "MIT",
        source: "https://bottosson.github.io/posts/colorpicker/",
        text: "okhsl",
      },
    ],
  },
  fflate: {
    reviewed: "0.8.4",
    works: [
      {
        name: "Parts like those in UZIP.js",
        license: "MIT",
        source: github("photopea/UZIP.js"),
        text: "UZIP.js",
      },
    ],
  },
  "libheif-js": {
    reviewed: "1.23.7",
    // The package's label leaves open whether later versions are allowed. The sources allow them.
    license: "LGPL-3.0-or-later",
    copyright: [
      "Copyright (c) 2017-2026 Dirk Farin",
      "Copyright (c) 2013-2015 struktur AG, Dirk Farin, Joachim Bauch",
    ],
    source: github("catdad-experiments/libheif-emscripten/tree/v1.23.7"),
    files: ["libheif-wasm/libheif.wasm"],
    works: [
      {
        name: "libheif",
        version: "1.23.7",
        license: "LGPL-3.0-or-later",
        copyright: [
          "Copyright (c) 2017-2026 Dirk Farin",
          "Copyright (c) 2023-2026 Brad Hards",
          "Copyright (c) 2023 Devon Sookhoo",
        ],
        source: github("strukturag/libheif/tree/v1.23.7"),
      },
      {
        name: "libde265",
        version: "1.0.15",
        license: "LGPL-3.0-or-later",
        copyright: [
          "Copyright (c) 2013-2015 struktur AG, Dirk Farin, Joachim Bauch",
          "Copyright (c) 2013 openHEVC contributors",
        ],
        source: github("strukturag/libde265/tree/v1.0.15"),
      },
      emscripten("3.1.61"),
    ],
  },
  "libimagequant-wasm": {
    reviewed: "0.5.0",
    // The label, MIT, is only about the code around the library.
    license: "MIT AND GPL-3.0-or-later",
    source: github("akshetpandey/libimagequant-wasm/tree/v0.5.0"),
    files: ["dist/wasm/libimagequant_wasm_bg.wasm"],
    works: [
      {
        name: "libimagequant",
        version: "4.4.1",
        license: "GPL-3.0-or-later AND HPND",
        copyright: [
          "© 2009-2018 by Kornel Lesiński",
          "© 1989, 1991 by Jef Poskanzer",
          "© 1997, 2000, 2002 by Greg Roelofs",
        ],
        source: github("ImageOptim/libimagequant/tree/4.4.1"),
        text: "libimagequant",
      },
      {
        name: "Smaller Rust crates",
        license: "MIT",
        source: "https://crates.io",
        text: "libimagequant-crates",
      },
      rust,
    ],
  },
  mupdf: {
    reviewed: "1.28.6",
    copyright: ["Copyright (C) 2004-2026 Artifex Software, Inc."],
    source: github("ArtifexSoftware/mupdf/tree/1.28.6"),
    files: ["dist/mupdf-wasm.wasm"],
    works: [
      {
        name: "FreeType",
        version: "2.14.3",
        license: "FTL AND MIT",
        copyright: [
          "Portions of this software are copyright © 2026 The FreeType Project (www.freetype.org). All rights reserved.",
          "Copyright 2000 Computing Research Labs, New Mexico State University",
          "Copyright 2001-2015 Francesco Zappa Nardelli",
          "Copyright 2006-2014 Adobe Systems Incorporated",
          "Copyright 2013 by Google, Inc.",
        ],
        source: "https://freetype.org",
        text: "freetype",
      },
      {
        name: "HarfBuzz",
        version: "13.0.1",
        license: "MIT-Modern-Variant AND MIT AND ISC AND Unicode-3.0",
        source: github("harfbuzz/harfbuzz"),
        text: "harfbuzz",
      },
      {
        name: "Little CMS, as changed by Artifex",
        license: "MIT AND softSurfer",
        source: github("ArtifexSoftware/thirdparty-lcms2"),
        text: "lcms2",
      },
      {
        name: "libjpeg",
        version: "10",
        license: "IJG",
        copyright: [jpegCredit, "Copyright (C) 1991-2026, Thomas G. Lane, Guido Vollbeding"],
        source: "https://ijg.org",
        text: "libjpeg",
      },
      {
        name: "OpenJPEG",
        version: "2.5.4",
        license: "BSD-2-Clause",
        source: github("uclouvain/openjpeg"),
        text: "openjpeg",
      },
      {
        name: "jbig2dec",
        version: "0.20",
        license: "AGPL-3.0-or-later",
        copyright: ["Copyright (C) 2001-2023 Artifex Software, Inc."],
        source: github("ArtifexSoftware/jbig2dec"),
      },
      {
        name: "zlib",
        version: "1.3.2",
        license: "Zlib",
        source: "https://zlib.net",
        text: "zlib",
      },
      {
        name: "Gumbo",
        version: "0.10.1",
        license: "Apache-2.0 AND MIT",
        copyright: [
          "Copyright 2010, 2011 Google Inc.",
          "Copyright (c) 2008-2009 Bjoern Hoehrmann <bjoern@hoehrmann.de>",
        ],
        source: github("ArtifexSoftware/thirdparty-gumbo-parser"),
        text: "gumbo",
      },
      {
        name: "cmark-gfm",
        version: "0.29.0.gfm.13",
        license: "BSD-2-Clause AND MIT",
        source: github("github/cmark-gfm"),
        text: "cmark-gfm",
      },
      {
        name: "Smaller parts of MuPDF by others",
        license: "ISC AND MIT AND BSD-2-Clause AND BSD-3-Clause AND Unicode-TOU",
        source: github("ArtifexSoftware/mupdf/tree/1.28.6/source/fitz"),
        text: "mupdf-sources",
      },
      {
        name: "URW's fonts for the 14 that every PDF reader has",
        license: "OFL-1.1",
        source: github("ArtifexSoftware/urw-base35-fonts"),
        text: "urw-fonts",
      },
      {
        name: "Droid Sans Fallback",
        license: "Apache-2.0",
        copyright: ["Copyright (c) 2005-2008, The Android Open Source Project"],
        source: github("ArtifexSoftware/mupdf/tree/1.28.6/resources/fonts/droid"),
      },
      {
        name: "Adobe's character maps",
        license: "BSD-3-Clause",
        source: github("adobe-type-tools/cmap-resources"),
        text: "adobe-cmaps",
      },
      emscripten("4.0.8"),
    ],
  },
  "opentype.js": {
    reviewed: "2.0.2",
    works: [
      {
        name: "tiny-inflate",
        version: "1.0.3",
        license: "MIT",
        source: github("foliojs/tiny-inflate"),
        text: "tiny-inflate",
      },
    ],
  },
  "pdfjs-dist": {
    reviewed: "6.5.438",
    copyright: [
      "Copyright 2012-2026 Mozilla Foundation",
      "Copyright 1996-2003 Glyph & Cog, LLC",
      "Copyright 2014 Opera Software ASA",
    ],
    // Its Liberation Sans is missing here on purpose. Version 1 of that font is under GPL-2.0-only,
    // so the site has version 2 of its own.
    works: [
      {
        name: "Adobe's character maps",
        license: "BSD-3-Clause",
        source: github("adobe-type-tools/cmap-resources"),
        text: "./cmaps/LICENSE",
        files: ["cmaps/*.bcmap"],
      },
      {
        name: "Foxit's fonts, from PDFium",
        license: "BSD-3-Clause",
        source: "https://pdfium.googlesource.com/pdfium/",
        text: "./standard_fonts/LICENSE_FOXIT",
        files: ["standard_fonts/Foxit*.pfb"],
      },
      {
        name: "PDFium's JBIG2 decoder",
        license: "BSD-3-Clause AND Apache-2.0",
        copyright: [
          "Copyright 2014 The PDFium Authors",
          "Original code copyright 2014 Foxit Software Inc. http://www.foxitsoftware.com",
        ],
        source: "https://pdfium.googlesource.com/pdfium/",
        text: "./wasm/LICENSE_JBIG2",
        files: ["wasm/jbig2.wasm"],
      },
      {
        name: "pdf.js.jbig2",
        license: "Apache-2.0",
        copyright: ["Copyright 2026 Mozilla Foundation"],
        source: github("mozilla/pdf.js.jbig2"),
      },
      {
        name: "OpenJPEG",
        license: "BSD-2-Clause",
        source: github("uclouvain/openjpeg"),
        // The package's own file has less: OpenJPEG leaves out what some of its files say.
        text: "openjpeg",
        files: ["wasm/openjpeg.wasm"],
      },
      {
        name: "pdf.js.openjpeg",
        license: "BSD-2-Clause",
        source: github("mozilla/pdf.js.openjpeg"),
        text: "./wasm/LICENSE_PDFJS_OPENJPEG",
      },
      {
        name: "qcms",
        version: "0.3.0",
        license: "MIT",
        source: github("FirefoxGraphics/qcms"),
        text: "./wasm/LICENSE_QCMS",
        files: ["wasm/qcms_bg.wasm"],
      },
      {
        name: "pdf.js.qcms",
        license: "MIT",
        copyright: ["Copyright Mozilla Foundation"],
        source: github("mozilla/pdf.js.qcms"),
        text: "./wasm/LICENSE_PDFJS_QCMS",
      },
      {
        name: "wasm-bindgen",
        version: "0.2.126",
        license: "MIT",
        source: github("wasm-bindgen/wasm-bindgen"),
        text: "wasm-bindgen",
      },
      {
        name: "core-js",
        version: "3.51.0",
        license: "MIT",
        source: github("zloirock/core-js"),
        text: "core-js",
      },
      emscripten(),
      rust,
    ],
  },
}

/** Folders of files that are made from a package's files while the site is built. */
export const made: Record<string, string> = {
  "design-system/fonts/": "@fontsource-variable/google-sans/files/",
  "tools/sign-pdf/fonts/": "@fontsource/caveat/files/",
}

/**
 * Files that hold several others. Next to each, `pnpm fonts` leaves a list of their paths in the
 * repository, with the same name and `.sources.json`.
 */
export const packed = "pdf/data/"

/** Other people's files that are in this repository, by folder. */
export const vendored: Record<string, Work> = {
  "tools/password-generator/words": {
    name: "EFF's large word list",
    license: "CC-BY-4.0",
    copyright: ["Joseph Bonneau and the Electronic Frontier Foundation, 2016"],
    source: "https://www.eff.org/dice",
    text: "./NOTICE",
    files: ["*.txt"],
  },
  "utils/fonts/liberation-sans": {
    name: "Liberation Sans",
    version: "2.1.5",
    license: "OFL-1.1",
    source: github("liberationfonts/liberation-fonts/tree/2.1.5"),
    text: "./LICENSE",
    files: ["*.ttf"],
  },
}
