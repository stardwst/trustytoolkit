/** What a license's text has to say, and the file with its full text where the page shows it once. */
type Terms = { says: RegExp; full?: FullText }

const mit = /Permission is hereby granted, free of charge, to any person/
const redistribution = /Redistribution and use in source and binary forms/

/**
 * The licenses of what the site may ship, by SPDX identifier. All of them let their software be part
 * of a work under AGPL-3.0-only, except for the one that says otherwise. Don't add one without
 * checking that: GPL-2.0-only, for example, doesn't.
 */
export const terms: Record<string, Terms> = {
  "0BSD": { says: /Permission to use, copy, modify, and\/or distribute/ },
  "AGPL-3.0-or-later": { says: /AFFERO GENERAL PUBLIC/i, full: "AGPL-3.0" },
  "Apache-2.0": { says: /Apache License/, full: "Apache-2.0" },
  "Apache-2.0 WITH LLVM-exception": { says: /LLVM Exceptions to the Apache 2\.0 License/ },
  // For texts, not for software. It asks for credit, and GNU's list of licenses calls version 4.0
  // compatible with all versions of the GPL.
  "CC-BY-4.0": { says: /Creative Commons Attribution 4\.0 International/, full: "CC-BY-4.0" },
  APAFML: { says: /AFM files it accompanies may be used/ },
  "BSD-2-Clause": { says: redistribution },
  "BSD-3-Clause": { says: redistribution },
  // Asks for credit, which the GPL's version 3 allows, unlike version 2.
  FTL: { says: /The FreeType Project LICENSE/ },
  // Section 13 of version 3 allows joining it with AGPL-3.0.
  "GPL-3.0-or-later": { says: /GNU GENERAL PUBLIC LICENSE|GPL v3 or later/i, full: "GPL-3.0" },
  HPND: { says: /Permission to use, copy, modify, and distribute this software/ },
  IJG: { says: /based in part on the work of the Independent JPEG Group/ },
  ISC: { says: /Permission to use, copy, modify, and\/or distribute/ },
  // Adds to the GPL, so both texts are needed.
  "LGPL-3.0-or-later": { says: /LESSER GENERAL PUBLIC/i, full: "LGPL-3.0" },
  MIT: { says: mit },
  "MIT-Modern-Variant": { says: /without written agreement and without license or royalty fees/ },
  // For fonts only. They stay under it when they come with other software, or inside of it.
  "OFL-1.1": { says: /SIL OPEN FONT LICENSE/i },
  // For one function. It asks only to keep its notice.
  softSurfer: { says: /This code may be freely used and modified for any purpose/ },
  "Unicode-3.0": { says: /UNICODE LICENSE V3/, full: "Unicode-3.0" },
  "Unicode-TOU": { says: /unicode\.org\/copyright\.html/ },
  Zlib: { says: /This software is provided 'as-is'/ },
}

/** The texts that the page shows once, as several works share them. */
export const fullTexts = {
  "AGPL-3.0": "GNU Affero General Public License, version 3",
  "GPL-3.0": "GNU General Public License, version 3",
  "LGPL-3.0": "GNU Lesser General Public License, version 3",
  "Apache-2.0": "Apache License, version 2.0",
  "CC-BY-4.0": "Creative Commons Attribution 4.0 International",
  "Unicode-3.0": "Unicode License v3",
  emscripten: "Emscripten, musl and LLVM",
  rust: "Rust's standard library",
}

export type FullText = keyof typeof fullTexts

/** The licenses in an expression like "MIT AND Zlib". There are no choices left in ours. */
export const licensesIn = (expression: string): string[] => expression.split(" AND ")

/** The full texts that go with a license. */
export const fullTextsOf = (expression: string): FullText[] => {
  const own = licensesIn(expression).flatMap((license) => {
    const full = terms[license]?.full
    return full === undefined ? [] : [full]
  })
  return own.includes("LGPL-3.0") && !own.includes("GPL-3.0") ? [...own, "GPL-3.0"] : own
}

/** Whether a text is the one of this license. */
export const isTextOf = (license: string, text: string): boolean =>
  terms[license]?.says.test(text.replace(/\s+/g, " ")) ?? false
