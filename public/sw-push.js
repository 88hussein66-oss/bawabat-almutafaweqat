/* Service Worker push & system notification handlers for بوابة المتفوقات */

self.addEventListener('push', function (event) {
  var payload = {};
  try {
    if (event.data) {
      payload = event.data.json();
    }
  } catch (e) {
    try {
      payload = { body: event.data ? event.data.text() : '' };
    } catch (e2) {
      payload = {};
    }
  }

  var title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : 'إشعار جديد من بوابة المتفوقات';
  var body =
    typeof payload.body === 'string'
      ? payload.body.trim()
      : typeof payload.message === 'string'
      ? payload.message.trim()
      : 'يرجى فتح البوابة للاطلاع على آخر التحديثات.';
  var targetTab = typeof payload.targetTab === 'string' ? payload.targetTab : 'notices';
  var alertType = typeof payload.type === 'string' ? payload.type : 'notice';
  var tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim()
      : 'mutafawiqat_' + alertType + '_' + Date.now();

  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: tag,
      renotify: true,
      dir: 'rtl',
      lang: 'ar',
      vibrate: [200, 100, 200],
      data: {
        targetTab: targetTab,
        alertType: alertType,
        url: alertType === 'update' ? '/?action=update' : '/?tab=' + encodeURIComponent(targetTab),
      },
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var targetTab = typeof data.targetTab === 'string' ? data.targetTab : 'notices';
  var alertType = typeof data.alertType === 'string' ? data.alertType : 'notice';
  var targetUrl =
    typeof data.url === 'string' && data.url.startsWith('/')
      ? data.url
      : alertType === 'update'
      ? '/?action=update'
      : '/?tab=' + encodeURIComponent(targetTab);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          var client = clientList[i];
          if (client && 'focus' in client) {
            try {
              client.postMessage({
                type: 'MUTAFAWIQAT_NOTIFICATION_CLICK',
                targetTab: targetTab,
                alertType: alertType,
              });
            } catch (e) {
              // ignore postMessage errors
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
