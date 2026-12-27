import { Parser } from "htmlparser2";

const NOT_CONTENT = new Set(["script", "style", "noscript", "nav", "footer", "svg"]);

// Far deeper than any real page. Beyond it, parsing gets slow enough to block the server.
const MAX_DEPTH = 1000;

/** Reads a page in one pass. Pages come from strangers, so extreme nesting is refused. */
export function readHtml(html: string) {
  let title = "";
  let text = "";
  const jsonLd: string[] = [];
  let depth = 0;
  let hiddenDepth = 0;
  let inTitle = false;
  let inJsonLd = false;

  const parser = new Parser({
    onopentag(name, attributes) {
      if (++depth > MAX_DEPTH) throw new Error("The page is nested too deeply to read");
      if (NOT_CONTENT.has(name)) hiddenDepth++;
      if (name === "title" && !hiddenDepth && !title) inTitle = true;
      if (name === "script" && attributes.type?.trim().toLowerCase() === "application/ld+json") {
        inJsonLd = true;
        jsonLd.push("");
      }
      // Tags become spaces, otherwise "<li>React</li><li>Node</li>" reads "ReactNode".
      text += " ";
    },
    ontext(part) {
      if (inJsonLd) jsonLd[jsonLd.length - 1] += part;
      else if (inTitle) title += part;
      else if (!hiddenDepth) text += part;
    },
    onclosetag(name) {
      depth--;
      if (NOT_CONTENT.has(name)) hiddenDepth--;
      if (name === "title") inTitle = false;
      if (name === "script") inJsonLd = false;
      text += " ";
    },
  });
  parser.end(html);
  return { title, text, jsonLd };
}
