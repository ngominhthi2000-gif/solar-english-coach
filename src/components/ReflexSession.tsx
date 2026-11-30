import { useCallback, useEffect, useRef, useState } from 'react'
import { playClip, stopAudio } from '../audio'
import { micErrorText, openMic, type Mic } from '../recorder'
import { getFirst, saveFirst } from '../recordings'
import { rateCard } from '../store'
import type { Drill, Prompt, Rating } from '../types'
import { BlobButton, PlayButton, RatingButtons } from './ui'

const MAX_SECONDS = 30
const ORDER: Rating[] = ['again', 'hard', 'good']

type Phase = 'ready' | 'playing' | 'opening' | 'thinking' | 'recording' | 'saving' | 'feedback'
interface Item { drill: Drill; prompt: Prompt; isFollowUp: boolean; isLast: boolean; isRepeat: boolean }

function toItems(drill: Drill, withFollowUp: boolean, isRepeat = false): Item[] {
  const main = { drill, prompt: drill, isFollowUp: false, isLast: !withFollowUp, isRepeat }
  return withFollowUp
    ? [main, { drill, prompt: drill.followUp, isFollowUp: true, isLast: true, isRepeat }]
    : [main]
}

interface Props {
  drills: Drill[]
  withFollowUp: boolean
  thinkSeconds: number
  /** Luyện thêm thì không làm thay đổi lịch ôn. */
  saveRatings?: boolean
  onFinish: () => void
}

