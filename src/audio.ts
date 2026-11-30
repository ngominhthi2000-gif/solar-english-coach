export type PlayResult = 'done' | 'cancelled' | 'failed'
type Finish = (result: PlayResult) => void

let cancelCurrent: (() => void) | null = null
const blobs = new Map<string, Blob>()

export function stopAudio() {
  cancelCurrent?.()
}

/** Mỗi lúc chỉ phát một âm thanh; phát cái mới sẽ dừng cái cũ. */
function play(start: (finish: Finish) => () => void): Promise<PlayResult> {
  stopAudio()
  return new Promise((resolve) => {
    let settled = false
    let cleanup: (() => void) | null = null
    const cancel = () => finish('cancelled')
    const finish: Finish = (result) => {
      if (settled) return
      settled = true
      cleanup?.()
      if (cancelCurrent === cancel) cancelCurrent = null
      resolve(result)
    }
    cancelCurrent = cancel
    cleanup = start(finish)
    if (settled) cleanup()
  })
}

function startBlob(blob: Blob, rate: number, finish: Finish) {
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  audio.playbackRate = rate
  audio.onended = () => finish('done')
  audio.onerror = () => finish('failed')
  audio.play().catch(() => finish('failed'))
  return () => {
    audio.onended = null
    audio.onerror = null
    audio.pause()
    URL.revokeObjectURL(url)
  }
}

export const playBlob = (blob: Blob) => play((finish) => startBlob(blob, 1, finish))

function startSpeech(text: string, rate: number, finish: Finish) {
  if (!('speechSynthesis' in window)) {
    finish('failed')
    return () => {}
  }
  const speech = new SpeechSynthesisUtterance(text)
  speech.lang = 'en-GB'
  speech.rate = rate
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === 'en-GB')
  if (voice) speech.voice = voice
  speech.onend = () => finish('done')
  speech.onerror = () => finish('failed')
  // Một số máy Android không báo khi đọc xong.
  const timer = setTimeout(() => finish('failed'), 6000 + (text.length * 150) / rate)
  speechSynthesis.speak(speech)
  return () => {
    clearTimeout(timer)
    speech.onend = null
    speech.onerror = null
    speechSynthesis.cancel()
  }
}

async function loadClip(id: string): Promise<Blob | null> {
  const cached = blobs.get(id)
  if (cached) return cached
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}audio/${id}.mp3`)
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) return null
    const blob = await response.blob()
    blobs.set(id, blob)
    return blob
  } catch {
    return null
  }
}

/** Phát file tạo sẵn; nếu không có thì dùng giọng en-GB của điện thoại. */
export function playClip(id: string, text: string, rate = 1): Promise<PlayResult> {
  return play((finish) => {
    let stopped = false
    let stop: (() => void) | null = null
    void loadClip(id).then((blob) => {
      if (stopped) return
      stop = blob ? startBlob(blob, rate, finish) : startSpeech(text, rate, finish)
    })
    return () => {
      stopped = true
      stop?.()
    }
  })
}
