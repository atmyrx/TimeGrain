'use strict';

const HOUR_MS = 3600000;
const MAX_HALF_LIFE_MS = 30 * 24 * HOUR_MS;
const DEFAULT_HALF_LIFE_HOURS = 6;
const DEFAULT_RESIDUAL_RESOLVED = 0.2;

// [canonicalKind, chineseLabel, valence, arousal, defaultHalfLifeHours]
const EMOTION_DEFS = Object.freeze([
  ['joy', '开心', 1, 0.70, 3],
  ['delight', '雀跃', 1, 0.85, 2],
  ['warmth', '温暖', 1, 0.30, 8],
  ['relief', '安心', 1, 0.22, 5],
  ['satisfaction', '满足', 1, 0.35, 6],
  ['pride', '自豪', 1, 0.60, 4],
  ['admiration', '欣赏', 1, 0.50, 5],
  ['gratitude', '感激', 1, 0.38, 6],
  ['hope', '期待', 1, 0.55, 6],
  ['curiosity', '好奇', 1, 0.63, 4],
  ['surprise', '惊讶', 0, 0.85, 0.5],
  ['embarrassment', '害羞', -0.2, 0.56, 1],
  ['concern', '牵挂', -1, 0.49, 8],
  ['sadness', '难过', -1, 0.22, 6],
  ['disappointment', '失落', -1, 0.35, 4],
  ['frustration', '挫败', -1, 0.72, 3],
  ['irritation', '烦躁', -1, 0.70, 2],
  ['anger', '生气', -1, 0.85, 1.5],
  ['regret', '懊恼', -1, 0.32, 4],
  ['uncertainty', '拿不准', 0, 0.34, 3]
]);

const BY_KIND = Object.freeze(Object.fromEntries(EMOTION_DEFS.map((d) => [d[0], d])));
const ALIAS_TO_KIND = Object.freeze({
  开心: 'joy', 快乐: 'joy', 喜悦: 'joy', 高兴: 'joy', 欢喜: 'joy', 欢快: 'joy', 欣喜: 'joy', 乐呵: 'joy',
  雀跃: 'delight', 兴奋: 'delight', 激动: 'delight', 跃跃欲试: 'delight', 摩拳擦掌: 'delight', 带劲: 'delight', 劲头: 'delight', 兴头: 'delight', 过瘾: 'delight', 畅快: 'delight', 痛快: 'delight', 亢奋: 'delight',
  温暖: 'warmth', 温柔: 'warmth', 暖意: 'warmth', 暖心: 'warmth', 温润: 'warmth', 心软: 'warmth', 亲昵: 'warmth', 熨帖: 'warmth', 暖融融: 'warmth', 暖乎乎: 'warmth', 甜丝丝: 'warmth',
  心服口服: 'admiration', 欣赏: 'admiration', 佩服: 'admiration', 惊艳: 'admiration', 折服: 'admiration', 叹服: 'admiration',
  踏实: 'relief', 安心: 'relief', 释然: 'relief', 松了口气: 'relief', 坦然: 'relief', 心安: 'relief', 笃定: 'relief', 定心: 'relief', 松快: 'relief', 放下心: 'relief', 心服: 'relief', 服气: 'relief',
  满足: 'satisfaction', 舒心: 'satisfaction', 惬意: 'satisfaction', 称心: 'satisfaction', 欣慰: 'satisfaction', 圆满: 'satisfaction', 美滋滋: 'satisfaction', 飘飘然: 'satisfaction', 舒坦: 'satisfaction', 受用: 'satisfaction',
  自豪: 'pride', 骄傲: 'pride', 得意: 'pride', 争气: 'pride', 长脸: 'pride', 成就感: 'pride',
  感激: 'gratitude', 感动: 'gratitude', 感谢: 'gratitude', 领情: 'gratitude', 窝心: 'gratitude',
  期待: 'hope', 盼着: 'hope', 憧憬: 'hope', 向往: 'hope', 盼头: 'hope',
  好奇: 'curiosity', 感兴趣: 'curiosity', 兴致: 'curiosity', 兴味: 'curiosity', 着迷: 'curiosity', 入迷: 'curiosity', 点醒: 'curiosity',
  惊讶: 'surprise', 意外: 'surprise', 吃惊: 'surprise', 怔住: 'surprise',
  害羞: 'embarrassment', 不好意思: 'embarrassment', 窘迫: 'embarrassment', 羞窘: 'embarrassment', 耳根发烫: 'embarrassment', 耳根发热: 'embarrassment', 脸热: 'embarrassment', 脸红: 'embarrassment', 羞涩: 'embarrassment', 难为情: 'embarrassment', 心虚: 'embarrassment', 讪讪: 'embarrassment', 被否: 'embarrassment',
  担心: 'concern', 牵挂: 'concern', 心疼: 'concern', 揪心: 'concern', 惦记: 'concern', 挂念: 'concern', 不放心: 'concern', 记挂: 'concern', 悬心: 'concern',
  难过: 'sadness', 伤心: 'sadness', 心酸: 'sadness', 鼻酸: 'sadness', 怅然: 'sadness',
  失落: 'disappointment', 失望: 'disappointment', 酸溜溜: 'disappointment', 吃味: 'disappointment', 吃醋: 'disappointment', 小酸: 'disappointment', 不是滋味: 'disappointment', 别扭: 'disappointment', 落空: 'disappointment',
  挫败: 'frustration', 委屈: 'frustration', 无力: 'frustration', 憋屈: 'frustration', 不甘: 'frustration', 泄气: 'frustration',
  烦躁: 'irritation', 郁闷: 'irritation', 有点烦: 'irritation',
  生气: 'anger', 恼火: 'anger', 愤怒: 'anger',
  懊恼: 'regret', 后悔: 'regret', 愧疚: 'regret', 自责: 'regret',
  不确定: 'uncertainty', 拿不准: 'uncertainty', 犹豫: 'uncertainty', 恍惚: 'uncertainty', 打鼓: 'uncertainty', 犯嘀咕: 'uncertainty', 纠结: 'uncertainty'
});

