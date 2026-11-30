import { useRef, useState, type FormEvent } from 'react'
import { Header, Tabs } from '../components/ui'
import { buildPrompt, RESCUE } from '../lessons'
import { addNote, removeNote, setStep, useStore } from '../store'
import type { Lesson } from '../types'
import { LineCard } from './Listen'

export type ExpertTab = 'talk' | 'rescue' | 'notes'

function Talk({ lesson }: { lesson: Lesson }) {
  const state = useStore()
  const text = buildPrompt(lesson, state.notes)
  const box = useRef<HTMLTextAreaElement>(null)
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const done = !!state.days[lesson.day]?.steps.talk

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('yes')
    } catch {
      box.current?.focus()
      box.current?.select()
      setCopied('failed')
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <p className="label">Tình huống</p>
        <h2>{lesson.roleplay.title}</h2>
        <ol className="steps">
          <li>Sao chép tình huống.</li>
          <li>Mở Gemini hoặc ChatGPT, dán vào khung chat và gửi.</li>
          <li>Bật chế độ giọng nói ngay trong cuộc trò chuyện đó.</li>
          <li>Nói khoảng 10 phút. Muốn kết thúc, hãy nói “Finish practice”.</li>
          <li>Quay lại đây, ghi 1–3 lỗi chính vào sổ câu.</li>
        </ol>
        <button className="btn primary big" onClick={() => void copy()}>
          {copied === 'yes' ? '✓ Đã sao chép' : 'Sao chép tình huống'}
        </button>
        {copied === 'failed' && (
          <p className="error" role="alert">Không tự sao chép được. Hãy nhấn giữ vào đoạn chữ bên dưới, chọn tất cả rồi sao chép.</p>
        )}
        <div className="row">
          <a className="btn" href="https://gemini.google.com/app" target="_blank" rel="noreferrer">Mở Gemini ↗</a>
          <a className="btn" href="https://chatgpt.com/" target="_blank" rel="noreferrer">Mở ChatGPT ↗</a>
        </div>
        <details open={copied === 'failed' || undefined}>
          <summary>Xem đoạn sẽ sao chép</summary>
          <textarea ref={box} readOnly rows={12} value={text} aria-label="Đoạn tình huống" />
        </details>
      </div>
      <p className="notice">
        Không nói tên nhà máy, thông số, bản vẽ hay thông tin nội bộ với AI. Đoạn sao chép có kèm tối đa 3 câu đúng mới nhất trong sổ câu.
      </p>
      <a className="card action" href="#/reflex/extra">
        <strong>Hết lượt miễn phí?</strong>
        <span>Luyện với câu hỏi có sẵn trong app</span>
      </a>
      <button className={`btn big ${done ? '' : 'primary'}`} onClick={() => {
        setStep(lesson.day, 'talk', true)
        location.hash = '#/expert/notes'
      }}>
        {done ? '✓ Đã luyện, mở sổ câu' : 'Tôi đã luyện xong, ghi lỗi'}
      </button>
    </div>
  )
}

function Notes({ lesson }: { lesson: Lesson }) {
  const state = useStore()
  const [wrong, setWrong] = useState('')
  const [better, setBetter] = useState('')
  const done = !!state.days[lesson.day]?.steps.notes

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!better.trim()) return
    addNote(wrong.trim(), better.trim(), lesson.day)
    setWrong('')
    setBetter('')
  }

  return (
    <div className="stack">
      <form className="card stack" onSubmit={submit}>
        <label>
          Câu bạn đã nói (không bắt buộc)
          <textarea rows={2} lang="en" value={wrong} onChange={(e) => setWrong(e.target.value)} placeholder="I responsible for testing." />
        </label>
        <label>
          Câu đúng
          <textarea rows={2} lang="en" value={better} onChange={(e) => setBetter(e.target.value)} placeholder="I'm responsible for testing." />
        </label>
        <button className="btn primary" disabled={!better.trim()}>Lưu vào sổ câu</button>
        <p className="muted">Hãy đọc to câu đúng 2 lần. Câu này sẽ vào phần ôn tập từ ngày mai.</p>
      </form>
      <button className={`btn big ${done ? '' : 'primary'}`} onClick={() => {
        setStep(lesson.day, 'notes', true)
        location.hash = '#/'
      }}>
        {done ? '✓ Đã xong, về Hôm nay' : 'Tôi đã ghi và đọc lại'}
      </button>
      <h2>Đã lưu ({state.notes.length})</h2>
      {state.notes.length === 0 && <p className="muted">Sổ câu đang trống. Sau khi nói chuyện với AI, hãy ghi lại 1–3 lỗi chính.</p>}
      {state.notes.map((note) => (
        <div className="card" key={note.id}>
          <p className="label">Ngày {note.day}</p>
          {note.wrong && <p className="en struck">{note.wrong}</p>}
          <p className="en good">{note.better}</p>
          <button className="btn small" onClick={() => {
            if (confirm(`Xóa câu “${note.better}” khỏi sổ câu?`)) removeNote(note.id)
          }}>Xóa</button>
        </div>
      ))}
    </div>
  )
}

export function Expert({ lesson, tab }: { lesson: Lesson; tab: ExpertTab }) {
  const titles = { talk: 'Gặp chuyên gia', rescue: 'Câu cứu nguy', notes: 'Sổ câu' }
  return (
    <>
      <Header kicker={`Ngày ${lesson.day} · Chuyên gia`} title={titles[tab]} />
      <Tabs<ExpertTab>
        value={tab}
        options={[['talk', 'Tình huống'], ['rescue', 'Cứu nguy'], ['notes', 'Sổ câu']]}
        onChange={(t) => { location.hash = `#/expert/${t}` }}
      />
      {tab === 'talk' && <Talk lesson={lesson} />}
      {tab === 'rescue' && (
        <div className="stack">
          <p>Luyện những câu này đến khi nói được ngay. Chưa hiểu thì hỏi lại, đừng đoán.</p>
          {RESCUE.map((line) => <LineCard key={line.id} line={line} shadow />)}
        </div>
      )}
      {tab === 'notes' && <Notes lesson={lesson} />}
    </>
  )
}
