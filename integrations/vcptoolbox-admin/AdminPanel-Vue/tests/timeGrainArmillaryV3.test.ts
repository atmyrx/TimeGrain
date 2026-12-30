import { describe, expect, it } from "vitest";
import {
  computeResolvedDirs,
  readCoreSignal,
  starPos3DFromDir,
  systole,
  travelingPulse,
} from "../src/features/timeGrain/armillaryEngine";
import {
  astrolabeHoursTo,
  astrolabeValAt,
  projectClientMoodSpectrum,
  type AstrolabeStarItem,
} from "../src/features/timeGrain/timeGrainShared";

function star(patch: Partial<AstrolabeStarItem> = {}): AstrolabeStarItem {
  return {
    id: "a",
    kind: "custom",
    label: "雀跃",
    shortLabel: "雀跃",
    reason: "测试用例",
    color: "#ffb454",
    initAtNow: 0.8,
    halfLifeH: 4,
    valence: 0.7,
    arousal: 0.75,
    angle: 0,
    zDepth: 0,
    zAxis: 0.35,
    axisTag: "牵系",
    roots: [],
    startedAt: null,
    updatedAt: null,
    source: "direct",
    ...patch,
  };
}

describe("P20 v3 · 星位数据语义", () => {
  it("重新排列输入不改变任何星体方向", () => {
    const list = [
      star({ id: "one", valence: 0, zAxis: 0 }),
      star({ id: "two", valence: -0.03, zAxis: 0 }),
      star({ id: "three", valence: 0.02, zAxis: 0.01 }),
      star({ id: "four", valence: 0.7, zAxis: 0.35 }),
    ];
    const first = computeResolvedDirs(list);
    const second = computeResolvedDirs([...list].reverse());
    for (const s of list) expect(first.get(s.id)).toEqual(second.get(s.id));
  });

  it("中性分量不被强行偏向冷暖或牵系轴", () => {
    const s = star({ valence: 0, arousal: 0.8, zAxis: 0 });
    const dir = computeResolvedDirs([s]).get(s.id)!;
    expect(dir[0]).toBe(0);
    expect(dir[1]).toBeCloseTo(1);
    expect(dir[2]).toBe(0);
  });

  it("三轴全中性不凭空指定方向", () => {
    const s = star({ valence: 0, arousal: 0.5, zAxis: 0 });
    const dir = computeResolvedDirs([s]).get(s.id)!;
    expect(dir).toEqual([0, 0, 0]);
    expect(starPos3DFromDir(dir, s, 4).pos).toEqual([0, 0, 0]);
  });

  it("同方向的两份情绪不为视觉避碰而被推开", () => {
    const list = [star(), star({ id: "b", initAtNow: 0.4 })];
    const dirs = computeResolvedDirs(list);
    expect(dirs.get("a")).toEqual(dirs.get("b"));
  });

  it("推演只改变距心半径，不改变空间方向", () => {
    const s = star();
    const dir = computeResolvedDirs([s]).get(s.id)!;
    let previousRadius = 0;
    for (const h of [0, 1, 4, 8, 12, 24]) {
      const p = starPos3DFromDir(dir, s, h);
      const radius = Math.hypot(...p.pos);
      expect(radius).toBeGreaterThan(previousRadius);
      expect(radius).toBeCloseTo(p.r);
      for (let i = 0; i < 3; i++) {
        expect(p.pos[i] / radius).toBeCloseTo(dir[i], 8);
      }
      previousRadius = radius;
    }
  });

  it("滑杆强度与半衰时间互为逆变换", () => {
    const s = star();
    expect(astrolabeValAt(s, 0)).toBeCloseTo(0.8);
    expect(astrolabeValAt(s, 4)).toBeCloseTo(0.4);
    expect(astrolabeValAt(s, 8)).toBeCloseTo(0.2);
    expect(astrolabeValAt(s, 12)).toBeCloseTo(0.1);
    for (const halfLifeH of [0.1, 0.5, 4, 12]) {
      const test = star({ halfLifeH });
      for (const threshold of [0.3, 0.1]) {
        expect(astrolabeValAt(test, astrolabeHoursTo(test, threshold))).toBeCloseTo(threshold, 8);
      }
    }
  });

  it("在燃、余韵、淡出与驾驶舱阈值一致", () => {
    const s = star();
    const now = projectClientMoodSpectrum([s], 0);
    const echo = projectClientMoodSpectrum([s], 8);
    const faded = projectClientMoodSpectrum([s], 13);
    expect([now.activeCount, now.echoCount]).toEqual([1, 0]);
    expect([echo.activeCount, echo.echoCount]).toEqual([0, 1]);
    expect([faded.activeCount, faded.echoCount]).toEqual([0, 0]);
  });
});

