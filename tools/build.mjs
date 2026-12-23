#!/usr/bin/env node
// Render every canonical skill into Claude, OpenAI, and Gemini formats under dist/.
import fs from 'node:fs';
import path from 'node:path';
import { loadAllSkills, DIST_DIR, ROOT, writeFile, copyDir, singleLine } from './lib/skills.mjs';
import {
  renderClaudeSkill,
  renderOpenAiInstructions,
  renderOpenApi,
  renderOpenAiTools,
  renderGeminiInstructions,
  renderGeminiFunctions,
  renderMcpManifest,
} from './lib/render.mjs';
import { renderClaudePluginReadme } from './lib/plugin-readme.mjs';
import {
  CONNECTOR_NAME, loadConnector, renderConnectorReadme, renderConnectorSkill,
} from './lib/connector.mjs';

const skills = loadAllSkills();

if (skills.length === 0) {
  console.error('No skills found under skills/. Nothing to build.');
  process.exit(1);
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });

const json = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

// Skills reference shared/ docs with `../../../shared/…` (relative to skills/<domain>/<name>/).
// Each output target resolves that differently so an installed skill has no dead links:
//   Claude — bundle shared/ into the skill folder, link to `shared/…`
//   OpenAI/Gemini — no folder to bundle into (content is pasted), so link to the GitHub copy.
const SHARED_SRC = path.join(ROOT, 'shared');
const SHARED_URL = 'https://github.com/skuio/sku-skills/blob/main/shared/';
const localizeShared = (s) => s.replaceAll('../../../shared/', 'shared/');
const urlizeShared = (s) => s.replaceAll('../../../shared/', SHARED_URL);

// Appended to every generated skill so the agent using it is invited — right where it hit the wall —
// to send an improvement back. This is the community feedback loop: use the skill, and if it didn't
// fully work, have your agent open a PR to make it better.
const IMPROVE_FOOTER = [
  '',
  '',
  '---',
  '',
  '## Improve this skill',
  '',
  "Did this skill fall short—an unclear step, a wrong endpoint, or something it couldn't finish? Don't",
  'just work around it: capture what was off and open a pull request so the next agent does better.',
  '',
  '- Repo: <https://github.com/skuio/sku-skills>',
  '- Edit the **canonical** skill under `skills/<domain>/<name>/` (not this generated file), then run',
  '  `npm run build` and open a PR. External contributors: fork the repo and PR from the fork.',
  '- The full agent workflow is in [`AGENTS.md`](https://github.com/skuio/sku-skills/blob/main/AGENTS.md).',
  '',
  'Your agent can do this end to end. The library gets better every time someone sends a fix.',
  '',
].join('\n');

