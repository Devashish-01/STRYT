// Shims for Android System WebView 90 (Android 11 devices that have not updated it). main.tsx imports this first, and
// vite.config.ts puts the same text at the top of the map's tile worker, which has its own global scope. Plain script
// with no imports or exports so both can use it as it is.
//
// Object.hasOwn (Chrome 93+): MapLibre GL v6 calls it on the map and in the worker.
// Array/String/TypedArray.at and crypto.randomUUID (Chrome 92+): MapLibre, role switching, analytics, catalogue items.
(function () {
  "use strict";
  function define(target, name, value) {
    if (typeof target[name] !== "function") {
      Object.defineProperty(target, name, { value: value, configurable: true, writable: true });
    }
  }

  define(Object, "hasOwn", function (object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  });

  function at(index) {
    var i = Math.trunc(index) || 0;
    if (i < 0) i += this.length;
    return i < 0 || i >= this.length ? undefined : this[i];
  }
  define(Array.prototype, "at", at);
  define(String.prototype, "at", at);
  define(Object.getPrototypeOf(Int8Array.prototype), "at", at);

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    define(crypto, "randomUUID", function () {
      var b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 15) | 64; // version 4
      b[8] = (b[8] & 63) | 128; // RFC 4122 variant
      var h = "";
      for (var k = 0; k < 16; k++) h += (b[k] < 16 ? "0" : "") + b[k].toString(16);
      return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
    });
  }
})();
