import { curveIn, positionIn } from "../converter/onScreen.ts"

const white = [0.9642, 1, 0.8249]

const root = (share: number): number =>
  share > 216 / 24_389 ? Math.cbrt(share) : ((24_389 / 27) * share + 16) / 116

/** The Lab color that three numbers of a file stand for. Only for specs: it is slow, and exact. */
export const labOf = (profile: Uint8Array<ArrayBuffer>, numbers: readonly number[]): number[] => {
  const light = curveIn(profile)?.light
  const places = ["rXYZ", "gXYZ", "bXYZ"].map((name) => positionIn(profile, name))
  if (light === undefined) throw new Error("The profile has no simple curve.")
  const [x = 0, y = 0, z = 0] = white.map((most, axis) => {
    const parts = places.map((place, color) => light((numbers[color] ?? 0) / 255) * place![axis]!)
    return root(parts.reduce((sum, part) => sum + part, 0) / most)
  })
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
