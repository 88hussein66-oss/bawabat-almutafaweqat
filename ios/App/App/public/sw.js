/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-25ee6505'], (function (workbox) { 'use strict';

  importScripts("/sw-push.js");
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "index.html",
    "revision": "a6321ee14cc08f90f91b5fb29b6a6fa2"
  }, {
    "url": "src/assets/images/school_campus_editorial_1796047577226.jpg",
    "revision": "9d3a37a01d0a94fa226803eaa7a0ef08"
  }, {
    "url": "assets/workbox-window.prod.es5-Dxeuga9-.js",
    "revision": null
  }, {
    "url": "assets/web-c0qiVph3.js",
    "revision": null
  }, {
    "url": "assets/web-KEAf2PG6.js",
    "revision": null
  }, {
    "url": "assets/web-JoKksbuX.js",
    "revision": null
  }, {
    "url": "assets/web-BnzxwgjU.js",
    "revision": null
  }, {
    "url": "assets/index-vAcHbzsf.css",
    "revision": null
  }, {
    "url": "assets/index-Ba46bHqb.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_9ad1f249_1ea90514.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____iq.edu.abu_edwad_baneen_e1b84b94.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____iq.edu.abu_edwad_baneen_b0ba17b1.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____iq.edu.abu_edwad_baneen_a87637cd.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____iq.edu.abu_edwad_baneen_28271560.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____iq.edu.abu_edwad_baneen_13d337ec.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____com.miui.home_c8d35af0.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____com.google.android.gms_a58bfd2d.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____com.android.chrome_7c768571.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_____-__-__-__-__-__-____com.android.chrome_311c324b.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/FB_IMG_1796283008681_8d8ba69f.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/617085792_122118054087076491_147900909974958678_n_d5c36dd2.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/35080_c1aec6fd.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/35079_d104ab12.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/35078_88c396f2.jpg",
    "revision": null
  }, {
    "url": "pwa-192x192.png",
    "revision": "d5cc6f30752fc5854b5fd9b996ef77c1"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b5bbf657c211b304fb9b2a20a78107b9"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9ef1b5fcf721dba70c4716ae67da5ac3"
  }, {
    "url": "assets/aistudio/617085792_122118054087076491_147900909974958678_n_d5c36dd2.jpg",
    "revision": "c2a7a66db95e4cb838a4295394846331"
  }, {
    "url": "assets/aistudio/FB_IMG_1796283008681_8d8ba69f.jpg",
    "revision": "11c3a1152afd2ae0435afe0db54de443"
  }, {
    "url": "assets/aistudio/image_9ad1f249_1ea90514.jpg",
    "revision": "015f0af7a8f498215505600ba3496869"
  }, {
    "url": "manifest.webmanifest",
    "revision": "c7825c8bfdcce1099dc030521bf4fc6f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/\.well-known\//, /^\/__\//]
  }));
  workbox.registerRoute(/^https?:\/\/[^/]+\/__\/.*/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^https?:\/\/[^/]+\/api\/.*/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^https?:\/\/[^/]+\/(manifest\.webmanifest|manifest\.json|favicon\.ico|apple-touch-icon\.png|pwa-.*\.png)(\?.*)?$/i, new workbox.NetworkFirst({
    "cacheName": "app-identity-assets",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 86400
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
