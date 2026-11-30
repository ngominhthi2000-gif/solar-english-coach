import rescue from './lessons/rescue.json'
import type { Drill, Lesson, Line, Note } from './types'

// Thêm bài mới: chỉ cần tạo src/lessons/dayNN.json, app sẽ tự nhận.
const modules = import.meta.glob<Lesson>('./lessons/day*.json', { eager: true, import: 'default' })
export const LESSONS = Object.values(modules).sort((a, b) => a.day - b.day)
export const RESCUE = rescue as Line[]
export const getLesson = (day: number) => LESSONS.find((l) => l.day === day)

const DRILLS = new Map(LESSONS.flatMap((l) => l.drills).map((d) => [d.id, d]))
export const getDrill = (id: string): Drill | undefined => DRILLS.get(id)

export function buildPrompt(lesson: Lesson, notes: Note[]): string {
  const { roleplay } = lesson
  const recent = notes.slice(0, 3).map((n) => `- ${n.better}`)
  return `${roleplay.role}

Situation: ${roleplay.situation}
This is a fictional project. Do not ask me for real company, plant or project details.

Topics to ask me about:
${roleplay.topics.map((t) => `- ${t}`).join('\n')}

Rules:
- Speak only British English during the role-play. Use short, clear sentences.
- Ask ONE question at a time, then wait for my answer.
- I need time to think. Please be patient with pauses.
- Do not correct me during the conversation.
- If I say I do not understand, say it again more simply.
- Ask follow-up questions based on my answers.
- When I say "Finish practice", stop the role-play. Give me my 3 most important mistakes, with a better sentence for each. Explain briefly in Vietnamese. Then ask me to say the 3 better sentences aloud.${
    recent.length ? `\n\nI am practising these sentences. Give me chances to use them:\n${recent.join('\n')}` : ''
  }

Start by greeting me and asking your first question.`
}
