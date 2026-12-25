import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configured = Boolean(url && key)
export const supabase = createClient(url || 'https://unconfigured.invalid', key || 'unconfigured')

/** Shrinks phone photos before upload to save free-tier storage and mobile data. */
export async function compress(file: File, max = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a JPG, PNG or WebP picture.')
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error('This picture format is not supported. Use JPG, PNG or WebP.') }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.82))
  let blob = await toBlob('image/webp')
  // Some browsers cannot write WebP. Keep PNG for transparent logos, otherwise use JPEG.
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(file.type === 'image/png' ? 'image/png' : 'image/jpeg')
  if (!blob) throw new Error('Could not process this picture.')
  if (blob.size > 5 * 1024 * 1024) throw new Error('Picture is larger than 5 MB.')
  return blob
}

/** XHR upload so the user sees real progress. */
export async function upload(bucket: 'media' | 'attachments', folder: string, blob: Blob, onProgress?: (pct: number) => void) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Please sign in again.')
  const path = `${folder}/${crypto.randomUUID()}.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${url}/storage/v1/object/${bucket}/${path}`)
    xhr.setRequestHeader('Authorization', `Bearer ${data.session!.access_token}`)
    xhr.setRequestHeader('apikey', key!)
    xhr.setRequestHeader('Content-Type', blob.type)
    xhr.setRequestHeader('cache-control', 'max-age=31536000')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error('Upload failed. Please try again.')))
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'))
    xhr.send(blob)
  })
  return { path, publicUrl: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl }
}

/** Deletes a replaced or removed business image from storage. Built-in images are ignored. */
export async function removeMedia(publicUrl?: string | null) {
  const path = publicUrl?.split('/storage/v1/object/public/media/')[1]
  if (path) await supabase.storage.from('media').remove([path])
}
