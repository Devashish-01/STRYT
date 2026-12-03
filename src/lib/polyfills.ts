/**
 * Runtime polyfills loaded before application and map dependencies.
 *
 * Android 11 ships Chrome Mobile WebView 90, while MapLibre GL v6 uses ES2022's
 * `Object.hasOwn` (Chrome 93+). Without this shim, opening /map or category map
 * sheets on WebView 90 throws `Object.hasOwn is not a function` and leaves map
 * internals half-initialized.
 */
const objectCtor = Object as ObjectConstructor & {
  hasOwn?: (obj: object, prop: PropertyKey) => boolean;
};
if (typeof objectCtor.hasOwn !== "function") {
  Object.defineProperty(Object, "hasOwn", {
    value: (obj: object, prop: PropertyKey): boolean =>
      Object.prototype.hasOwnProperty.call(obj, prop),
    configurable: true,
    writable: true,
  });
}