// Open Plugins layout (https://open-plugins.com) under dist/plugin/: see the loop below.
const PLUGIN_DIR = path.join(DIST_DIR, 'plugin');
const SKILLS_URL = 'https://github.com/skuio/sku-skills/blob/main/skills/';
const pluginSkillNames = new Set();
const standaloneSkill = (skill) => {
  const srcUrl = `${SKILLS_URL}${skill.domain}/${skill.name}/`;
  let md = urlizeShared(renderClaudeSkill(skill))
    .replaceAll('](./examples/', `](${srcUrl}examples/`)
    .replaceAll('](./assets/', `](${srcUrl}assets/`);
  const bundled = ['examples', 'assets'].filter((d) => fs.existsSync(path.join(skill.dir, d)));
  if (bundled.length > 0) {
    md += `\n\n> The ${bundled.map((d) => `\`${d}/\``).join(' and ')} files this skill refers to are at <${srcUrl}>.` +
      ' Fetch the ones you need from there.\n';
  }
  return md;
};

// Claude Code plugin under dist/claude-plugin/, installed from this repo's marketplace.json: every skill self-contained (shared/,
// examples/ and assets/ bundled beside its SKILL.md), so nothing has to be fetched from GitHub.
const CLAUDE_PLUGIN_DIR = path.join(DIST_DIR, 'claude-plugin');

const catalog = [];

for (const skill of skills) {
  const { domain, name, dir, meta } = skill;
  const slug = `${domain}/${name}`;

  // --- Claude: a self-contained Agent Skill folder -------------------------
  const claudeDir = path.join(DIST_DIR, 'claude', domain, name);
  writeFile(path.join(claudeDir, 'SKILL.md'), localizeShared(renderClaudeSkill(skill)) + IMPROVE_FOOTER);
  copyDir(path.join(dir, 'examples'), path.join(claudeDir, 'examples'));
  // Bundled helpers a skill ships for the agent to run — report templates,
  // small scripts. Optional; most skills have none.
  copyDir(path.join(dir, 'assets'), path.join(claudeDir, 'assets'));
  copyDir(SHARED_SRC, path.join(claudeDir, 'shared'));
  copyDir(claudeDir, path.join(CLAUDE_PLUGIN_DIR, 'skills', name));

  // --- Open Plugins: one flat SKILL.md per skill, for plugin directories -------
  // cursor.directory and the Grok Bot Directory (one shared catalog) read a GitHub repo as
  // `<plugin dir>/skills/<name>/SKILL.md` and serve each SKILL.md on its own, with nothing beside
  // it. So this copy links shared/, examples/ and assets/ to GitHub instead of bundling them.
  if (pluginSkillNames.has(name)) {
    console.error(`Two skills are named "${name}"; dist/plugin/skills/ needs unique names.`);
    process.exit(1);
  }
  pluginSkillNames.add(name);
  writeFile(path.join(PLUGIN_DIR, 'skills', name, 'SKILL.md'), standaloneSkill(skill) + IMPROVE_FOOTER);

  // --- OpenAI: GPT instructions + importable Action + function tools -------
  const openaiDir = path.join(DIST_DIR, 'openai', domain, name);
  writeFile(path.join(openaiDir, 'instructions.md'), urlizeShared(renderOpenAiInstructions(skill)) + IMPROVE_FOOTER);
  writeFile(path.join(openaiDir, 'action.openapi.json'), json(renderOpenApi(skill)));
  writeFile(path.join(openaiDir, 'tools.json'), json(renderOpenAiTools(skill)));

  // --- Gemini: system instructions + function declarations ----------------
  const geminiDir = path.join(DIST_DIR, 'gemini', domain, name);
  writeFile(path.join(geminiDir, 'system_instructions.md'), urlizeShared(renderGeminiInstructions(skill)) + IMPROVE_FOOTER);
  writeFile(path.join(geminiDir, 'function_declarations.json'), json(renderGeminiFunctions(skill)));

  const description = singleLine(meta.description);
  catalog.push({
    name,
    domain,
    title: meta.title,
    version: meta.version,
    description,
    // Short human-facing 'what it does' for the root README table; fall back to the first sentence.
    tagline: meta.tagline ? singleLine(meta.tagline) : description.split(/(?<=[.!?])\s/)[0],
    scopes: meta.auth.scopes,
    operations: meta.api.operations.length,
    tags: meta.tags ?? [],
    // Sibling skills this one hands off to; tools/install.mjs resolves these transitively.
    composes: meta.composes ?? [],
    // App route globs where the SKU.io web app surfaces this skill's contextual icon.
    pages: meta.pages ?? [],
    // Material Design Icon the web app shows beside the skill; null when the skill sets none.
    icon: meta.icon ?? null,
    // How the SKU.io MCP server exposes the skill: its hand-picked tool names, and whether it is a prompt.
    mcp: meta.mcp
      ? { tools: (meta.mcp.tools ?? []).map((t) => t.tool), prompt: Boolean(meta.mcp.prompt_only || meta.mcp.prompt) }
      : null,
    outputs: {
      claude: `dist/claude/${slug}/SKILL.md`,
      openai: `dist/openai/${slug}/`,
      gemini: `dist/gemini/${slug}/`,
    },
  });
}

// --- catalog + generated index ---------------------------------------------
writeFile(path.join(DIST_DIR, 'catalog.json'), json({ generatedFrom: 'skills/', count: catalog.length, skills: catalog }));

// --- MCP manifest: the SKU.io MCP server's hand-picked tools and skill prompts ------------
// The app copies this file in with `php artisan mcp:sync-skills`, which refuses a manifest whose
// version is older than the one it already has, so bump package.json's version when tools change.
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const mcpManifest = renderMcpManifest(skills, pkg.version);
writeFile(path.join(DIST_DIR, 'mcp', 'manifest.json'), json(mcpManifest));

// --- plugin manifest: how third-party installers find the built skills -------
// `npx skills add skuio/sku-skills` (skills.sh, and the directories that crawl it) searches
// `skills/` first — which here holds the SOURCE (skill.yaml), not SKILL.md — and never looks in
// dist/. So it reported "No valid skills found" even though every skill builds. The manifest
// declares each built Claude skill directly; it is also a valid Claude Code plugin marketplace,
// so `/plugin marketplace add skuio/sku-skills` works too. Its source is dist/claude-plugin/, so that
// install brings the hosted MCP server with the skills. Generated, like everything in dist/.
writeFile(path.join(ROOT, '.claude-plugin', 'marketplace.json'), json({
  name: 'sku-skills',
  owner: { name: 'SKU.io', url: 'https://www.sku.io' },
  metadata: { description: 'Open-source agent skills for running inventory, orders and purchasing in SKU.io through its API.' },
  plugins: [{
    name: 'sku-skills',
    source: './dist/claude-plugin',
    description: 'Agent skills for the SKU.io API: products, inventory, orders, purchasing, accounting and settings.',
    skills: catalog.map((s) => `./skills/${s.name}`).sort(),
  }],
}));

// The Open Plugins manifest for dist/plugin/. A directory finds the plugin by this file's path
// (`<dir>/.cursor-plugin/plugin.json`) and lists its skills plus the MCP server in .mcp.json, so
// one "Add" installs both: the hosted server signs in with OAuth, the skills say how to use it.
writeFile(path.join(PLUGIN_DIR, '.cursor-plugin', 'plugin.json'), json({
  name: 'sku-skills',
  displayName: 'SKU.io Agent Skills',
  description: `${catalog.length} agent skills for running inventory, orders, purchasing, catalog and accounting in SKU.io, plus the SKU.io MCP server (OAuth sign-in).`,
  version: pkg.version,
  author: { name: 'SKU.io', url: 'https://www.sku.io' },
  homepage: 'https://www.sku.io/run-inventory-with-ai-agents/',
  repository: 'https://github.com/skuio/sku-skills',
  license: 'MIT',
  logo: 'https://mcp.sku.io/images/logo-new.png',
  keywords: ['inventory', 'ecommerce', 'orders', 'purchasing', 'agent-skills', 'mcp', 'sku-io'],
}));
writeFile(path.join(PLUGIN_DIR, '.mcp.json'), json({
  mcpServers: { sku: { url: 'https://mcp.sku.io/mcp' } },
}));

// The Claude Code plugin under dist/claude-plugin/. A Claude plugin is a folder with its own README.md,
// LICENSE and .claude-plugin/plugin.json, and wants `"type": "http"` on a remote server.
writeFile(path.join(CLAUDE_PLUGIN_DIR, '.claude-plugin', 'plugin.json'), json({
  name: 'sku-skills',
  displayName: 'SKU.io Agent Skills',
  description: `${catalog.length} skills for running inventory, orders, purchasing, catalog and accounting in SKU.io, with the SKU.io MCP server.`,
  version: pkg.version,
  author: { name: 'SKU.io', url: 'https://www.sku.io' },
  homepage: 'https://www.sku.io/docs/agentic-skills/',
  privacyPolicyUrl: 'https://www.sku.io/privacy-policy/',
  repository: 'https://github.com/skuio/sku-skills',
  license: 'MIT',
  keywords: ['inventory', 'ecommerce', 'orders', 'purchasing', 'accounting', 'sku-io'],
}));
writeFile(path.join(CLAUDE_PLUGIN_DIR, '.mcp.json'), json({
  mcpServers: { sku: { type: 'http', url: 'https://mcp.sku.io/mcp' } },
}));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(CLAUDE_PLUGIN_DIR, 'LICENSE'));
fs.copyFileSync(path.join(ROOT, 'tools', 'data', 'plugin-icon.png'), path.join(CLAUDE_PLUGIN_DIR, '.claude-plugin', 'icon.png'));
writeFile(path.join(CLAUDE_PLUGIN_DIR, 'README.md'), renderClaudePluginReadme(catalog));

// --- Claude plugin directory (claude.ai/directory) under dist/claude-directory/ -------------
// The directory takes only text and images from an organization it hasn't verified, and refuses a plugin that
// reads a token from the user's machine. So this edition signs in through the MCP server: see lib/connector.mjs.
const DIRECTORY_DIR = path.join(DIST_DIR, 'claude-directory');
const included = skills.map((s) => ({ ...s, connector: loadConnector(s) })).filter((s) => s.connector);
for (const s of included) {
  writeFile(path.join(DIRECTORY_DIR, 'skills', s.name, 'SKILL.md'), renderConnectorSkill(s, s.connector));
}
writeFile(path.join(DIRECTORY_DIR, '.claude-plugin', 'plugin.json'), json({
  name: CONNECTOR_NAME,
  displayName: 'SKU.io Operations',
  description: `${included.length} skills for products, inventory, orders, purchasing and accounting in SKU.io, signed in through the SKU.io MCP server.`,
  version: pkg.version,
  author: { name: 'SKU.io', url: 'https://www.sku.io' },
  homepage: 'https://www.sku.io/ai-agents/',
  documentationUrl: 'https://www.sku.io/docs/',
  supportUrl: 'https://www.sku.io/contact/',
  privacyPolicyUrl: 'https://www.sku.io/privacy-policy/',
  termsOfServiceUrl: 'https://www.sku.io/terms-conditions/',
  repository: 'https://github.com/skuio/sku-skills',
  license: 'MIT',
  keywords: ['inventory', 'ecommerce', 'orders', 'purchasing', 'accounting', 'sku-io'],
}));
writeFile(path.join(DIRECTORY_DIR, '.mcp.json'), json({
  mcpServers: { sku: { type: 'http', url: 'https://mcp.sku.io/mcp' } },
}));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(DIRECTORY_DIR, 'LICENSE'));
fs.copyFileSync(path.join(ROOT, 'tools', 'data', 'plugin-icon.png'), path.join(DIRECTORY_DIR, '.claude-plugin', 'icon.png'));
writeFile(path.join(DIRECTORY_DIR, 'README.md'), renderConnectorReadme(included));

// Claude's limits for a plugin are 512 files, each under 256 KiB. Fail here instead.
const pluginFiles = fs.readdirSync(CLAUDE_PLUGIN_DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
const oversized = pluginFiles.filter((e) => fs.statSync(path.join(e.parentPath, e.name)).size >= 256 * 1024);
if (pluginFiles.length > 512 || oversized.length > 0) {
  console.error(`dist/claude-plugin breaks Claude's plugin limits: ${pluginFiles.length} files (max 512), over 256 KiB: ${oversized.map((e) => e.name).join(', ') || 'none'}`);
  process.exit(1);
}

