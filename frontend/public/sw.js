self.addEventListener('push', event => {
  let dato = {};
  try { dato = event.data?.json() ?? {}; } catch { /* aviso sin datos */ }
  event.waitUntil(self.registration.showNotification(dato.title || 'Plumb', { body:dato.body || 'Tienes un nuevo aviso.', data:{ url:'/solicitudes?vista=maestro' } }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/solicitudes?vista=maestro'));
});
