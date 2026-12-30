// Reçoit les notifications, même application fermée
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('Romane & Matys', { body:e.data?.text() || 'Du nouveau sur l’application', icon:'icone-180.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type:'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});