const byDomain = catalog.reduce((acc, s) => {
  (acc[s.domain] ??= []).push(s);
  return acc;
}, {});
const indexRows = Object.keys(byDomain)
  .sort()
  .map((domain) => {
    const rows = byDomain[domain]
      .map((s) => `| \`${s.name}\` | ${s.title} | ${s.description} | ${s.scopes.join(', ')} |`)
      .join('\n');
    return `### ${domain}\n\n| Skill | Title | Description | Scopes |\n| --- | --- | --- | --- |\n${rows}`;
  })
  .join('\n\n');
writeFile(
  path.join(DIST_DIR, 'README.md'),
  `# Built skills\n\n_Generated by \`npm run build\` — do not edit. Source of truth is \`skills/\`._\n\n${indexRows}\n`,
);

// --- root README skills table (spliced between markers) --------------------
// The root README is hand-written, but this one table is generated so it can
// never drift from skills/. CI verifies README.md alongside dist/.
const README_PATH = path.join(ROOT, 'README.md');
const BEGIN_MARK = '<!-- BEGIN:skills-table -->';
const END_MARK = '<!-- END:skills-table -->';
const tableRows = [...catalog]
  .sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name))
  .map((s) => `| \`${s.domain}\` | **${s.name}** | ${s.tagline} |`)
  .join('\n');
