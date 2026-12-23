#!/usr/bin/env node
// Refresh tools/data/connector-endpoints.json: every API endpoint the CONNECTOR.md files name, checked against
// the SKU.io app's own MCP gateway rules. Fails on one the server would refuse.
//   npm run sync:connector-endpoints -- --source <sku app checkout> [--ref origin/master]
import { execFileSync } from 'node:child_process';
import { loadAllSkills, writeFile } from './lib/skills.mjs';
import { ENDPOINTS_FILE, blank, endpointsIn, loadConnector } from './lib/connector.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const source = arg('source');
if (!source) {
  console.error('Usage: npm run sync:connector-endpoints -- --source <sku app checkout> [--ref origin/master]');
  process.exit(1);
}
const show = (file) => execFileSync('git', ['-C', source, 'show', `${arg('ref', 'origin/master')}:${file}`], { encoding: 'utf8', maxBuffer: 1 << 28 });

const index = new Map(JSON.parse(show('resources/mcp/api-index.json')).endpoints.map((e) => [`${e.method} ${blank(e.path)}`, e]));
const config = show('config/mcp_gateway.php');
const allowlist = config.slice(config.indexOf("'write_allowlist' => ["), config.indexOf("'side_effects' => ["));
const writable = new Set([...allowlist.matchAll(/^\s*'((?:POST|PUT|PATCH) \/api\/[^']+)',/gm)].map((m) => blank(m[1])));

const reachable = (key) => {
  if (!key.startsWith('GET ')) {
    return writable.has(key);
  }
  // One settings group is a value of the {slug} route.
  const e = index.get(key) ?? index.get(key.replace(/^(GET \/api\/v2\/settings\/)[a-z-]+$/, '$1{}'));
  return e?.kind === 'scoped' && !e.side_effects;
};

const used = [...new Set(loadAllSkills().flatMap((s) => {
  const c = loadConnector(s);
  return c ? endpointsIn(c.body) : [];
}))].sort();
const refused = used.filter((k) => !reachable(k));
if (refused.length) {
  console.error(`The MCP server would refuse:\n  ${refused.join('\n  ')}`);
  process.exit(1);
}
writeFile(ENDPOINTS_FILE, `${JSON.stringify(used, null, 2)}\n`);
console.log(`${used.length} endpoints, all reachable through the MCP server.`);
