import { useSyncExternalStore } from 'react'
import { getDrill, LESSONS } from './lessons'
import type { AppState, Note, Rating, Schedule, StepKey } from './types'

const KEY = 'solar-english-coach'
const GAPS = [1, 3, 7, 14]

export function dateString(offset = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const empty = (): AppState => ({
  version: 1, days: {}, studyDates: [], cards: {}, notes: [], thinkSeconds: 5, shortDate: null,
})

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isSchedule = (v: unknown) =>
  isObject(v) && typeof v.stage === 'number' && Number.isInteger(v.stage) && v.stage >= 0 && v.stage <= GAPS.length && isDate(v.due)
const isNote = (v: unknown) =>
  isObject(v) && isSchedule(v) && [v.id, v.wrong, v.better].every((x) => typeof x === 'string') &&
  typeof v.day === 'number' && isDate(v.created)
const isDay = (v: unknown) =>
  isObject(v) && isObject(v.steps) && (v.completedAt === undefined || isDate(v.completedAt))

/** Đọc dữ liệu đã lưu hoặc file sao lưu; báo lỗi nếu sai định dạng. */
export function parseState(text: string): AppState {
  const raw: unknown = JSON.parse(text)
  if (
    !isObject(raw) || raw.version !== 1 ||
    !isObject(raw.days) || !Object.values(raw.days).every(isDay) ||
    !isObject(raw.cards) || !Object.values(raw.cards).every(isSchedule) ||
    !Array.isArray(raw.studyDates) || !raw.studyDates.every(isDate) ||
    !Array.isArray(raw.notes) || !raw.notes.every(isNote)
  ) throw new Error('Sai định dạng')
  return {
    version: 1,
    days: raw.days as AppState['days'],
    cards: raw.cards as AppState['cards'],
    studyDates: raw.studyDates as string[],
    notes: raw.notes as Note[],
    thinkSeconds: raw.thinkSeconds === 3 ? 3 : 5,
    shortDate: isDate(raw.shortDate) ? raw.shortDate : null,
  }
}

let saveFailed = false

function load(): AppState {
  let text: string | null = null
  try {
    text = localStorage.getItem(KEY)
    return text ? parseState(text) : empty()
  } catch {
    // Giữ lại bản bị lỗi để không ghi đè mất dữ liệu.
    try {
      if (text) localStorage.setItem(`${KEY}-loi`, text)
    } catch {
      saveFailed = true
    }
    return empty()
  }
}

let state = load()
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function update(change: (s: AppState) => AppState) {
  state = change(state)
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    saveFailed = false
  } catch {
    saveFailed = true
  }
  listeners.forEach((fn) => fn())
}

export const getState = () => state
export const useStore = () => useSyncExternalStore(subscribe, getState)
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed)

export const isShort = (s: AppState) => s.shortDate === dateString()

/** Chỉ có bước ôn tập khi có câu đến hạn hoặc đã ôn xong. */
export function requiredSteps(s: AppState, day: number): StepKey[] {
  const steps: StepKey[] = ['listen', 'reflex', 'talk']
  if (dueCards(s).length || dueNotes(s).length || s.days[day]?.steps.review) steps.unshift('review')
  if (!isShort(s)) steps.push('notes')
  return steps
}

function withStudyDate(s: AppState): AppState {
  const today = dateString()
  return s.studyDates.includes(today) ? s : { ...s, studyDates: [...s.studyDates, today] }
}

export function setStep(day: number, step: StepKey, done: boolean) {
  update((prev) => {
    const s = done ? withStudyDate(prev) : prev
    const old = s.days[day]
    const steps = { ...old?.steps, [step]: done }
    // Bài đã xong ở chế độ 20 phút vẫn được tính là xong vào những ngày sau.
    const complete = requiredSteps(s, day).every((k) => steps[k]) || (done && !!old?.completedAt)
    const completedAt = complete ? old?.completedAt ?? dateString() : undefined
    return { ...s, days: { ...s.days, [day]: { steps, completedAt } } }
  })
}

export function setShortDay(day: number, short: boolean) {
  update((prev) => {
    const s = { ...prev, shortDate: short ? dateString() : null }
    const old = s.days[day]
    if (!old || old.completedAt || !requiredSteps(s, day).every((k) => old.steps[k])) return s
    return { ...s, days: { ...s.days, [day]: { ...old, completedAt: dateString() } } }
  })
}

/** Bài vừa học xong hôm nay vẫn hiện đến hết ngày; hôm sau mới sang bài mới. */
export function currentDay(s: AppState): number {
  const finishedToday = LESSONS.filter((l) => s.days[l.day]?.completedAt === dateString()).at(-1)
  const next = LESSONS.find((l) => !s.days[l.day]?.completedAt)
  return (finishedToday ?? next ?? LESSONS[LESSONS.length - 1]).day
}

/** Nói được: ôn sau 1, 3, 7, 14 ngày. Còn ngập ngừng: ngày mai. Chưa nói được: ôn lại từ đầu. */
export function reschedule(old: Schedule | undefined, rating: Rating): Schedule {
  const stage = old?.stage ?? 0
  // Luyện thêm khi chưa đến hạn thì giữ lịch cũ, để học lại trong ngày không đẩy lịch ra xa.
  if (old && old.due > dateString() && rating !== 'again') return old
  if (rating === 'again') return { stage: 0, due: dateString(1) }
  if (rating === 'hard') return { stage, due: dateString(1) }
  return { stage: Math.min(stage + 1, GAPS.length), due: dateString(GAPS[Math.min(stage, GAPS.length - 1)]) }
}

export const rateCard = (id: string, rating: Rating) =>
  update((s) => ({ ...withStudyDate(s), cards: { ...s.cards, [id]: reschedule(s.cards[id], rating) } }))

export const rateNote = (id: string, rating: Rating) =>
  update((s) => ({
    ...withStudyDate(s),
    notes: s.notes.map((n) => (n.id === id ? { ...n, ...reschedule(n, rating) } : n)),
  }))

export const addNote = (wrong: string, better: string, day: number) =>
  update((s) => ({
    ...withStudyDate(s),
    notes: [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        wrong, better, day, created: dateString(), stage: 0, due: dateString(1),
      },
      ...s.notes,
    ],
  }))

export const removeNote = (id: string) => update((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) }))
export const dueCards = (s: AppState) => Object.keys(s.cards).filter((id) => getDrill(id) && s.cards[id].due <= dateString())
export const dueNotes = (s: AppState) => s.notes.filter((n) => n.due <= dateString())