export function ReflexSession({ drills, withFollowUp, thinkSeconds, saveRatings = true, onFinish }: Props) {
  const [items, setItems] = useState<Item[]>(() => drills.flatMap((d) => toItems(d, withFollowUp)))
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [attempt, setAttempt] = useState(1)
  const [seconds, setSeconds] = useState(0)
  const [takes, setTakes] = useState<Blob[]>([])
  const [first, setFirst] = useState<Blob | null>(null)
  const [useMic, setUseMic] = useState(true)
  const [message, setMessage] = useState('')
  const [showQuestion, setShowQuestion] = useState(false)

  // Mỗi lượt có một số riêng; việc của lượt cũ bị bỏ qua nếu đã sang lượt mới.
  const run = useRef(0)
  const mic = useRef<Mic | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const worst = useRef<Rating>('good')

  const reset = useCallback(() => {
    run.current += 1
    clearInterval(timer.current)
    stopAudio()
    mic.current?.cancel()
    mic.current = null
  }, [])

  useEffect(() => {
    // Rời app giữa chừng thì tắt micro và cho làm lại câu đó.
    const onHide = () => {
      if (!document.hidden) return
      reset()
      setPhase((p) => (p === 'feedback' ? p : 'ready'))
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      reset()
    }
  }, [reset])

  const item = items[index]
  const prompt = item.prompt

  const finishAnswer = async () => {
    const my = run.current
    clearInterval(timer.current)
    const active = mic.current
    mic.current = null
    if (active) {
      setPhase('saving')
      const blob = await active.stop()
      if (my !== run.current) return
      if (blob.size) {
        setTakes((t) => [...t, blob])
        const previous = await getFirst(prompt.id)
        const saved = previous ? true : await saveFirst(prompt.id, blob)
        if (my !== run.current) return
        setFirst(attempt === 1 ? previous : first)
        if (!saved) setMessage('Không lưu được bản ghi đầu tiên trên máy. Bạn vẫn nghe lại được trong lượt này.')
      } else {
        setMessage('Bản ghi không có âm thanh. Hãy kiểm tra micro rồi nói lại.')
      }
    }
    setPhase('feedback')
  }

  const startAnswer = () => {
    const my = run.current
    clearInterval(timer.current)
    if (mic.current) {
      try {
        mic.current.start()
      } catch (e) {
        mic.current.cancel()
        mic.current = null
        setMessage(micErrorText(e))
      }
    }
    setPhase('recording')
    setSeconds(0)
    let elapsed = 0
    timer.current = window.setInterval(() => {
      if (my !== run.current) return
      elapsed += 1
      setSeconds(elapsed)
      if (elapsed >= MAX_SECONDS) void finishAnswer()
    }, 1000)
  }

  const ask = async (nextAttempt: number, withMic = useMic) => {
    reset()
    const my = run.current
    setAttempt(nextAttempt)
    setMessage('')
    setShowQuestion(false)
    setPhase('playing')
    const result = await playClip(prompt.id, prompt.question)
    if (my !== run.current) return
    if (result === 'failed') {
      setShowQuestion(true)
      setMessage('Không phát được âm thanh. Hãy đọc câu hỏi trên màn hình rồi trả lời.')
    }
    if (withMic) {
      setPhase('opening')
      try {
        const opened = await openMic()
        if (my !== run.current) return opened.cancel()
        mic.current = opened
      } catch (e) {
        if (my !== run.current) return
        setMessage(micErrorText(e))
        setUseMic(false)
        setPhase('ready')
        return
      }
    }
    setPhase('thinking')
    setSeconds(thinkSeconds)
    let left = thinkSeconds
    timer.current = window.setInterval(() => {
      if (my !== run.current) return
      left -= 1
      setSeconds(left)
      if (left <= 0) startAnswer()
    }, 1000)
  }

  const rate = (rating: Rating) => {
    reset()
    if (ORDER.indexOf(rating) < ORDER.indexOf(worst.current)) worst.current = rating
    let queue = items
    if (item.isLast) {
      // Câu làm lại cuối buổi chỉ để luyện thêm, vẫn giữ lịch ôn ngày mai.
      if (saveRatings && !item.isRepeat) rateCard(item.drill.id, worst.current)
      if (worst.current === 'again' && !item.isRepeat) {
        queue = [...items, ...toItems(item.drill, item.isFollowUp, true)]
        setItems(queue)
      }
      worst.current = 'good'
    }
    if (index + 1 >= queue.length) return onFinish()
    setIndex(index + 1)
    setPhase('ready')
    setAttempt(1)
    setTakes([])
    setFirst(null)
    setMessage('')
    setShowQuestion(false)
  }

  const busy = phase === 'playing' || phase === 'opening' || phase === 'saving'
  const ringLabel = {
    ready: 'Sẵn sàng', playing: 'Đang hỏi…', opening: 'Đang mở micro…', thinking: 'Chuẩn bị nói',
    recording: mic.current ? 'Đang ghi' : 'Đang nói', saving: 'Đang lưu…', feedback: 'Nghe lại',
  }[phase]

  return (
    <section className="reflex">
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={index} aria-label="Tiến độ buổi luyện">
        <span style={{ width: `${(index / items.length) * 100}%` }} />
      </div>
      <p className="muted center">
        Câu {index + 1}/{items.length}
        {item.isFollowUp && ' · Câu hỏi nối tiếp'}
        {item.isRepeat && ' · Luyện lại'}
        {phase !== 'ready' && ` · Lần ${attempt}`}
      </p>

      {phase !== 'feedback' && (
        <div className={`ring ${phase}`} aria-live="polite">
          <strong>{phase === 'thinking' || phase === 'recording' ? seconds : busy ? '…' : '?'}</strong>
          <span>{ringLabel}</span>
        </div>
      )}

      {message && <p className="notice" role="status">{message}</p>}
      {showQuestion && phase !== 'feedback' && <p className="question">{prompt.question}</p>}

      {phase === 'ready' && (
        <div className="stack">
          <p className="center">John sẽ hỏi một câu. Bạn nghe, chuẩn bị {thinkSeconds} giây rồi trả lời thành tiếng.</p>
          <button className="btn primary big" onClick={() => void ask(attempt)}>
            {useMic ? 'Nghe câu hỏi' : 'Nghe câu hỏi (không ghi âm)'}
          </button>
          {useMic ? (
            <button className="btn link" onClick={() => setUseMic(false)}>Luyện không ghi âm</button>
          ) : (
            <button className="btn link" onClick={() => { setUseMic(true); void ask(attempt, true) }}>Bật micro và thử lại</button>
          )}
        </div>
      )}
      {phase === 'thinking' && <button className="btn primary big" onClick={startAnswer}>Nói ngay</button>}
      {phase === 'recording' && <button className="btn recording big" onClick={() => void finishAnswer()}>■ Tôi nói xong</button>}

      {phase === 'feedback' && (
        <div className="stack">
          <div className="card">
            <p className="label">Câu hỏi</p>
            <p className="en">{prompt.question}</p>
            <p className="vi">{prompt.questionVi}</p>
            <PlayButton id={prompt.id} text={prompt.question} label="Nghe câu hỏi" />
          </div>
          <div className="card sample">
            <p className="label">Gợi ý ý trả lời</p>
            <ul>{prompt.hints.map((h) => <li key={h}>{h}</li>)}</ul>
            <p className="label">Câu trả lời mẫu</p>
            <p className="en">{prompt.sample}</p>
            <p className="vi">{prompt.sampleVi}</p>
            <PlayButton id={`${prompt.id}-sample`} text={prompt.sample} label="Nghe câu mẫu" />
            <p className="muted">Hãy thay bằng thông tin của bạn, không cần nói giống hệt.</p>
          </div>
          {(takes.length > 0 || first) && (
            <div className="row">
              {first && <BlobButton blob={first} label="Lần đầu tiên" />}
              {takes.map((blob, i) => <BlobButton key={i} blob={blob} label={`Lượt ${i + 1}`} />)}
            </div>
          )}
          {attempt === 1 ? (
            <>
              <button className="btn primary big" onClick={() => void ask(2)}>Nói lại lần 2</button>
              <details>
                <summary>Bỏ qua lần 2 và tự đánh giá</summary>
                <RatingButtons onRate={rate} />
              </details>
            </>
          ) : (
            <>
              <p className="center">Bạn thấy câu này thế nào?</p>
              <RatingButtons onRate={rate} />
              <button className="btn link" onClick={() => void ask(attempt + 1)}>Nói thêm lần nữa</button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
