"use strict";
var BUILD_ID = "20261222-06";
var CACHE_NAME = "grill-smart-web-" + BUILD_ID;
var APP_FILES = [
  "./index.html?build=20261222-06",
  "./styles.css?build=20261222-06",
  "./app.js?build=20261222-06",
  "./manifest.webmanifest?build=20261222-06"
];

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) { return cache.addAll(APP_FILES); })
      .then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(keys.filter(function(key) {
          return key.indexOf("grill-smart-web-") === 0 && key !== CACHE_NAME;
        }).map(function(key) { return caches.delete(key); }));
      })
      .then(function() { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(event) {
  if (event.request.method !== "GET") return;
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request, { cache: "no-store" }).then(function(response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, copy);
        });
      }
      return response;
    }).catch(function() {
      return caches.match(event.request).then(function(cached) {
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return caches.match("./index.html?build=20261222-06");
        }
        return Response.error();
      });
    })
  );
});
