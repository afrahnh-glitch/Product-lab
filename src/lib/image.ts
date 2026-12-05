import imageCompression from 'browser-image-compression'

export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

/**
 * ضغط الصورة مع الحفاظ على وضوح النصوص الصغيرة على العبوة:
 * حد أقصى 1800px للضلع الأطول وجودة 0.85 — كافٍ لقراءة INCI مع حجم معقول.
 */
export async function compressForVision(file: File): Promise<string> {
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (!ACCEPTED.includes(file.type) && !isHeic && file.type !== '') throw new Error('UNSUPPORTED')
  const out = await imageCompression(file, {
    maxWidthOrHeight: 1800,
    maxSizeMB: 0.9,
    initialQuality: 0.85,
    fileType: 'image/jpeg',
    useWebWorker: true,
  })
  return await imageCompression.getDataUrlFromFile(out)
}

/** صورة مصغرة للحفظ في مكتبة المنتجات */
export async function thumbnail(dataUrl: string, max = 640): Promise<string> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}

export function dataUrlBytes(d: string) {
  return Math.round((d.length * 3) / 4)
}
