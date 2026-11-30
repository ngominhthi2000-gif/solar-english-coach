import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Header } from '../components/ui'
import { getLesson } from '../lessons'
import { OUTLINE, WEEKS } from '../outline'
import { dateString, dueCards, dueNotes, getState, isShort, parseState, requiredSteps, setShortDay, setStep, update, useStore } from '../store'
import type { Lesson, StepKey } from '../types'

const STEPS: Record<StepKey, { title: string; href: string; full: number; short: number }> = {
  review: { title: 'Ôn câu và lỗi cũ', href: '#/reflex/review', full: 10, short: 3 },
  listen: { title: 'Nghe và nhại theo', href: '#/listen', full: 15, short: 5 },
  reflex: { title: 'Luyện phản xạ', href: '#/reflex/lesson', full: 20, short: 8 },
  talk: { title: 'Gặp chuyên gia', href: '#/expert/talk', full: 10, short: 4 },
  notes: { title: 'Ghi lỗi và nói lại', href: '#/expert/notes', full: 5, short: 0 },
}

interface InstallEvent extends Event { prompt(): Promise<unknown> }
let installEvent: InstallEvent | null = null
const installListeners = new Set<() => void>()
const setInstallEvent = (event: InstallEvent | null) => {
  installEvent = event
  installListeners.forEach((fn) => fn())
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  setInstallEvent(e as InstallEvent)
})
window.addEventListener('appinstalled', () => setInstallEvent(null))

function Settings({ lesson }: { lesson: Lesson }) {
  const state = useStore()
  const [message, setMessage] = useState('')
  const [canInstall, setCanInstall] = useState(!!installEvent)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const refresh = () => setCanInstall(!!installEvent)
    installListeners.add(refresh)
    return () => { installListeners.delete(refresh) }
  }, [])

  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `solar-english-${dateString()}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    setMessage('Đã tạo file sao lưu. Hãy kiểm tra trong thư mục Tải xuống.')
  }

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const next = parseState(await file.text())
      const count = Object.values(next.days).filter((d) => d.completedAt).length
      if (!confirm(`File có ${count} bài đã học và ${next.notes.length} câu trong sổ. Thay toàn bộ dữ liệu hiện tại?`)) return
      update(() => next)
      setMessage('Đã khôi phục dữ liệu.')
    } catch {
      setMessage('File này không phải bản sao lưu hợp lệ. Dữ liệu hiện tại không thay đổi.')
    }
  }

  return (
    <section className="stack">
      <h2>Cài đặt</h2>
      <div className="card stack">
        <label className="switch">
          <input type="checkbox" checked={isShort(state)} onChange={(e) => setShortDay(lesson.day, e.target.checked)} />
          Hôm nay bận, chỉ học 20 phút
        </label>
        <label className="switch">
          <input type="checkbox" checked={state.thinkSeconds === 3} onChange={(e) => update((s) => ({ ...s, thinkSeconds: e.target.checked ? 3 : 5 }))} />
          Chuẩn bị 3 giây thay vì 5 giây
        </label>
        {canInstall && (
          <button className="btn primary" onClick={() => {
            void installEvent?.prompt()
            setInstallEvent(null)
          }}>Cài app lên điện thoại</button>
        )}
      </div>
      <div className="card stack">
        <p>Tiến độ và bản ghi âm chỉ nằm trên máy này. Xóa dữ liệu trang web trong Chrome có thể làm mất chúng. Bản sao lưu gồm tiến độ và sổ câu, không có bản ghi âm.</p>
        <div className="row">
          <button className="btn" onClick={backup}>Sao lưu</button>
          <button className="btn" onClick={() => input.current?.click()}>Khôi phục</button>
          <input ref={input} type="file" accept=".json,application/json" hidden onChange={restore} />
        </div>
        {message && <p className="notice" role="status">{message}</p>}
      </div>
    </section>
  )
}

export function Today({ lesson, onSelect }: { lesson: Lesson; onSelect: (day: number) => void }) {
  const state = useStore()
  const short = isShort(state)
  const progress = state.days[lesson.day]
  const steps = requiredSteps(state, lesson.day)
  const doneCount = steps.filter((k) => progress?.steps[k]).length
  const due = dueCards(state).length + dueNotes(state).length
  const next = steps.find((k) => !progress?.steps[k])
  const completed = Object.values(state.days).filter((d) => d.completedAt).length
  const nextLesson = getLesson(lesson.day + 1)

  return (
    <>
      <Header kicker={`Ngày ${lesson.day}/30`} title={lesson.titleVi}>
        <p>{lesson.goal}</p>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-label="Các bước đã xong hôm nay">
          <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </Header>

      {next ? (
        <a className="btn primary big" href={STEPS[next].href}>
          {doneCount ? 'Học tiếp' : 'Bắt đầu'}: {STEPS[next].title}
        </a>
      ) : (
        <div className="card finished">
          <strong>Bạn đã xong bài ngày {lesson.day}.</strong>
          {nextLesson ? (
            <button className="btn" onClick={() => onSelect(nextLesson.day)}>Xem bài ngày {nextLesson.day}</button>
          ) : (
            <p>Bài tiếp theo đang được soạn. Bạn vẫn có thể luyện thêm hoặc ôn tập.</p>
          )}
        </div>
      )}

      <ul className="today">
        {steps.map((key) => {
          const step = STEPS[key]
          const done = !!progress?.steps[key]
          return (
            <li key={key} className={done ? 'done' : ''}>
              <button
                className="tick"
                aria-pressed={done}
                aria-label={`Đánh dấu ${done ? 'chưa xong' : 'đã xong'}: ${step.title}`}
                onClick={() => setStep(lesson.day, key, !done)}
              >{done ? '✓' : ''}</button>
              <a href={step.href}>
                <strong>{step.title}</strong>
                <span>
                  {short ? step.short : step.full} phút
                  {key === 'review' && due > 0 && ` · ${due} mục cần ôn`}
                </span>
              </a>
            </li>
          )
        })}
      </ul>

      <div className="stats">
        <div><strong>{completed}</strong><span>bài đã học</span></div>
        <div><strong>{state.studyDates.length}</strong><span>ngày có luyện</span></div>
        <div><strong>{state.notes.length}</strong><span>câu trong sổ</span></div>
      </div>

      <h2>Lộ trình 30 ngày</h2>
      {WEEKS.map((week) => (
        <details key={week.title} open={(lesson.day >= week.from && lesson.day <= week.to) || undefined} className="week">
          <summary>{week.title}</summary>
          <ol start={week.from}>
            {OUTLINE.slice(week.from - 1, week.to).map((title, i) => {
              const day = week.from + i
              const ready = !!getLesson(day)
              return (
                <li key={day}>
                  <button disabled={!ready} aria-current={day === lesson.day || undefined} onClick={() => { onSelect(day); scrollTo(0, 0) }}>
                    <span>{day}. {title}</span>
                    <small>{state.days[day]?.completedAt ? '✓ Đã học' : ready ? 'Sẵn sàng' : 'Đang soạn'}</small>
                  </button>
                </li>
              )
            })}
          </ol>
        </details>
      ))}

      <Settings lesson={lesson} />
    </>
  )
}
