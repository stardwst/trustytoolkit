import { useEffect, useState } from "react"

/** What it takes until a person has stopped typing and a screen reader may speak. */
const pause = 1500

/** The last value that has stayed for a while. Keys and buttons need less of a pause than typing. */
export const useSettled = (value: string, wait = pause): string => {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait)
    return () => clearTimeout(timer)
  }, [value, wait])
  return settled
}

/** Most work takes a few milliseconds. Saying so each time would only flicker. */
const patience = 400

/** Whether something has gone on for long enough to be worth a word. */
export const useLasting = (active: boolean): boolean => {
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLasting(true), patience)
    return () => {
      clearTimeout(timer)
      setLasting(false)
    }
  }, [active])
  return lasting
}
