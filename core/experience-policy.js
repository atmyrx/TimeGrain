'use strict';

const OPERATIONAL_CLI_RE = /\b(?:git\s+(?:push|pull|commit|checkout|reset|rebase|tag|status|diff|merge|clone)|npm\s+(?:run|install|test|ci|exec)|npx\s+|node\s+(?:--?[a-z]|\S+\.m?js)|pnpm\s+|yarn\s+|docker\s+|curl\s+-|powershell|pwsh|chmod\s+|mkdir\s+|rm\s+-rf|select\s+\*|sqlite3\s+)\b/i;
const TECH_PROPER_NOUN_RE = /\b(?:node|vue|react|next|nuxt|three|chart|d3|p5|electron|express|nest|solid|svelte|ember|backbone|babylon|pixi|anime|day|moment)\.js\b/gi;
const OPERATIONAL_PATH_RE = /(?:[A-Za-z]:[\\/]|\/(?:usr|etc|var|home|opt|src|Plugin|routes|modules|services|store)\/|\b[\w.-]+\.(?:m?js|cjs|ts|tsx|vue|py|json|sqlite3?|sql|sh|ps1|bat|env)(?::\d+)?\b)/;
const OPERATIONAL_PARAM_RE = /\b[A-Z][A-Z0-9_]{4,}\s*=|(?:^|[\s，。；：、（）()'"`]|[^\x00-\x7F])--[a-z0-9][\w-]{2,}(?:=|\b)|\b(?:localhost|127\.0\.0\.1):\d{2,5}\b|\bcommit\s+[0-9a-f]{7,40}\b/i;

const SOURCE_TOKEN_RE = /\[src:([^\]]+)\]/g;
const BOILERPLATE_PREFIX_RE = /^(?:闲时反刍(?:自动提炼|印证|再次印证)?|管理端添加|管理端升格|历史经验整理)[:：]?\s*/;

function normalizePolicyText(s) {
  return String(s || '').trim().toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function bigramSet(s) {
  const chars = Array.from(s);
  const out = new Set();
  for (let i = 0; i < chars.length - 1; i++) {
    out.add(chars[i] + chars[i + 1]);
  }
  return out;
}

function policyBigramSimilarity(a, b) {
  const na = normalizePolicyText(a);
  const nb = normalizePolicyText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ca = Array.from(na);
  const cb = Array.from(nb);
  if (ca.length < 4 || cb.length < 4) return 0;
  const setA = bigramSet(na);
  const setB = bigramSet(nb);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const g of setA) {
    if (setB.has(g)) inter += 1;
  }
  return inter / (setA.size + setB.size - inter);
}

/**
 * Value admission gate for TimeGrain experiences / habits (D10, R25).
 * Blocks raw CLI commands, file paths, env assignments, CLI flags, localhost ports, and commit refs.
 * Allows genuine behavioral, relational, aesthetic, or engineering judgment principles across all scenes.
 */
function assessExperienceAdmission({ scene = 'global', triggerCue = '', guidance = '' } = {}) {
  void scene;
  const cleanGuidance = String(guidance || '').trim();
  if (!cleanGuidance) {
    return { allowed: false, reason: 'empty_guidance' };
  }
  const combined = `${String(triggerCue || '').trim()} ${cleanGuidance}`.trim();
  const sanitizedForPath = combined.replace(TECH_PROPER_NOUN_RE, ' ');
  if (
    OPERATIONAL_CLI_RE.test(combined) ||
    OPERATIONAL_PATH_RE.test(sanitizedForPath) ||
    OPERATIONAL_PARAM_RE.test(combined)
  ) {
    return { allowed: false, reason: 'operational_command_or_path' };
  }
  return { allowed: true, reason: null };
}

function extractSourceTokens(evidenceNote = '') {
  const tokens = new Set();
  const str = String(evidenceNote || '');
  SOURCE_TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = SOURCE_TOKEN_RE.exec(str)) !== null) {
    const t = String(m[1] || '').trim();
    if (t) tokens.add(t);
  }
  return tokens;
}

function attachSourceToken(evidenceNote = '', sourceKey = '') {
  const cleanNote = String(evidenceNote || '').trim();
  const cleanKey = String(sourceKey || '').trim().replace(/[\[\]]/g, '');
  if (!cleanKey) return cleanNote;
  const tag = `[src:${cleanKey}]`;
  if (cleanNote.includes(tag)) return cleanNote;
  return cleanNote ? `${cleanNote} ${tag}` : tag;
}

function stripEvidenceBoilerplate(text) {
  return String(text || '')
    .replace(SOURCE_TOKEN_RE, '')
    .trim()
    .replace(BOILERPLATE_PREFIX_RE, '')
    .trim();
}

/**
 * Detect whether a new evidence note describes the same underlying event
 * as an already-recorded evidence segment (e.g. diary summarizing the same chat).
 */
function isSameEventEvidence(existingEvidenceNote = '', newEvidenceNote = '') {
  const cleanNew = stripEvidenceBoilerplate(newEvidenceNote);
  if (normalizePolicyText(cleanNew).length < 5) return false;
  const segments = String(existingEvidenceNote || '')
    .split(/[;；]+/)
    .map((s) => stripEvidenceBoilerplate(s))
    .filter((s) => normalizePolicyText(s).length >= 5);
  for (const seg of segments) {
    if (policyBigramSimilarity(seg, cleanNew) >= 0.58) {
      return true;
    }
  }
  return false;
}

module.exports = {
  assessExperienceAdmission,
  extractSourceTokens,
  attachSourceToken,
  isSameEventEvidence,
  policyBigramSimilarity
};