describe("P20 v3 · 天枢与脉冲", () => {
  it("无情绪时没有虚构的脉冲能量", () => {
    const signal = readCoreSignal([], 0);
    expect(signal.power).toBe(0);
    expect(signal.warm).toBe(0);
    expect(signal.cool).toBe(0);
    expect(Number.isFinite(signal.rate)).toBe(true);
  });

  it("同等强度下，起伏越剧烈，搏动越快", () => {
    const calm = readCoreSignal([star({ arousal: 0.15 })], 0);
    const excited = readCoreSignal([star({ arousal: 0.95 })], 0);
    expect(excited.rate).toBeGreaterThan(calm.rate);
    expect(excited.power).toBeCloseTo(calm.power);
  });

  it("同等起伏下，强度升高同时提升频率和振幅", () => {
    const low = readCoreSignal([star({ initAtNow: 0.35 })], 0);
    const high = readCoreSignal([star({ initAtNow: 0.95 })], 0);
    expect(high.rate).toBeGreaterThan(low.rate);
    expect(high.power).toBeGreaterThan(low.power);
  });

  it("推演衰减后单一情绪心核逐渐平静", () => {
    const s = star();
    const now = readCoreSignal([s], 0);
    const later = readCoreSignal([s], 12);
    expect(later.power).toBeLessThan(now.power);
    expect(later.rate).toBeLessThan(now.rate);
  });

  it("等强度正负情绪并存不会被平均成无色", () => {
    const warm = star({ id: "warm", valence: 0.8 });
    const cool = star({ id: "cool", valence: -0.8 });
    const mixed = readCoreSignal([warm, cool], 0);
    expect(mixed.warm).toBeGreaterThan(0);
    expect(mixed.cool).toBeGreaterThan(0);
    expect(mixed.warm).toBeCloseTo(mixed.cool);
    expect(mixed.power).toBeGreaterThan(0);
    expect(mixed.power).toBeLessThanOrEqual(1);
  });

  it("一个心动周期有主搏、间歇、次搏和舒张", () => {
    const primary = systole(0.15);
    const gap = systole(0.246);
    const secondary = systole(0.335);
    const rest = systole(0.75);
    expect(primary).toBeGreaterThan(secondary);
    expect(secondary).toBeGreaterThan(0.35);
    expect(gap).toBeLessThan(0.2);
    expect(Math.abs(rest)).toBeLessThan(0.01);
  });

  it("波峰按路径前进，周期末留下安静区间", () => {
    expect(travelingPulse(0.18, 0.20)).toBeGreaterThan(travelingPulse(0.84, 0.20));
    expect(travelingPulse(0.84, 0.60)).toBeGreaterThan(travelingPulse(0.18, 0.60));
    expect(travelingPulse(0.5, 0.99)).toBeLessThan(0.01);
  });

  it("频率、能量与波形在推演全区间保持有限", () => {
    const list = [
      star({ id: "a", initAtNow: 1, halfLifeH: 0.5, arousal: 1 }),
      star({ id: "b", initAtNow: 0.1, halfLifeH: 12, arousal: 0, valence: -1 }),
    ];
    for (let step = 0; step <= 240; step++) {
      const signal = readCoreSignal(list, step / 10);
      for (const v of Object.values(signal)) expect(Number.isFinite(v)).toBe(true);
      expect(signal.rate).toBeGreaterThan(0);
      expect(signal.power).toBeGreaterThanOrEqual(0);
      expect(signal.power).toBeLessThanOrEqual(1);
    }
  });
});