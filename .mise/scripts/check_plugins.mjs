// check_plugins.mjs: fails when the plugin names differ, when a plugin manifest has another version than the skill, or when a marketplace entry has a version of its own.
//   node .mise/scripts/check_plugins.mjs   from the repository root
import { readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const manifests = [read('skills/.claude-plugin/plugin.json'), read('skills/.codex-plugin/plugin.json')];
const entries = [read('.claude-plugin/marketplace.json').plugins[0], read('.agents/plugins/marketplace.json').plugins[0]];
const names = [...manifests, ...entries].map((plugin) => plugin.name);
if (!names[0] || new Set(names).size !== 1) throw new Error(`plugin names differ: ${names}`);
const skill = /^---\r?\n[\s\S]*?^metadata:[ \t]*\r?\n[ \t]+version:[ \t]*"([^"]+)"/m.exec(readFileSync('skills/unbox-concepts/SKILL.md', 'utf8'))?.[1];
const versions = manifests.map((plugin) => plugin.version);
if (!skill || versions.some((version) => version !== skill)) throw new Error(`plugin versions ${versions} differ from the skill version ${skill}`);
if (entries.some((plugin) => 'version' in plugin)) throw new Error('a marketplace entry has a version: keep it in plugin.json only');
