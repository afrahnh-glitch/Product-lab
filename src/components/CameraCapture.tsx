import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, RefreshCcw, SwitchCamera } from 'lucide-react'
import { Button } from './ui'
import { compressForVision } from '@/lib/image'
import { IN_CLAUDE } from '@/lib/runtime'

/**
 * كاميرا مباشرة (getUserMedia) مع التقاط عدة صور، وبديل تلقائي لكاميرا النظام
 * عبر input capture في حال عدم توفر الصلاحية — يعمل على iPhone/Safari.
 */
export function CameraCapture({ onCapture, disabled }: { onCapture: (dataUrl: string) => void; disabled?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // داخل Claude لا يُسمح بالكاميرا المباشرة؛ نستخدم كاميرا الجهاز عبر اختيار الصورة
  const [state, setState] = useState<'idle' | 'starting' | 'live' | 'denied' | 'unsupported'>(IN_CLAUDE ? 'unsupported' : 'idle')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [flash, setFlash] = useState(false)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const start = useCallback(
    async (mode = facing) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unsupported')
        return
      }
      setState('starting')
      stop()
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1440 } },
          audio: false,
        })
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => undefined)
        }
        setState('live')
      } catch {
        setState('denied')
      }
    },
    [facing, stop],
  )

  useEffect(() => () => stop(), [stop])

  const capture = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const max = 1800
    const scale = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * scale)
    c.height = Math.round(v.videoHeight * scale)
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
    onCapture(c.toDataURL('image/jpeg', 0.88))
    setFlash(true)
    setTimeout(() => setFlash(false), 180)
  }

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    for (const f of Array.from(files)) {
      try {
        onCapture(await compressForVision(f))
      } catch {
        /* تُتجاهل الملفات غير المدعومة */
      }
    }
  }

  return (
    <div>
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-burgundy-700 sm:aspect-[4/3]">
        <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
        {state === 'live' && (
          <>
            {/* إطار توجيهي */}
            <div className="pointer-events-none absolute inset-8 rounded-3xl border border-white/40" />
            <p className="absolute inset-x-0 top-4 text-center text-xs text-white/85">ضعي العبوة داخل الإطار، وصوّري الخلف لقراءة المكونات</p>
            <div className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${flash ? 'opacity-70' : 'opacity-0'}`} />
          </>
        )}
        {state !== 'live' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-ivory-100">
            <Camera className="h-10 w-10 opacity-80" />
            <p className="max-w-xs text-sm leading-6 opacity-90">
              {state === 'denied'
                ? 'لم يُسمح بالوصول إلى الكاميرا. يمكنك استخدام كاميرا الجهاز مباشرة.'
                : state === 'unsupported'
                  ? IN_CLAUDE
                    ? 'صوّري العبوة من الأمام، ثم صوّري قائمة المكونات على ظهرها — يمكنك التقاط عدة صور للمنتج نفسه.'
                    : 'المتصفح لا يدعم الكاميرا المباشرة هنا. استخدمي كاميرا الجهاز.'
                  : 'صوّري العبوة من الأمام ثم من الخلف — يمكنك التقاط عدة صور للمنتج نفسه.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {state !== 'denied' && state !== 'unsupported' && (
                <Button onClick={() => start()} disabled={disabled || state === 'starting'} variant="champagne">
                  <Camera /> {state === 'starting' ? 'جارٍ التشغيل…' : 'تشغيل الكاميرا'}
                </Button>
              )}
              <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={disabled}>
                <ImagePlus /> {IN_CLAUDE ? 'التقاط صورة' : 'كاميرا الجهاز'}
              </Button>
            </div>
          </div>
        )}
      </div>
      {state === 'live' && (
        <div className="mt-4 flex items-center justify-center gap-6">
          <Button
            variant="ghost"
            size="icon"
            aria-label="تبديل الكاميرا"
            onClick={() => {
              const next = facing === 'environment' ? 'user' : 'environment'
              setFacing(next)
              start(next)
            }}
          >
            <SwitchCamera />
          </Button>
          <button
            onClick={capture}
            disabled={disabled}
            aria-label="التقاط صورة"
            className="grid h-[72px] w-[72px] place-items-center rounded-full border-4 border-rose-dusty bg-white shadow-lift transition active:scale-95 disabled:opacity-50"
          >
            <span className="h-14 w-14 rounded-full bg-burgundy" />
          </button>
          <Button variant="ghost" size="icon" aria-label="إعادة تشغيل" onClick={() => start()}>
            <RefreshCcw />
          </Button>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onFiles(e.target.files)} />
    </div>
  )
}
