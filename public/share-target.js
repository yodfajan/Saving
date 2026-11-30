/*
 * Receives photos shared to the installed app (Android share sheet, manifest "share_target").
 * Loaded into the service worker with importScripts. The photos are parked in Cache Storage
 * and the app is opened at scan?shared=N, which picks them up and scans them.
 */
const SHARE_CACHE = 'shared-files'

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return

  event.respondWith(
    (async () => {
      const base = url.pathname.replace(/share-target$/, '')
      try {
        const form = await event.request.formData()
        const files = form.getAll('images').filter((f) => typeof f === 'object' && f && 'size' in f && f.size > 0)
        await caches.delete(SHARE_CACHE)
        const cache = await caches.open(SHARE_CACHE)
        await Promise.all(
          files.map((f, i) =>
            cache.put(
              new Request(new URL(`${base}__shared__/${i}`, url.origin).href),
              new Response(f, {
                headers: { 'content-type': f.type || 'image/jpeg', 'x-file-name': encodeURIComponent(f.name || `photo-${i}.jpg`) },
              }),
            ),
          ),
        )
        return Response.redirect(`${base}scan?shared=${files.length}`, 303)
      } catch (err) {
        return Response.redirect(`${base}scan?shared=0`, 303)
      }
    })(),
  )
})
