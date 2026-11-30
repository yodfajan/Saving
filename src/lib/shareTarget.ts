/** Reads (and clears) photos the service worker received from the Android share sheet. */
export async function takeSharedFiles(): Promise<File[]> {
  if (!('caches' in window)) return []
  const cache = await caches.open('shared-files')
  const keys = await cache.keys()
  const files: File[] = []
  const sorted = [...keys].sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }))
  for (const req of sorted) {
    const res = await cache.match(req)
    if (!res) continue
    const blob = await res.blob()
    const name = decodeURIComponent(res.headers.get('x-file-name') ?? 'photo.jpg')
    files.push(new File([blob], name, { type: blob.type || 'image/jpeg' }))
  }
  await caches.delete('shared-files')
  return files
}