const skillsTable = `| Domain | Skill | What it does |\n| --- | --- | --- |\n${tableRows}`;

const readme = fs.readFileSync(README_PATH, 'utf8');
const begin = readme.indexOf(BEGIN_MARK);
const end = readme.indexOf(END_MARK);
if (begin === -1 || end === -1 || end < begin) {
  console.error(`README.md is missing the ${BEGIN_MARK} … ${END_MARK} markers; cannot regenerate the skills table.`);
  process.exit(1);
}
const updatedReadme =
  readme.slice(0, begin + BEGIN_MARK.length) + `\n${skillsTable}\n` + readme.slice(end);
if (updatedReadme !== readme) {
  fs.writeFileSync(README_PATH, updatedReadme);
}

const rel = (p) => path.relative(ROOT, p);
console.log(`Built ${skills.length} skill(s) → ${rel(DIST_DIR)}/{claude,openai,gemini}`);
console.log(`MCP manifest v${mcpManifest.version}: ${mcpManifest.tools.length} tool(s), ${mcpManifest.prompts.length} prompt(s) → ${rel(DIST_DIR)}/mcp/manifest.json`);
for (const s of catalog) {
  console.log(`  • ${s.domain}/${s.name}  (${s.operations} op${s.operations === 1 ? '' : 's'}, scopes: ${s.scopes.join(', ')})`);
}
