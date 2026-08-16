/**
 * Comments and indentation out of serialized source.
 *
 * Shared by every runtime this package inlines into a published page — the
 * animation runtime and the loading-screen runtime — because there is no reason
 * for two copies of a pure string function, and a second copy is the thing that
 * drifts.
 *
 * `String(fn)` returns the source *text*, so without this every explanatory
 * comment in a runtime file — and every tab of indentation — is downloaded by
 * every guest opening the invitation on mobile data. It roughly halves the
 * payload, and it keeps internal commentary off a page strangers can read.
 *
 * Deliberately not a minifier. Newlines are preserved, so automatic semicolon
 * insertion behaves exactly as it did in the source; only comments and leading
 * whitespace go. String literals are tracked so a `//` inside one survives.
 *
 * The one thing it cannot see is a regex literal — `/x/` would be read as the
 * start of a comment. **No runtime that goes through this may contain one.**
 * Both current runtimes are checked by parsing their serialized output with
 * `new Function`, so a mangled one fails in the test suite rather than on a
 * published page.
 */
export const stripForInlineScript = (source: string): string => {
  let out = "";
  let quote = "";

  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    const next = source[index + 1];

    if (quote) {
      out += char;
      if (char === "\\") {
        out += source[++index] ?? "";
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }

    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      out += char;
      continue;
    }

    if (char === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index++;
      out += "\n";
      continue;
    }

    if (char === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
        index++;
      }
      index++;
      continue;
    }

    out += char;
  }

  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
};

