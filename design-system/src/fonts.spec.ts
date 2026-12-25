import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { facesOf, fontStyles, fontUrls } from "./fonts.ts"

const partsOf = (locale: string) => facesOf(locale).map(({ part }) => part)

/** Whether one of a language's faces has the character. */
const covers = (locale: string, character: string): boolean => {
  const code = character.codePointAt(0) ?? 0
  return facesOf(locale)
    .flatMap(({ range }) => range.split(","))
    .some((range) => {
      const [first = "", last = first] = range.replace("U+", "").split("-")
      return Number.parseInt(first, 16) <= code && code <= Number.parseInt(last, 16)
    })
}

const missing = (locale: string, text: string): string[] =>
  [...text].filter((character) => !covers(locale, character))

describe("facesOf", () => {
  context("when the page is in English", () => {
    it("has one part", () => {
      expect(partsOf("en")).toEqual(["latin"])
    })

    it("leaves names in other scripts to the device", () => {
      const names = "Звіт عقد 契約 रिपोर्ट Łódź"
      expect(missing("en", names).join("")).toBe("Звітعقد契約रिपोर्टŁź")
    })
  })

  it.each([
    ["de", "ÄÖÜäöüß"],
    ["pl", "ĄĆĘŁŃÓŚŹŻąćęłńóśźż"],
    ["tr", "ÇĞİÖŞÜçğıöşü"],
    ["ro", "ĂÂÎȘȚăâîșț"],
    ["vi", "ĂÂĐÊÔƠƯăâđêôơưằẵậễộỡựỵ"],
    ["uk", "АБВГҐДЕЄЖЗИІЇЙЩЬЮЯабвгґдеєжзиіїйщьюяʼ’"],
    ["bg", "АБВГДЖЗИЙЩЪЬЮЯабвгджзийщъьюя"],
    ["sr", "ЂЈЉЊЋЏђјљњћџ"],
    ["sr-Latn", "ČĆĐŠŽčćđšž"],
    ["kk", "ӘҒҚҢӨҰҮҺІәғқңөұүһі"],
    ["el", "ΑΒΓΔΩάέήίόύώϊΰς"],
    ["ar", "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي٠١٢٣٤٥٦٧٨٩،؟"],
    ["fa", "پچژکگی۰۱۲۳۴۵۶۷۸۹"],
    ["ur", "ٹڈڑںھہے"],
    ["he", "אבגדהוזחטיךכלםמןנסעףפץצקרשת"],
    ["hi", "अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह़ािीुूृेैोौ्ंःँ।"],
    ["bn", "অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞড়ঢ়য়ৎংঃঁ"],
    ["ta", "அஆஇஈஉஊஎஏஐஒஓஔஃகஙசஞடணதநபமயரலவழளறன"],
    ["th", "กขคฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮะัาำิีึืุู่้๊๋์"],
  ])("has the letters of %s", (locale, letters) => {
    expect(missing(locale, letters)).toEqual([])
  })

  context("when the device draws the script", () => {
    it.each(["zh", "zh-Hant", "zh-TW", "ja", "ko", "my"])(
      "has only Latin letters for %s",
      (locale) => {
        expect(partsOf(locale)).toEqual(["latin"])
      },
    )

    it.each(["zh", "zh-TW", "ja"])("leaves it the wide punctuation in %s", (locale) => {
      expect(missing(locale, "—‘’“”…").join("")).toBe("—‘’“”…")
      expect(missing(locale, "–‚„•‰€")).toEqual([])
    })
  })
})

describe("fontStyles", () => {
  const urls = { "google-sans-latin.woff2": "/a.woff2", "google-sans-cyrillic.woff2": "/b.woff2" }

  it("names the files of the language", () => {
    const styles = fontStyles("uk", urls)
    expect(styles.match(/@font-face/g)).toHaveLength(2)
    expect(styles).toContain('src:url(/b.woff2)format("woff2");unicode-range:U+0301,U+0400-045F')
  })

  context("when a file wasn't made", () => {
    it("says how to make it", () => {
      expect(() => fontStyles("hi", urls)).toThrow("google-sans-devanagari.woff2 is missing")
    })
  })
})

describe("fontUrls", () => {
  it("has the address of each part that the language's pages may load", () => {
    const urls = {
      "google-sans-latin.woff2": "/latin.1.woff2",
      "google-sans-latin-ext.woff2": "/ext.2.woff2",
      "google-sans-greek.woff2": "/greek.3.woff2",
    }
    expect(fontUrls("en", urls)).toEqual(["/latin.1.woff2"])
    expect(fontUrls("pl", urls)).toEqual(["/latin.1.woff2", "/ext.2.woff2"])
  })
})
