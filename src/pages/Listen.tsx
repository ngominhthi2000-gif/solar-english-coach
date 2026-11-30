import { useEffect, useRef, useState } from 'react'
import { playClip, stopAudio } from '../audio'
import { Header, PlayButton, ShadowButton, Tabs } from '../components/ui'
import { setStep, useStore } from '../store'
import type { Check, Lesson, Line } from '../types'

const SLOW = 0.75
type Tab = 'understand' | 'shadow' | 'phrases'

function CheckCard({ check, number }: { check: Check; number: number }) {
  const [choice, setChoice] = useState<number | null>(null)
  return (
    <fieldset className="card check">
      <legend>{number}. {check.question}</legend>
      {check.options.map((option, i) => {
        const mark = choice === null ? '' : i === check.answer ? 'right' : i === choice ? 'wrong' : ''
        return (
          <button key={option} className={`option ${mark}`} disabled={choice !== null} onClick={() => setChoice(i)}>
            {mark === 'right' && '✓ '}{mark === 'wrong' && '✗ '}{option}
          </button>
        )
      })}
      {choice !== null && (
        <p role="status">{choice === check.answer ? 'Đúng. ' : 'Chưa đúng. '}{check.explain}</p>
      )}
    </fieldset>
  )
}

export function LineCard({ line, speaker, shadow = false, showEn = true, showVi = true }: {
  line: Line
  speaker?: string
  shadow?: boolean
  showEn?: boolean
  showVi?: boolean
}) {
  return (
    <div className={`card line ${speaker === 'John' ? 'john' : ''}`}>
      {speaker && <p className="label">{speaker}</p>}
      {showEn && <p className="en">{line.en}</p>}
      {showVi && <p className="vi">{line.vi}</p>}
      {line.note && showVi && <p className="muted">{line.note}</p>}
      <div className="row">
        <PlayButton id={line.id} text={line.en} />
        <PlayButton id={line.id} text={line.en} rate={SLOW} label="Chậm" />
        {shadow && <ShadowButton />}
      </div>
    </div>
  )
}

export function Listen({ lesson }: { lesson: Lesson }) {
  const state = useStore()
  const [tab, setTab] = useState<Tab>('understand')
  const [slow, setSlow] = useState(false)
  const [playingLine, setPlayingLine] = useState<number | null>(null)
  const [playError, setPlayError] = useState(false)
  const [showEn, setShowEn] = useState(false)
  const [showVi, setShowVi] = useState(false)
  const run = useRef(0)

  useEffect(() => () => {
    run.current += 1
    stopAudio()
  }, [])

  const stopAll = () => {
    run.current += 1
    stopAudio()
    setPlayingLine(null)
  }

  const playAll = async () => {
    const my = ++run.current
    setPlayError(false)
    for (let i = 0; i < lesson.dialogue.length; i++) {
      setPlayingLine(i)
      const line = lesson.dialogue[i]
      const result = await playClip(line.id, line.en, slow ? SLOW : 1)
      if (my !== run.current) return
      if (result !== 'done') {
        setPlayError(result === 'failed')
        break
      }
      await new Promise((resolve) => setTimeout(resolve, 350))
      if (my !== run.current) return
    }
    setPlayingLine(null)
  }

  const done = !!state.days[lesson.day]?.steps.listen

  return (
    <>
      <Header kicker={`Ngày ${lesson.day} · Nghe`} title={lesson.title}>
        <p>{lesson.goal}</p>
      </Header>
      <Tabs<Tab>
        value={tab}
        options={[['understand', 'Nghe hiểu'], ['shadow', 'Nhại theo'], ['phrases', 'Cụm từ']]}
        onChange={(t) => { stopAll(); setTab(t) }}
      />

      {tab === 'understand' && (
        <div className="stack">
          <div className="card player">
            <p>Nghe cả đoạn 2 lần khi chưa xem chữ, rồi trả lời 3 câu hỏi.</p>
            <button className="btn primary big" onClick={() => (playingLine === null ? void playAll() : stopAll())}>
              {playingLine === null ? '▶ Nghe cả đoạn' : `■ Dừng (câu ${playingLine + 1}/${lesson.dialogue.length})`}
            </button>
            <label className="switch">
              <input type="checkbox" checked={slow} onChange={(e) => { stopAll(); setSlow(e.target.checked) }} />
              Nghe chậm
            </label>
            {playError && <p className="error" role="alert">Không phát được âm thanh. Hãy kiểm tra âm lượng rồi thử lại.</p>}
          </div>
          {lesson.checks.map((check, i) => <CheckCard key={check.question} check={check} number={i + 1} />)}
        </div>
      )}

      {tab === 'shadow' && (
        <div className="stack">
          <p>Nghe từng câu, nhại theo nhịp và ngữ điệu, rồi nghe lại giọng mình.</p>
          <div className="row">
            <label className="switch"><input type="checkbox" checked={showEn} onChange={(e) => setShowEn(e.target.checked)} /> Hiện tiếng Anh</label>
            <label className="switch"><input type="checkbox" checked={showVi} onChange={(e) => setShowVi(e.target.checked)} /> Hiện tiếng Việt</label>
          </div>
          {lesson.dialogue.map((line) => (
            <LineCard key={line.id} line={line} speaker={line.speaker} shadow showEn={showEn} showVi={showVi} />
          ))}
        </div>
      )}

      {tab === 'phrases' && (
        <div className="stack">
          <h2>Cụm từ</h2>
          {lesson.phrases.map((line) => <LineCard key={line.id} line={line} />)}
          <h2>Mẫu câu</h2>
          {lesson.patterns.map((p) => (
            <div key={p.pattern} className="stack">
              <div className="pattern"><strong>{p.pattern}</strong><span>{p.vi}</span></div>
              {p.examples.map((line) => <LineCard key={line.id} line={line} />)}
            </div>
          ))}
          <p className="notice">{lesson.tip}</p>
        </div>
      )}

      <button className={`btn big ${done ? '' : 'primary'}`} onClick={() => {
        stopAll()
        setStep(lesson.day, 'listen', true)
        location.hash = '#/'
      }}>
        {done ? '✓ Đã xong phần nghe, về Hôm nay' : 'Tôi đã xong phần nghe'}
      </button>
    </>
  )
}
