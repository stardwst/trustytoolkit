import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { createCounter, nothing } from "./count.ts"
import { segmentsFor, simple, type Segments } from "./segment.ts"

const count = (text: string) => createCounter(segmentsFor("en"))(text)

describe("createCounter", () => {
  context("when there is no text", () => {
    it("counts nothing", () => {
      expect(count("")).toEqual(nothing)
    })
  })

  context("when there are only spaces and line breaks", () => {
    it("counts them as characters and as nothing else", () => {
      expect(count("  \n\n")).toEqual({ ...nothing, characters: 4 })
    })
  })

  context("when a text has several paragraphs", () => {
    it("counts everything, and a line break as one character", () => {
      expect(count("One two. Three!\n\nFour?\r\n")).toMatchObject({
        words: 4,
        characters: 23,
        solid: 18,
        sentences: 3,
        paragraphs: 2,
      })
    })
  })

  describe("words", () => {
    it.each([
      ["well-known, and/or", 2],
      ["don't l’homme rock 'n' roll", 5],
      ["3.14 1,000 10:30 25%", 4],
      ["me@example.com https://example.com/a-b?c=d", 2],
      ["word—word word – word word--word", 6],
      ["a & b * - … 🎉", 2],
      ["Straße żółć Ελλάδα Україна", 4],
      ["أهلا وسهلا بكم", 3],
      ["शुभ प्रभात दुनिया", 3],
      ["안녕하세요 세계", 2],
      ["re\u0301sume\u0301 co\u00ADoperate", 2],
      ["ሰላም፡ለዓለም፡ሁሉ", 3],
    ])("counts %s", (text, words) => {
      expect(count(text)).toMatchObject({ words, guessed: false })
    })

    it.each([
      ["Chinese", "我喜欢看书。", 3],
      ["Japanese", "私は学生です。", 4],
      ["Thai", "ฉันรักภาษาไทย", 3],
      ["Chinese with a name in it", "我的Wi-Fi路由器", 5],
    ])("finds those without spaces in %s, and says that it guessed", (_, text, words) => {
      const found = count(text)
      expect(found.guessed).toBe(true)
      expect(Math.abs(found.words - words)).toBeLessThanOrEqual(1)
    })
  })

  describe("characters", () => {
    it.each([
      ["a family emoji", "👨‍👩‍👧‍👦", 1],
      ["a flag", "🇵🇱", 1],
      ["a skin tone", "👍🏽", 1],
      ["an accent of its own", "e\u0301", 1],
      ["Hindi", "नमस्ते", 3],
      ["Thai", "ที่นี่", 2],
      ["Chinese", "你好", 2],
      ["Korean in parts", "\u1112\u1161\u11AB", 1],
      ["a soft hyphen, which nobody sees", "a\u00ADb", 2],
      ["a mark at the start of a file", "\uFEFFa", 1],
      ["a tab", "a\tb", 3],
    ])("counts what people see in %s", (_, text, characters) => {
      expect(count(text).characters).toBe(characters)
    })
  })

  describe("sentences", () => {
    it.each([
      ["It costs 3.50. Really?! Yes…", 3],
      ["“Is it?” she asked. It was.", 2],
      ["„Czy to on?” zapytała. „Tak.” Wyszła.", 3],
      ["„Ist es?“ fragte sie. Ja.", 2],
      ["»Ist es?« fragte sie. »Ja.« Er ging.", 3],
      ["« Est-ce lui ? » demanda-t-elle. « Oui. » Il partit.", 3],
      ["« Est-ce lui\u202F?\u00A0» demanda-t-elle.", 1],
      ["「本当？」と彼女は聞いた。はい。", 2],
      ["“是吗？”她问。“是。”", 2],
      ["“好。”“是吗？”", 2],
      ["Wait… What? Wait... What?", 4],
      ["Wait… what?", 1],
      ["1. Buy milk\n2. Go home. Sleep.", 3],
      ["a. First\nb. Second", 2],
      ["How many? 5. Really.", 3],
      ["今天天气很好。我们去公园吧!好。", 3],
      ["यह अच्छा है। हाँ।", 2],
      ["هل أنت بخير؟ نعم.", 2],
      ["A heading\nand a line", 2],
      ["... !", 0],
    ])("counts %s", (text, sentences) => {
      expect(count(text).sentences).toBe(sentences)
    })
  })

  describe("wrapped lines", () => {
    const line = "the quick brown fox jumps over the lazy dog and runs"

    it("are noticed when sentences go on in the next line", () => {
      expect(count([line, line, line, line].join("\n")).wrapped).toBe(true)
    })

    it.each([
      ["Hebrew", "השועל החום המהיר קופץ מעל הכלב העצלן ורץ אל היער"],
      ["Hindi", "तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है और जंगल की ओर"],
      ["Chinese", "敏捷的棕色狐狸跳过了懒狗然后跑进了森林里面去找它的朋友们"],
    ])("are noticed in %s, which has no capitals", (_, own) => {
      expect(count([own, own, own, own].join("\n")).wrapped).toBe(true)
      expect(count([own, own, own, own].join("।\n")).wrapped).toBe(false)
    })

    it.each([
      ["paragraphs", `${line}.\n${line}.\n${line}.\n${line}.`],
      ["a list", "milk\neggs\nbread\nsalt\npepper"],
    ])("aren't seen in %s", (_, text) => {
      expect(count(text).wrapped).toBe(false)
    })
  })

  context("when a text changes", () => {
    it("counts only the lines that weren't there before", () => {
      const seen: string[] = []
      const segments: Segments = {
        ...segmentsFor("en"),
        sentences: (text) => {
          seen.push(text)
          return [text]
        },
      }
      const recount = createCounter(segments)
      recount("One\nTwo\nTwo")
      expect(recount("One\nTwo\nTwo three")).toMatchObject({ words: 4, paragraphs: 3 })
      expect(seen).toEqual(["One", "Two", "Two three"])
    })
  })

  context("when the browser can't split text itself", () => {
    const text = "It’s 3.50, isn't it? “Yes!” 👨‍👩‍👧‍👦 cafe\u0301 🇵🇱\nशुभ प्रभात। हाँ।"

    it("counts the same in languages with spaces", () => {
      const { characters: _, solid: __, ...rest } = createCounter(simple)(text)
      expect(count(text)).toMatchObject(rest)
      expect(createCounter(simple)("👨‍👩‍👧‍👦 cafe\u0301 🇵🇱 👍🏽").characters).toBe(10)
    })

    it("still finds sentences in Chinese, and says that words were guessed", () => {
      const found = createCounter(simple)("今天天气很好。我们去公园吧!“好。”")
      expect(found).toMatchObject({ sentences: 3, guessed: true })
    })
  })
})
