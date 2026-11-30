import { useState } from 'react'
import { ReflexSession } from '../components/ReflexSession'
import { Header, RatingButtons } from '../components/ui'
import { getDrill, LESSONS } from '../lessons'
import { dueCards, dueNotes, isShort, rateNote, setStep, useStore } from '../store'
import type { Drill, Lesson, Note } from '../types'

type Mode = 'lesson' | 'review' | 'extra'

const shuffle = <T,>(list: T[]): T[] => {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function NoteReview({ notes, onFinish }: { notes: Note[]; onFinish: () => void }) {
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const note = notes[index]
  return (
    <section className="stack">
      <p className="muted center">Lỗi cũ {index + 1}/{notes.length}</p>
      <div className="card">
        <p className="label">Bạn từng nói</p>
        <p className="en">{note.wrong || '(Chỉ ghi câu đúng)'}</p>
        {shown ? (
          <>
            <p className="label">Câu đúng</p>
            <p className="en good">{note.better}</p>
          </>
        ) : (
          <p>Hãy nói lại câu đúng thành tiếng, rồi xem đáp án.</p>
        )}
      </div>
      {shown ? (
        <RatingButtons onRate={(rating) => {
          rateNote(note.id, rating)
          if (index + 1 >= notes.length) return onFinish()
          setIndex(index + 1)
          setShown(false)
        }} />
      ) : (
        <button className="btn primary big" onClick={() => setShown(true)}>Xem câu đúng</button>
      )}
    </section>
  )
}

interface Session { mode: Mode; drills: Drill[]; notes: Note[]; withFollowUp: boolean; part: 'drills' | 'notes' | 'done' }

export function Reflex({ lesson, initialMode }: { lesson: Lesson; initialMode: Mode | null }) {
  const state = useStore()
  const short = isShort(state)
  const cards = dueCards(state).map(getDrill).filter((d): d is Drill => !!d)
  const notes = dueNotes(state)

  const build = (mode: Mode): Session => {
    let drills: Drill[]
    if (mode === 'review') drills = shuffle(cards)
    else if (mode === 'extra') drills = shuffle(LESSONS.filter((l) => l.day <= lesson.day).flatMap((l) => l.drills)).slice(0, 8)
    else {
      const old = LESSONS.filter((l) => l.day < lesson.day && state.days[l.day]?.completedAt).flatMap((l) => l.drills)
      // Chêm 1 câu cũ vào bài mới để không học vẹt theo thứ tự.
      drills = short ? shuffle(lesson.drills).slice(0, 3) : shuffle([...lesson.drills, ...shuffle(old).slice(0, 1)])
    }
    const sessionNotes = mode === 'review' ? notes : []
    return {
      mode, drills, notes: sessionNotes,
      withFollowUp: mode === 'lesson' ? !short : true,
      part: drills.length ? 'drills' : sessionNotes.length ? 'notes' : 'done',
    }
  }

  const [session, setSession] = useState<Session | null>(() => (initialMode ? build(initialMode) : null))

  const start = (mode: Mode) => setSession(build(mode))
  const finish = () => {
    if (!session) return
    if (session.part === 'drills' && session.notes.length) return setSession({ ...session, part: 'notes' })
    if (session.mode === 'lesson') setStep(lesson.day, 'reflex', true)
    if (session.mode === 'review') setStep(lesson.day, 'review', true)
    setSession({ ...session, part: 'done' })
  }

  if (session?.part === 'drills') {
    return (
      <>
        <Header kicker={`Ngày ${lesson.day} · Phản xạ`} title={session.mode === 'review' ? 'Ôn câu cũ' : session.mode === 'extra' ? 'Hỏi đáp với John' : lesson.titleVi} />
        <ReflexSession
          drills={session.drills}
          withFollowUp={session.withFollowUp}
          thinkSeconds={state.thinkSeconds}
          saveRatings={session.mode !== 'extra'}
          onFinish={finish}
        />
        <button className="btn link" onClick={() => setSession(null)}>Thoát buổi luyện</button>
      </>
    )
  }
  if (session?.part === 'notes') {
    return (
      <>
        <Header kicker="Ôn tập" title="Sửa lỗi cũ" />
        <NoteReview notes={session.notes} onFinish={finish} />
      </>
    )
  }
  if (session?.part === 'done') {
    return (
      <>
        <Header kicker="Hoàn thành" title={session.mode === 'review' && !session.drills.length && !session.notes.length ? 'Hôm nay chưa có câu cần ôn' : 'Bạn đã luyện xong'} />
        <div className="card">
          <p>
            {session.mode === 'extra'
              ? 'Buổi luyện thêm không làm thay đổi lịch ôn.'
              : 'Câu nói được sẽ quay lại sau lâu hơn. Câu còn khó sẽ quay lại vào ngày mai.'}
          </p>
        </div>
        <div className="stack">
          <a className="btn primary big" href="#/">Về Hôm nay</a>
          <button className="btn" onClick={() => start('extra')}>Luyện thêm với câu ngẫu nhiên</button>
        </div>
      </>
    )
  }

  const due = cards.length + notes.length
  return (
    <>
      <Header kicker={`Ngày ${lesson.day} · Phản xạ`} title="Nghe hỏi, trả lời ngay">
        <p>Câu hỏi không hiện chữ. Trả lời ngắn cũng được, miễn là bạn nói thành tiếng.</p>
      </Header>
      <div className="stack">
        <button className="card action" onClick={() => start('lesson')}>
          <strong>Bài hôm nay</strong>
          <span>{short ? '3 câu chính, khoảng 8 phút' : `${lesson.drills.length} câu mới, thêm 1 câu cũ nếu có, kèm câu hỏi nối tiếp. Khoảng 20 phút`}</span>
        </button>
        <button className="card action" disabled={!due} onClick={() => start('review')}>
          <strong>Ôn tập</strong>
          <span>{due ? `${due} mục cần ôn hôm nay` : 'Chưa có mục nào cần ôn'}</span>
        </button>
        <button className="card action" onClick={() => start('extra')}>
          <strong>Luyện thêm</strong>
          <span>Câu hỏi ngẫu nhiên. Dùng khi Gemini hoặc ChatGPT hết lượt miễn phí.</span>
        </button>
      </div>
    </>
  )
}
