export const isObject = (value: unknown): value is Record<any, any> =>
  value !== null && typeof value === "object";
export const isFunction = (value: unknown): value is (...args: any) => any =>
  typeof value === "function";
export const isString = (value: unknown): value is string =>
  typeof value === "string";
export const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean";
export const isNumber = (value: unknown): value is number =>
  typeof value === "number";
export const isUndef = (value: unknown): value is undefined =>
  typeof value === "undefined";

// Minimal, dependency-free typing for `process.env.NODE_ENV`. Kept as a
// module-local ambient declaration (rather than pulling in all of @types/node
// into this browser package) so the literal `process.env.NODE_ENV` is still
// statically replaced by the bundler.
declare const process: { env: { NODE_ENV?: string } };

export const isDev =
  process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
