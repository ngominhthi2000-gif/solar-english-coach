import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { stopAudio } from './audio'
import { getLesson } from './lessons'
import { Expert, type ExpertTab } from './pages/Expert'
import { Listen } from './pages/Listen'
import { Reflex } from './pages/Reflex'
import { Today } from './pages/Today'
import { currentDay, useSaveFailed, useStore } from './store'
import './styles.css'

const NAV = [
  ['', 'Hôm nay', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  ['listen', 'Nghe', 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z'],
  ['reflex', 'Phản xạ', 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3'],
  ['expert', 'Chuyên gia', 'M4 5h16v11H10l-5 4v-4H4z'],
] as const

const readRoute = () => location.hash.replace(/^#\/?/, '').split('/')

function UpdateBanner() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const [failed, setFailed] = useState(false)

  const start = useCallback(async () => {
    const reg = await navigator.serviceWorker.register('./sw.js')
    setRegistration(reg)
    const check = () => {
      // Lần cài đầu tiên chưa có bản cũ nên không cần báo cập nhật.
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting)
    }
    const watched = new Set<ServiceWorker>()
    const watch = () => {
      const worker = reg.installing
      if (!worker || watched.has(worker)) return
      watched.add(worker)
      setFailed(false)
      let installed = false
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') installed = true
        // Bị loại trước khi cài xong nghĩa là tải chưa đủ. Phần đã tải vẫn được giữ.
        if (worker.state === 'redundant' && !installed) setFailed(true)
        check()
      })
    }
    check()
    watch()
    reg.addEventListener('updatefound', watch)
  }, [])

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    start().catch((error) => console.error('Không bật được chế độ offline', error))
  }, [start])

  if (failed && !waiting) {
    return (
      <div className="banner" role="status">
        <span>Chưa tải xong bài để học khi mất mạng.</span>
        <button className="btn small" onClick={() => {
          setFailed(false)
          // Nếu lần cài đầu bị lỗi thì phải đăng ký lại; có bản cũ rồi thì chỉ cần kiểm tra bản mới.
          const retry = registration?.active ? registration.update() : start()
          retry.catch(() => setFailed(true))
        }}>Tải tiếp</button>
      </div>
    )
  }
  if (!waiting) return null
  return (
    <div className="banner" role="status">
      <span>Có bài hoặc bản app mới.</span>
      <button className="btn small" onClick={() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
        waiting.postMessage('update')
      }}>Cập nhật</button>
    </div>
  )
}

function App() {
  const state = useStore()
  const saveFailed = useSaveFailed()
  const [route, setRoute] = useState(readRoute)
  const [selected, setSelected] = useState<number | null>(null)

  useEffect(() => {
    const onChange = () => {
      stopAudio()
      setRoute(readRoute())
      scrollTo(0, 0)
    }
    addEventListener('hashchange', onChange)
    // Xin trình duyệt không tự xóa dữ liệu khi máy thiếu bộ nhớ.
    void navigator.storage?.persist?.().catch(() => false)
    return () => removeEventListener('hashchange', onChange)
  }, [])

  const lesson = getLesson(selected ?? currentDay(state))!
  const [page, sub] = route
  const mode = sub === 'lesson' || sub === 'review' || sub === 'extra' ? sub : null
  const tab: ExpertTab = sub === 'rescue' || sub === 'notes' ? sub : 'talk'

  return (
    <>
      <UpdateBanner />
      {saveFailed && (
        <div className="banner warn" role="alert">Điện thoại không lưu được tiến độ. Hãy kiểm tra bộ nhớ và không dùng chế độ ẩn danh.</div>
      )}
      <main>
        {page === 'listen' ? <Listen key={lesson.day} lesson={lesson} />
          : page === 'reflex' ? <Reflex key={`${lesson.day}-${mode}`} lesson={lesson} initialMode={mode} />
          : page === 'expert' ? <Expert lesson={lesson} tab={tab} />
          : <Today lesson={lesson} onSelect={setSelected} />}
      </main>
      <nav aria-label="Các phần chính">
        {NAV.map(([key, label, path]) => (
          <a key={key} href={`#/${key}`} aria-current={(page || '') === key ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
            {label}
          </a>
        ))}
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
