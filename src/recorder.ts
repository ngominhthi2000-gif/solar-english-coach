export interface Mic {
  start(): void
  stop(): Promise<Blob>
  cancel(): void
}

export function micErrorText(error: unknown): string {
  if (!window.isSecureContext) return 'Micro chỉ hoạt động khi mở app bằng địa chỉ HTTPS.'
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError') {
    return 'App chưa được dùng micro. Hãy cho phép micro trong cài đặt trang web của Chrome và quyền ứng dụng của điện thoại.'
  }
  if (name === 'NotFoundError') return 'Không tìm thấy micro trên máy.'
  if (name === 'NotReadableError') return 'Micro đang được ứng dụng khác sử dụng.'
  return 'Không mở được micro. Hãy thử lại.'
}

/** Mở micro nhưng chưa ghi. Luôn phải gọi stop() hoặc cancel() để tắt micro. */
export async function openMic(): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
    throw new Error('Trình duyệt không hỗ trợ ghi âm')
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const release = () => stream.getTracks().forEach((track) => track.stop())
  try {
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t))
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    const result = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        release()
        resolve(new Blob(chunks, { type: recorder.mimeType }))
      }
    })
    const end = () => {
      if (recorder.state === 'inactive') release()
      else recorder.stop()
    }
    return {
      start: () => recorder.start(),
      stop: () => {
        end()
        return result
      },
      cancel: end,
    }
  } catch (error) {
    release()
    throw error
  }
}