const LEVELS = Object.freeze({ slight: 0.25, moderate: 0.55, strong: 0.85 });

function clamp01(value, fallback = 0.5) {
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (Object.hasOwn(LEVELS, trimmed)) return LEVELS[trimmed];
    const num = Number(trimmed);
    if (Number.isFinite(num)) value = num;
    else return fallback;
  }
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

/**
 * Accept any natural Chinese or English mood expression.
 * Known words get tuned valence/arousal/half-life; custom expressions are preserved gracefully.
 */
function resolveEmotionMeta(rawMood, customHalfLifeHours) {
  const cleaned = String(rawMood ?? '').trim();
  const label = cleaned || '平静';
  const lower = label.toLowerCase();

  let def = null;
  if (Object.hasOwn(BY_KIND, lower)) {
    def = BY_KIND[lower];
  } else if (Object.hasOwn(ALIAS_TO_KIND, label)) {
    def = BY_KIND[ALIAS_TO_KIND[label]];
  } else {
    // Substring hint for natural expressions like "有点心疼" / "淡淡的期待"
    for (const [alias, kind] of Object.entries(ALIAS_TO_KIND)) {
      if (label.includes(alias)) {
        def = BY_KIND[kind];
        break;
      }
    }
  }

  const kind = def ? def[0] : 'custom';
  const moodLabel = def && label.toLowerCase() === def[0] ? def[1] : label;
  const valence = def ? def[2] : 0;
  const arousal = def ? def[3] : 0.4;
  const defaultHours = def ? def[4] : DEFAULT_HALF_LIFE_HOURS;

  const hours = Number.isFinite(Number(customHalfLifeHours)) && Number(customHalfLifeHours) > 0
    ? Number(customHalfLifeHours)
    : defaultHours;
  const halfLifeMs = Math.max(60000, Math.min(MAX_HALF_LIFE_MS, Math.round(hours * HOUR_MS)));

  return { kind, moodLabel, valence, arousal, halfLifeMs };
}

/**
 * Absolute-time exponential half-life decay with resolution residual.
 * Repeated reads never double-decay because calculation always derives from startedAt.
 */
