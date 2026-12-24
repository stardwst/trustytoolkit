import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { cases, convert, type Case } from "./convert.ts"
import type { Language } from "./letters.ts"
import { changed, kept, typedRight } from "./sentences.ts"

const made = (to: Case, text: string, language: Language = "en") =>
  convert({ text, to, language }).text

const guessedIn = (text: string, to: Case = "title") =>
  convert({ text, to, language: "en" }).guessed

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

  context("when a text is typed right already", () => {
    it.each(typedRight)("gives back the sentence %j", (text) => {
      expect(made("sentence", text, "other")).toBe(text)
    })

    it("does so in English too, but for an `i` of another language", () => {
      const others = typedRight.filter((text) => made("sentence", text) !== text)
      expect(others).toEqual(["Mam m.in. psa, kota itd. i konia."])
    })

    it.each([
      ["Mam psa i kota.", "other"],
      ["Jag bor i Sverige.", "other"],
      ["Ho visto i ragazzi.", "other"],
      ["Anna lives in Paris, near R&D, with vitamin C.", "en"],
      ["by J. R. R. Tolkien", "en"],
      ["Tom and Jerry", "en"],
      ["Anna met Tom Smith in New York.", "en"],
      ["Der Herr der Ringe", "other"],
      ["Jan i Ewa Nowak", "other"],
      ["IJsland en IJmuiden", "nl"],
    ] as const)("leaves names and single letters alone in %j", (text, language) => {
      const [first = ""] = text
      expect(made("sentence", text, language)).toBe(first.toUpperCase() + text.slice(1))
    })
  })

  context("when sentences start", () => {
    it.each([
      ["hello world. this is it! is it? yes… it is", "Hello world. This is it! Is it? Yes… It is"],
      ['she said "go." then she left', 'She said "go." Then she left'],
      ["¿qué tal? “bien.” ¡claro!", "¿Qué tal? “Bien.” ¡Claro!"],
      ["er sagt „ja.“ dann geht er. »nein.« gut", "Er sagt „ja.“ Dann geht er. »Nein.« Gut"],
      [
        "it works.[1] then **bold.** then (yes.) then",
        "It works.[1] Then **bold.** Then (yes.) Then",
      ],
      ["one\ntwo", "One\nTwo"],
      ["see e.g. this, or dr. who and j. smith", "See e.g. this, or dr. who and j. smith"],
      ["pens, etc. and approx. ten", "Pens, etc. and approx. ten"],
      ["i think i'm right, and I’ve won", "I think I'm right, and I’ve won"],
      [
        "1. first\n1) second\n- [ ] third\na) fourth",
        "1. First\n1) Second\n- [ ] Third\na) Fourth",
      ],
      ["3 apples", "3 apples"],
      ["version 2.5 is out", "Version 2.5 is out"],
      ["τι κάνεις; καλά", "Τι κάνεις; Καλά"],
      ["e.g. this", "E.g. this"],
      ["see node.js. then go", "See node.js. Then go"],
    ])("makes %j into %j", (text, result) => {
      expect(made("sentence", text)).toBe(result)
    })

    it("knows short forms of other languages", () => {
      const text = "to jest np. dom. das ist bzw. war so. см. также"
      expect(made("sentence", text, "other")).toBe(
        "To jest np. dom. Das ist bzw. war so. См. также",
      )
    })

    it("believes a small letter after a period, once a sentence starts with a capital", () => {
      const text = "It takes a foo. or two. It does."
      expect(convert({ text, to: "sentence", language: "en" })).toMatchObject({
        text,
        hesitant: true,
      })
      expect(convert({ text: "a. b", to: "sentence", language: "en" }).hesitant).toBe(false)
      expect(made("sentence", "we met Anna. she left")).toBe("We met Anna. She left")
    })
  })

  context("when a line was typed with Caps Lock, or as a headline", () => {
    it.each([
      ["This Is a Headline With NASA", "This is a headline with NASA"],
      [
        "He Lives In The U.S. And Has A Ph.D. From MIT",
        "He lives in the U.S. and has a Ph.D. from MIT",
      ],
      ["The Plan B Of R&D Uses Vitamin C", "The plan B of R&D uses vitamin C"],
      ["The 21st Century In 3D", "The 21st century in 3D"],
      ["THE U.S. ECONOMY AT 9 A.M. IS UP", "The U.S. economy at 9 a.m. is up"],
      ["WORLD WAR II ENDS", "World war II ends"],
      ["THE R&D TEAM, Q&A, AT&T, I/O AND C++", "The R&D team, Q&A, AT&T, I/O and C++"],
      ["A T-SHIRT BY J. SMITH AND I", "A T-shirt by J. smith and I"],
      ["CONTACT US AT info@example.com TODAY", "Contact us at info@example.com today"],
      ["THE iPHONE IN THE 1990s", "The iPHONE in the 1990s"],
      ["DAS IST EINE STRAßE", "Das ist eine straße"],
      ["USA", "Usa"],
      ["CHAPTER VI OF HENRY XI", "Chapter VI of henry XI"],
    ])("makes %j into %j", (text, result) => {
      expect(made("sentence", text)).toBe(result)
    })

    it("tells how many lines were typed in which way", () => {
      const text =
        "HELLO WORLD\r\nThe Lord of the Rings\n\nHello World\n我在 NASA 和 IBM 工作。\n123"
      expect(convert({ text, to: "sentence", language: "en" }).lines).toEqual({
        caps: 1,
        headline: 1,
        ordinary: 2,
      })
    })

    it("knows the words of one letter in the chosen language", () => {
      expect(made("sentence", "KOT I PIES", "other")).toBe("Kot i pies")
      expect(made("sentence", "YOU AND I")).toBe("You and I")
    })
  })

  context("when a line goes on from the one before", () => {
    it.each([
      "The rain falls\non the roof\nof the house.",
      "The rain falls,\r\nand it falls.",
      "The list:\nmilk\neggs",
      "> The rain falls\n> on the roof.",
    ])("leaves its first word small in %j", (text) => {
      expect(convert({ text, to: "sentence", language: "en" })).toMatchObject({
        text,
        hesitant: true,
      })
    })

    it.each([
      ["The rain falls.\non the roof", "The rain falls.\nOn the roof"],
      ["The rain falls\n\non the roof", "The rain falls\n\nOn the roof"],
      ["The list\n- milk\n2. eggs", "The list\n- Milk\n2. Eggs"],
      ["THE RAIN\non the roof", "The rain\nOn the roof"],
      ["the rain falls\non the roof", "The rain falls\nOn the roof"],
    ])("starts one that doesn't, from %j", (text, result) => {
      expect(made("sentence", text)).toBe(result)
    })
  })

  context("when somebody changes a text once more", () => {
    it.each([
      ["sentence", "a O'NEILL", "A o'neill"],
      ["title", "a O'NEILL", "A O'neill"],
      ["title", "a BCDEFGHIJ", "A Bcdefghij"],
      ["title", "x I'M HERE", "X I'm Here"],
      ["each", "A1B2 c", "A1B2 C"],
      ["title", "part ii PM", "Part II PM"],
      ["sentence", "NO", "No"],
    ] as const)("gives the same in %s for %j", (to, text, result) => {
      expect(made(to, text)).toBe(result)
      expect(made(to, result)).toBe(result)
    })
  })

  context("when capitals mean something in a line typed with Caps Lock", () => {
    it.each([
      ["ROOM 4B OPENS IN Q3, NOT IN THE 1990S", "Room 4B opens in Q3, not in the 1990s"],
      ["MEET DR. LEE, MRS. LEE AND PROF. LEE", "Meet Dr. lee, Mrs. lee and Prof. lee"],
      ['HE ASKED: "WHY NOT NOW?" AND LEFT', 'He asked: "Why not now?" and left'],
      ['"WELL," HE SAID, "THAT IS THAT."', '"Well," he said, "that is that."'],
      ["SEE HTTPS://EXAMPLE.COM/A TODAY", "See HTTPS://EXAMPLE.COM/A today"],
    ])("makes %j into %j", (text, result) => {
      expect(made("sentence", text)).toBe(result)
    })

    it("knows a year in Polish and speed", () => {
      expect(made("sentence", "W 2024 R. JECHAŁ 90 KM/H", "other")).toBe("W 2024 r. jechał 90 km/h")
    })
  })

  context("when it is a title", () => {
    it.each([
      ["the cost of r&d at at&t", "The Cost of R&D at AT&T"],
      ["at&amp;t and m&ms", "AT&amp;T and M&Ms"],
      ["ten vs. twenty", "Ten vs. Twenty"],
      ["the lessons of 'the wall'", "The Lessons of 'The Wall'"],
      ["guns n' roses", "Guns n' Roses"],
    ])("makes %j into %j", (text, result) => {
      expect(made("title", text)).toBe(result)
    })

    it.each([
      ["the lord of the rings", "The Lord of the Rings"],
      ["what is it for", "What Is It For"],
      ["up-to-date news from the web", "Up-to-Date News From the Web"],
      [
        "the state-of-the-art in-house check-in desk",
        "The State-of-the-Art In-House Check-In Desk",
      ],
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
      ["in the u.s.", "In the U.S."],
      ["part ii of henry IV", "Part II of Henry IV"],
      ["PART III", "Part III"],
      ["CHAPTER VI, SUPER BOWL LVIII", "Chapter VI, Super Bowl LVIII"],
      ["a mix of vi and xi", "A Mix of Vi and Xi"],
      ["rock 'n' roll", "Rock 'n' Roll"],
      ["let n be small", "Let N Be Small"],
      ["end.Start and Mr.Smith", "End.Start and Mr.Smith"],
      ["don´t, don`t, don’t", "Don´t, Don`t, Don’t"],
      ["hy\u00ADphen soft\u200Bly", "Hy\u00ADphen Soft\u200Bly"],
      ["note:this", "Note:This"],
    ])("makes %j into %j", (text, result) => {
      expect(made("title", text)).toBe(result)
    })

    it.each(kept)("leaves %j alone within one, and in a sentence", (text) => {
      expect(made("title", `the report from ${text} came in yesterday`)).toBe(
        `The Report From ${text} Came in Yesterday`,
      )
      expect(made("sentence", `we talked about ${text} with anna again`)).toBe(
        `We talked about ${text} with anna again`,
      )
    })

    it.each(changed)("makes %j into %j within one, and not in a sentence", (text, result) => {
      expect(made("title", `we talked about ${text} with anna again`)).toBe(
        `We Talked About ${result} With Anna Again`,
      )
      expect(made("sentence", `we talked about ${text} with anna again`)).toBe(
        `We talked about ${text} with anna again`,
      )
    })

    it("knows small words and short forms only in English", () => {
      expect(made("title", "huis op de berg by zee", "nl")).toBe("Huis Op De Berg By Zee")
      expect(made("title", "a cat and i", "other")).toBe("A Cat And I")
      expect(made("each", "AT 9 A.M., Z.B. И Т.Д.", "other")).toBe("At 9 A.M., z.B. И т.д.")
      expect(made("each", "AT 9 A.M., D.H. LAWRENCE")).toBe("At 9 a.m., D.H. Lawrence")
    })
  })

  context("when it becomes a name in code", () => {
    it.each([
      ["parseHTMLText", "parse_html_text"],
      ["User ID2 name", "user_id2_name"],
      ["userIDs, userIDsList and HTTPServer", "user_ids_user_ids_list_and_http_server"],
      ["--already_done--", "already_done"],
      ["Crème brûlée", "crème_brûlée"],
      ["caféBar", "café_bar"],
      ["cafe\u0301Bar", "café_bar"],
      ["soft\u00ADhyphen", "softhyphen"],
      ["100 200", "100_200"],
      ["first name\nlast name", "first_name\nlast_name"],
      ["!!!", ""],
    ])("makes %j into %j", (text, result) => {
      expect(made("snake", text)).toBe(result)
    })

    it("follows the language, and leaves no sign that nobody sees", () => {
      expect(made("snake", "İZMİR ISI", "tr")).toBe("izmir_ısı")
      expect(made("snake", "İZMİR ISI")).toBe("izmir_isi")
      expect(made("snake", "I\u0307ZMI\u0307R", "other")).toBe("izmir")
    })

    it("keeps two numbers apart", () => {
      expect(made("camel", "from 100 200 to 3 pages")).toBe("from100_200To3Pages")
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
      ["title", "IJSBERG", "nl", "IJsberg"],
      ["title", "paral·lel COL·LEGI", "other", "Paral·lel COL·LEGI"],
      ["title", "COL·LEGI", "other", "Col·legi"],
      ["title", "EU:n ja USA:s", "other", "EU:n Ja USA:s"],
      ["lower", "Ì", "lt", "i\u0307\u0300"],
      ["upper", "straße", "other", "STRASSE"],
      ["title", "ßa ﬁn", "other", "Ssa Fin"],
      ["upper", "οδυσσεύς", "other", "ΟΔΥΣΣΕΥΣ"],
      ["upper", "ή ἤ ἢ", "other", "Ή Ή Ή"],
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
        "example.com:8080/Path",
        "example.com#Top",
        "x.com",
        "node.js",
        "App.spec.tsx",
        "../Docs/readMe",
        "/etc/Hosts",
      ])
        expect(made(to, `(${text}).`)).toBe(`(${text}).`)
    },
  )

  it.each(["p.ex. ça", "κ.λπ. ναι", "e.g. this", "st.john's", "10.5km", "wait...what", "yes/no"])(
    "doesn't take %j for an address",
    (text) => expect(guessedIn(text)).toEqual([]),
  )

  it("changes every letter of them in capitals and in small letters", () => {
    const text = "See https://Example.com/A, Me@b.de and Node.js"
    expect(made("upper", text)).toBe("SEE HTTPS://EXAMPLE.COM/A, ME@B.DE AND NODE.JS")
    expect(made("lower", text)).toBe("see https://example.com/a, me@b.de and node.js")
  })

  it("tells the names that it guessed, as a missing space looks the same", () => {
    const text = "the end.start of node.js, node.js at https://a.de/b, me@b.de and ~/a.txt"
    expect(guessedIn(text)).toEqual(["end.start", "node.js"])
    expect(guessedIn(text, "upper")).toEqual([])
    expect(guessedIn(text, "snake")).toEqual([])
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
      "\u0301".repeat(200_000),
      "\u00AD".repeat(200_000),
      "a-".repeat(200_000),
      "#a/".repeat(100_000),
      "1.".repeat(200_000),
      '."'.repeat(200_000),
      "[1]".repeat(100_000),
      "A:".repeat(200_000),
    ])
      for (const to of cases) made(to, text)
    expect(performance.now() - start).toBeLessThan(30_000)
  }, 60_000)
})
