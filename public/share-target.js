// Ajouté au service worker (workbox importScripts) : reçoit les fichiers envoyés à Cadence
// depuis le menu Partager d'Android (ex. un export Slopes), les met de côté dans le cache
// « cadence-share », puis ouvre l'écran d'import de l'app.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return
  event.respondWith(
    (async () => {
      const target = new URL('./#/import-ski', self.registration.scope)
      try {
        const form = await event.request.formData()
        const cache = await caches.open('cadence-share')
        let i = 0
        for (const f of form.getAll('file')) {
          if (typeof f === 'string') continue
          await cache.put(`/shared/${Date.now()}-${i++}`, new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || 'partage.slopes') } }))
        }
        if (!i) target.hash = '#/import-ski?empty=1'
      } catch {
        target.hash = '#/import-ski?error=1'
      }
      return Response.redirect(target.href, 303)
    })(),
  )
})
