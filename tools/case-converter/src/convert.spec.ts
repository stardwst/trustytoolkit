import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { cases, convert, guessedIn, type Case } from "./convert.ts"
import type { Language } from "./letters.ts"

const made = (to: Case, text: string, language: Language = "other") =>
  convert({ text, to, language })

describe("convert", () => {
  it.each([
    ["upper", "THE QUICK-WITTED FOX ISN'T LAZY"],
    ["lower", "the quick-witted fox isn't lazy"],
    ["sentence", "The quick-witted fox isn't lazy"],
    ["title", "The Quick-Witted Fox Isn't Lazy"],
    ["each", "The Quick-Witted Fox Isn't Lazy"],
    ["alternating", "tHe qUiCk-wItTeD fOx iSn'T lAzY"],
    ["camel", "theQuickWittedFoxIsntLazy"],
    ["snake", "the_quick_witted_fox_isnt_lazy"],
    ["kebab", "the-quick-witted-fox-isnt-lazy"],
  ] as const)("changes to %s", (to, result) => {
    expect(made(to, "the quick-witted fox isn't lazy")).toBe(result)
    expect(made(to, "THE QUICK-WITTED FOX ISN'T LAZY")).toBe(result)
  })

  it.each(cases)("keeps lines and what has no letters in %s", (to) => {
    expect(made(to, "")).toBe("")
    expect(made(to, "\n\r\n\n")).toBe("\n\r\n\n")
    expect(made(to, "a\r\n\nb").split(/\r\n|\n/)).toHaveLength(3)
    expect(made(to, "你好")).toBe("你好")
  })

  context("when sentences start", () => {
    it.each([
      ["hello world. this is it! is it? yes… it is", "Hello world. This is it! Is it? Yes… It is"],
      ['she said "go." then she left', 'She said "go." Then she left'],
      ["¿qué tal? “bien.” ¡claro!", "¿Qué tal? “Bien.” ¡Claro!"],
      ["one\ntwo", "One\nTwo"],
      ["see e.g. this, or dr. who and j. smith", "See e.g. this, or dr. who and j. smith"],
      ["i think i'm right, and I’ve won", "I think I'm right, and I’ve won"],
      ["1. first\n3 apples", "1. First\n3 apples"],
      ["version 2.5 is out", "Version 2.5 is out"],
      ["τι κάνεις; καλά", "Τι κάνεις; Καλά"],
      ["This Is a Headline With NASA", "This is a headline with NASA"],
      [
        "He Lives In The U.S. And Has A Ph.D. From MIT",
        "He lives in the U.S. and has a Ph.D. from MIT",
      ],
      ["THE U.S. ECONOMY AT 9 A.M. IS UP", "The U.S. economy at 9 a.m. is up"],
      ["e.g. This", "E.g. this"],
      ["see node.js. then go", "See node.js. Then go"],
      ["The 21st Century In 3D", "The 21st century in 3D"],
      ["WORLD WAR II ENDS", "World war II ends"],
    ])("makes %j into %j", (text, result) => {
      expect(made("sentence", text)).toBe(result)
    })
  })

  context("when it is a title", () => {
    it.each([
      ["the lord of the rings", "The Lord of the Rings"],
      ["what is it for", "What Is It For"],
      ["up-to-date news from the web", "Up-to-Date News From the Web"],
      ["star wars: a new hope — the story", "Star Wars: A New Hope — The Story"],
      ["the iPhone at NASA by McDonald", "The iPhone at NASA by McDonald"],
      ["WAR AND PEACE", "War and Peace"],
      [
        "read https://example.com/a-b or mail me@example.com",
        "Read https://example.com/a-b or Mail me@example.com",
      ],
      ["about example.com and www.test.pl", "About example.com and www.test.pl"],
      ["see example.de/Weg, bbc.co.uk/News", "See example.de/Weg, bbc.co.uk/News"],
      ["node.js and “README.md”", "node.js and “README.md”"],
      ["open ~/Projects/app or C:\\Users\\me", "Open ~/Projects/app or C:\\Users\\me"],
      ["the 1990s and the 21st century", "The 1990s and the 21st Century"],
      ["at 9 a.m. in the U.S.", "At 9 a.m. in the U.S."],
      ["THE U.S. ECONOMY", "The U.S. Economy"],
      ["part ii of henry IV", "Part II of Henry IV"],
      ["PART III", "Part III"],
      ["rock 'n' roll", "Rock 'n' Roll"],
      ["let n be small", "Let N Be Small"],
      ["end.Start and Mr.Smith", "End.Start and Mr.Smith"],
    ])("makes %j into %j", (text, result) => {
      expect(made("title", text)).toBe(result)
    })

    it("knows small words only in English", () => {
      expect(made("title", "huis op de berg by zee", "nl")).toBe("Huis Op De Berg By Zee")
    })
  })

  context("when it becomes a name in code", () => {
    it.each([
      ["parseHTMLText", "parse_html_text"],
      ["User ID2 name", "user_id2_name"],
      ["--already_done--", "already_done"],
      ["Crème brûlée", "crème_brûlée"],
      ["first name\nlast name", "first_name\nlast_name"],
      ["!!!", ""],
    ])("makes %j into %j", (text, result) => {
      expect(made("snake", text)).toBe(result)
    })

    it("doesn't follow the language of the text", () => {
      expect(made("camel", "TITLE ID", "tr")).toBe("titleId")
    })
  })

  context("when a language has rules of its own", () => {
    it.each([
      ["upper", "istanbul ılık", "tr", "İSTANBUL ILIK"],
      ["lower", "İSTANBUL ILIK", "tr", "istanbul ılık"],
      ["title", "istanbul ılık", "az", "İstanbul Ilık"],
      ["upper", "istanbul", "other", "ISTANBUL"],
      ["title", "ijsberg in ijmuiden", "nl", "IJsberg In IJmuiden"],
      ["title", "'s avonds in 's-hertogenbosch", "nl", "'s Avonds In 's-Hertogenbosch"],
      ["sentence", "’t is koud", "nl", "’t Is koud"],
      ["title", "ᾠδή ŉ", "other", "ᾨδή ʼN"],
      ["upper", "საქართველო and", "other", "საქართველო AND"],
      ["sentence", "IJsland En IJmuiden", "nl", "IJsland en ijmuiden"],
      ["title", "IJSBERG", "nl", "IJsberg"],
      ["lower", "Ì", "lt", "i\u0307\u0300"],
      ["upper", "straße", "other", "STRASSE"],
      ["title", "ßa ﬁn", "other", "Ssa Fin"],
      ["upper", "οδυσσεύς", "other", "ΟΔΥΣΣΕΥΣ"],
      ["lower", "ΟΔΥΣΣΕΥΣ ΩΣ", "other", "οδυσσευς ως"],
      ["title", "άνθρωπος ΩΣ", "other", "Άνθρωπος ΩΣ"],
      ["title", "ΩΣ", "other", "Ως"],
      ["title", "ǆungla", "other", "ǅungla"],
      ["each", "საქართველო", "other", "საქართველო"],
      ["alternating", "ΟΔΟΣ", "other", "οΔοΣ"],
    ] as const)("changes to %s from %j in %s", (to, text, language, result) => {
      expect(made(to, text, language)).toBe(result)
    })
  })

  it.each(["sentence", "title", "each", "alternating"] as const)(
    "leaves links, addresses and names of files alone in %s",
    (to) => {
      for (const text of [
        "https://Example.com/A?b=C",
        "www.Example.com/Menu",
        "Me@example.com",
        "@Handle",
        "example.de",
        "example.de/Weg/zuM",
        "node.js",
        "App.spec.tsx",
        "../Docs/readMe",
      ])
        expect(made(to, `(${text}).`)).toBe(`(${text}).`)
    },
  )

  it.each(["p.ex. ça", "κ.λπ. ναι", "e.g. this", "st.john's", "10.5km", "wait...what"])(
    "doesn't take %j for an address",
    (text) => expect(guessedIn({ text, to: "title", language: "other" })).toEqual([]),
  )

  it("changes every letter of them in capitals and in small letters", () => {
    const text = "See https://Example.com/A, Me@b.de and Node.js"
    expect(made("upper", text)).toBe("SEE HTTPS://EXAMPLE.COM/A, ME@B.DE AND NODE.JS")
    expect(made("lower", text)).toBe("see https://example.com/a, me@b.de and node.js")
  })

  it("tells the names that it guessed, as a missing space looks the same", () => {
    const text = "the end.start of node.js, node.js at https://a.de/b, me@b.de and ~/a.txt"
    expect(guessedIn({ text, to: "title", language: "other" })).toEqual(["end.start", "node.js"])
    expect(guessedIn({ text, to: "upper", language: "other" })).toEqual([])
    expect(guessedIn({ text, to: "snake", language: "other" })).toEqual([])
  })

  it("takes one capital for a letter, and two for Caps Lock", () => {
    expect(made("title", "A 1")).toBe("A 1")
    expect(made("title", "NASA")).toBe("Nasa")
    expect(made("title", "NASA news")).toBe("NASA News")
  })

  it("takes a book without space between words, or without lines, in its stride", () => {
    const start = performance.now()
    for (const text of [
      "字".repeat(500_000),
      "a".repeat(500_000),
      "the cat. ".repeat(60_000),
      "@".repeat(500_000),
      `@${"!".repeat(500_000)}x`,
      "a.".repeat(250_000),
      "ab.".repeat(150_000),
      "ab.cd/".repeat(80_000),
      "A".repeat(500_000),
    ])
      for (const to of cases) made(to, text)
    expect(performance.now() - start).toBeLessThan(20_000)
  })
})
