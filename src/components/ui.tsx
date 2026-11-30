import { useEffect, useRef, useState, type ReactNode } from 'react'
import { playBlob, playClip, stopAudio } from '../audio'
import { micErrorText, openMic, type Mic } from '../recorder'
import type { Rating } from '../types'

export function PlayButton({ id, text, rate = 1, label = 'Nghe' }: { id: string; text: string; rate?: number; label?: string }) {
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle')
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const toggle = async () => {
    if (state === 'playing') return stopAudio()
    setState('playing')
    const result = await playClip(id, text, rate)
    if (mounted.current) setState(result === 'failed' ? 'failed' : 'idle')
  }
  return (
    <button className={`btn small ${state === 'playing' ? 'active' : ''}`} onClick={toggle} aria-label={`${label}: ${text}`}>
      {state === 'playing' ? '■ Dừng' : state === 'failed' ? 'Lỗi, thử lại' : `▶ ${label}`}
    </button>
  )
}

export function BlobButton({ blob, label }: { blob: Blob; label: string }) {
  return <button className="btn small" onClick={() => void playBlob(blob)}>▶ {label}</button>
}

/** Ghi một câu để nhại theo. Bản ghi chỉ giữ tạm khi đang mở màn hình này. */
export function ShadowButton() {
  const [mode, setMode] = useState<'idle' | 'opening' | 'recording'>('idle')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState('')
  const mic = useRef<Mic | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clearTimeout(timer.current)
      mic.current?.cancel()
      mic.current = null
    }
  }, [])

  const stop = async () => {
    const active = mic.current
    if (!active) return
    mic.current = null
    clearTimeout(timer.current)
    const result = await active.stop()
    if (!alive.current) return
    setMode('idle')
    setBlob(result)
    void playBlob(result)
  }

  const start = async () => {
    stopAudio()
    setError('')
    setMode('opening')
    try {
      const opened = await openMic()
      if (!alive.current) return opened.cancel()
      mic.current = opened
      opened.start()
      setMode('recording')
      timer.current = window.setTimeout(stop, 15000)
    } catch (e) {
      if (!alive.current) return
      setMode('idle')
      setError(micErrorText(e))
    }
  }

  return (
    <>
      {mode === 'recording' ? (
        <button className="btn small recording" onClick={stop}>■ Dừng và nghe lại</button>
      ) : (
        <button className="btn small" disabled={mode === 'opening'} onClick={start}>● Nhại theo</button>
      )}
      {blob && mode === 'idle' && <BlobButton blob={blob} label="Giọng tôi" />}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

export function RatingButtons({ onRate }: { onRate: (r: Rating) => void }) {
  return (
    <div className="ratings">
      <button className="btn rate-again" onClick={() => onRate('again')}>Chưa nói được</button>
      <button className="btn rate-hard" onClick={() => onRate('hard')}>Còn ngập ngừng</button>
      <button className="btn rate-good" onClick={() => onRate('good')}>Nói được</button>
    </div>
  )
}

export function Tabs<T extends string>({ value, options, onChange }: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="tabs">
      {options.map(([key, label]) => (
        <button key={key} aria-pressed={key === value} onClick={() => { stopAudio(); onChange(key) }}>{label}</button>
      ))}
    </div>
  )
}

export function Header({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <p className="kicker">{kicker}</p>
      <h1>{title}</h1>
      {children}
    </header>
  )
}
