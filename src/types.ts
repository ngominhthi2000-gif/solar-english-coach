// Các trường "say" là cách đọc đầy đủ của số và ký hiệu, chỉ dùng khi tạo audio.
export interface Line { id: string; en: string; vi: string; note?: string; say?: string }
export interface Pattern { pattern: string; vi: string; examples: Line[] }
export interface DialogueLine extends Line { speaker: 'John' | 'Nam' }
export interface Check { question: string; options: string[]; answer: number; explain: string }
export interface Prompt { id: string; question: string; questionVi: string; hints: string[]; sample: string; sampleVi: string; questionSay?: string; sampleSay?: string }
export interface Drill extends Prompt { followUp: Prompt }
export interface Lesson {
  day: number
  title: string
  titleVi: string
  goal: string
  tip: string
  phrases: Line[]
  patterns: Pattern[]
  dialogue: DialogueLine[]
  checks: Check[]
  drills: Drill[]
  roleplay: { title: string; situation: string; role: string; topics: string[] }
}

export type StepKey = 'review' | 'listen' | 'reflex' | 'talk' | 'notes'
export type Rating = 'again' | 'hard' | 'good'
export interface Schedule { stage: number; due: string }
export interface Note extends Schedule { id: string; wrong: string; better: string; day: number; created: string }
export interface DayProgress { steps: Partial<Record<StepKey, boolean>>; completedAt?: string }
export interface AppState {
  version: 1
  days: Record<string, DayProgress>
  studyDates: string[]
  cards: Record<string, Schedule>
  notes: Note[]
  thinkSeconds: 3 | 5
  shortDate: string | null
}
