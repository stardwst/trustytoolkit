import { describe, expect, it } from "@trustytoolkit/utils/test"

import { adviceOn } from "./advice.ts"

describe("adviceOn", () => {
  it("suggests Turkish for its letters, while no language is chosen", () => {
    expect(adviceOn({ text: "ağır", to: "upper", language: "other" })).toEqual(["turkish"])
    expect(adviceOn({ text: "ağır", to: "upper", language: "tr" })).toEqual([])
    expect(adviceOn({ text: "ağır", to: "snake", language: "other" })).toEqual([])
    expect(adviceOn({ text: "agir", to: "upper", language: "other" })).toEqual([])
  })

  it("explains what becomes of ß", () => {
    expect(adviceOn({ text: "Straße", to: "upper", language: "other" })).toEqual(["sharp"])
    expect(adviceOn({ text: "Straße", to: "lower", language: "other" })).toEqual([])
  })

  it("warns that names lose their capitals in sentences", () => {
    expect(adviceOn({ text: "Anna", to: "sentence", language: "other" })).toEqual(["names"])
    expect(adviceOn({ text: " ", to: "sentence", language: "other" })).toEqual([])
  })
})
