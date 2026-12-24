// curl reads `[ ]` in a URL as a range to loop over ("globbing"). A SKU.io filter such as
// `?filter[type]=standard` is not a range, so curl stops with exit code 3 ("bad range in URL")
// before it sends anything, and an agent running the example sees no API error to learn from.
// `-g` (`--globoff`) turns globbing off.

/** `-g`, alone or in a cluster such as `-gsS`, or `--globoff`. */
const GLOB_OFF = /(^|\s)(-[a-zA-Z]*g[a-zA-Z]*|--globoff)(?=\s|$)/;
/** An empty `[]` (`location_kinds[]=fba`) is not a range, and curl sends it as it is. */
const BRACKETED_URL = /https?:\/\/[^\s"']*\[[^\]\s"'][^\s"']*/;

/** Every URL with a bracketed key in `text` that a curl command passes without `-g`. */
export function globbedCurlUrls(text) {
  const urls = [];
  const commands = text.replace(/\\\r?\n/g, ' ').matchAll(/(?:^|[\s`($])curl(\s[^\n]*)/gm);
  for (const [, args] of commands) {
    const url = args.match(BRACKETED_URL);
    if (url && !GLOB_OFF.test(args.slice(0, url.index)) && !GLOB_OFF.test(args.slice(url.index + url[0].length))) {
      urls.push(url[0]);
    }
  }
  return urls;
}