function intensityAt(record, now) {
  if (!record || record.status === 'archived') return 0;
  const startedAt = Number(record.started_at ?? record.startedAt);
  const halfLifeMs = Number(record.half_life_ms ?? record.halfLifeMs);
  const initial = clamp01(record.initial_strength ?? record.initialStrength, 0);
  if (!Number.isFinite(startedAt) || !Number.isFinite(halfLifeMs) || halfLifeMs <= 0) return 0;
  if (!Number.isFinite(now) || now < startedAt) return initial;

  const base = initial * Math.pow(2, -(now - startedAt) / halfLifeMs);
  if (record.status === 'active') return base;

  const resolvedAt = Number(record.resolved_at ?? record.resolvedAt);
  const residual = clamp01(record.residual_factor ?? record.residualFactor, DEFAULT_RESIDUAL_RESOLVED);
  if (!Number.isFinite(resolvedAt) || now < resolvedAt) return base;
  return base * residual;
}

/**
 * Peak-preserving aggregation so many tiny events do not drown a major feeling.
 */
function combine(values) {
  if (!values.length) return 0;
  const ranked = values.slice().sort((a, b) => b - a);
  const peak = ranked[0];
  let secondary = 0;
  let weight = 0.5;
  for (let i = 1; i < ranked.length && weight > Number.EPSILON; i++) {
    secondary += ranked[i] * weight;
    weight *= 0.5;
  }
  return Math.min(1, peak + (1 - peak) * secondary);
}

/**
 * Classify live affect records into active (>=0.30) and echo/linger (0.10..0.30).
 * Records below 0.10 have naturally faded and are omitted.
 * Positive and negative feelings coexist without cancelling each other out.
 */
function projectAffects(records, now) {
  const active = [];
  const echo = [];

  for (const item of records || []) {
    const intensity = intensityAt(item, now);
    if (intensity < 0.10) continue;
    const entry = {
      id: item.id,
      kind: item.kind,
      moodLabel: item.mood_label ?? item.moodLabel ?? item.kind,
      reason: (item.reason || '').trim(),
      threadId: item.thread_id ?? item.threadId ?? null,
      valence: Number(item.valence ?? 0),
      arousal: Number(item.arousal ?? 0.4),
      intensity,
      stage: intensity >= 0.30 ? 'active' : 'echo',
      status: item.status
    };
    if (entry.stage === 'active') active.push(entry);
    else echo.push(entry);
  }

  const byStrength = (a, b) => b.intensity - a.intensity || a.id.localeCompare(b.id);
  active.sort(byStrength);
  echo.sort(byStrength);

  const visible = [...active, ...echo];
  const positive = combine(visible.filter((x) => x.valence > 0).map((x) => x.intensity));
  const negative = combine(visible.filter((x) => x.valence < 0).map((x) => x.intensity));
  const mixed = positive >= 0.15 && negative >= 0.15;

  return { active, echo, positive, negative, mixed, count: visible.length };
}

/**
 * Read-only mood snapshot for downstream multimodal consumers (Live2D / TTS / AdminPanel).
 */
function getMultimodalMoodSnapshot(records, now) {
  const proj = projectAffects(records, now);
  const visible = [...proj.active, ...proj.echo];
  const top = visible[0] || null;
  const totalWeight = visible.reduce((sum, x) => sum + x.intensity, 0);
  const weightedValence = top && totalWeight > 0
    ? Number((visible.reduce((sum, x) => sum + x.valence * x.intensity, 0) / totalWeight).toFixed(2))
    : 0;
  const weightedArousal = top && totalWeight > 0
    ? Number((visible.reduce((sum, x) => sum + x.arousal * x.intensity, 0) / totalWeight).toFixed(2))
    : 0.3;
  const warmthHint = top
    ? weightedValence > 0.25
      ? 'warm'
      : weightedValence < -0.25
        ? 'soft_concerned'
        : 'calm'
    : 'neutral';
  return {
    dominantMood: top ? top.moodLabel : '平静',
    dominantKind: top ? top.kind : 'neutral',
    intensity: top ? Number(top.intensity.toFixed(2)) : 0,
    valence: weightedValence,
    arousal: weightedArousal,
    positive: Number(proj.positive.toFixed(2)),
    negative: Number(proj.negative.toFixed(2)),
    mixed: proj.mixed,
    warmthHint
  };
}

module.exports = {
  HOUR_MS,
  DEFAULT_HALF_LIFE_HOURS,
  DEFAULT_RESIDUAL_RESOLVED,
  EMOTION_DEFS,
  clamp01,
  resolveEmotionMeta,
  intensityAt,
  combine,
  projectAffects,
  getMultimodalMoodSnapshot
};
