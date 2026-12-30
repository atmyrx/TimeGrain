import { describe, expect, it } from "vitest";
import {
  tetherRayScale,
  travelingPulse,
} from "../src/features/timeGrain/armillaryEngine";
import {
  JADE_FRAGMENT_SHADER,
  JADE_RADIUS,
  JADE_EXTENT,
  STAFF_BAND_SPECS,
  STAFF_LINES_PER_BAND,
  TETHER_END_RADIUS,
  TETHER_PHASE_LEAD,
  ecgPhosphor,
  ecgWaveform,
  jadeRadiusPx,
  jadeStrandPoint,
  makeJadeFrame,
  sampleCoreStrandPoint3D,
  sampleStaffCrossSection3D,
  type CoreAttractor3D,
  type JadeSignal,
  type JadeStar,
} from "../src/features/timeGrain/jadeCore";

const W = 800;
const H = 480;
const D = 4.8;
const F = 3.25;
const TAU = Math.PI * 2;
const arrival = 1.15 / 1.65 - TETHER_PHASE_LEAD;

function projection(angle = 0, distance = D): Float32Array {
  const m = new Float32Array(16);
  m[0] = F * H / W;
  m[5] = F * Math.cos(angle);
  m[9] = F * Math.sin(angle);
  m[15] = distance;
  return m;
}

function point(dx: number, dy: number, val = 0.8): JadeStar {
  return { x: W / 2 + dx, y: H / 2 + dy, val };
}

const mixed: JadeSignal = { warm: 0.42, cool: 0.39, power: 0.88 };

function frame(
  stars: JadeStar[] = [point(150, 0)],
  phase = arrival + 0.04,
  reduced = false,
  signal = mixed,
  dpr = 1,
) {
  return makeJadeFrame(
    W, H, dpr, projection(), stars, signal,
    0.72, phase, 12.5, reduced,
  );
}

describe("P20 v4 · 流光玉璧投影", () => {
  it("归位尺度与真实透视焦距一致", () => {
    const px = jadeRadiusPx(H, projection());
    expect(px).toBeCloseTo(JADE_RADIUS * H * F / (2 * D), 4);
    expect(JADE_RADIUS / 1.24).toBeGreaterThanOrEqual(0.20);
    expect(JADE_RADIUS / 1.24).toBeLessThanOrEqual(0.25);
  });

  it("相机旋转不会把正视玉璧压成椭圆或改变半径", () => {
    const expected = jadeRadiusPx(H, projection());
    for (const angle of [0.1, 0.43, 0.89, Math.PI / 2, Math.PI, 5.7]) {
      expect(jadeRadiusPx(H, projection(angle))).toBeCloseTo(expected, 4);
    }
  });

  it("高度和观察距离等比例改变时维持投影半径", () => {
    expect(jadeRadiusPx(H * 2, projection(0, D * 2)))
      .toBeCloseTo(jadeRadiusPx(H, projection()), 5);
  });

  it("无效矩阵及零高度不产生无限半径", () => {
    expect(jadeRadiusPx(0, projection())).toBe(0);
    expect(jadeRadiusPx(H, projection(0, 0))).toBe(0);
    const bad = projection();
    bad[5] = Number.NaN;
    expect(jadeRadiusPx(H, bad)).toBe(0);
  });

  it("DPR只改变采样精度，不改变CSS坐标或光丝数量", () => {
    const a = frame(undefined, undefined, false, mixed, 1);
    const b = frame(undefined, undefined, false, mixed, 3);
    expect(a.radius).toBe(b.radius);
    expect(a.strandCount).toBe(b.strandCount);
    expect(b.dpr).toBe(2);
  });
});

describe("P20 v4 · 向心脉冲透视反解", () => {
  it("前景、中心平面及后景的光弦均落在同一投影半径", () => {
    const focalPx = H * F / 2;
    const target = TETHER_END_RADIUS * focalPx / D;
    for (const z of [-1.10, -0.6, 0, 0.35, 1.08]) {
      const x = 0.73;
      const starW = D - z;
      const start = focalPx * x / starW;
      const t = tetherRayScale(target / start, D, starW);
      const actual = focalPx * (x * t) / (D - z * t);
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThan(1);
      expect(actual).toBeCloseTo(target, 5);
    }
  });

  it("等间距屏幕采样在各纵深下保持连续、单调、不越过原点", () => {
    for (const starW of [3.2, D, 6.1]) {
      let last = 1;
      for (let i = 0; i <= 24; i++) {
        const q = 1 - i / 24;
        const t = tetherRayScale(q, D, starW);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(last);
        const forward = t * starW / (D + t * (starW - D));
        expect(forward).toBeCloseTo(q, 6);
        last = t;
      }
      expect(last).toBe(0);
    }
  });

  it("退化透视分母不会抛出无限坐标", () => {
    expect(tetherRayScale(0.5, 0, 0)).toBe(0);
    expect(tetherRayScale(-1, D, D)).toBe(0);
    expect(tetherRayScale(2, D, D)).toBe(1);
  });
});

describe("P20 v4 · 心跳与入射涟漪", () => {
  it("光弦波峰到达之后才启动环向涟漪", () => {
    const before = frame(undefined, arrival - 0.01);
    const contact = frame(undefined, arrival);
    const wake = frame(undefined, arrival + 0.04);
    const later = frame(undefined, arrival + 0.24);
    const quiet = frame(undefined, arrival + 0.65);
    expect(travelingPulse(1, arrival + TETHER_PHASE_LEAD)).toBeGreaterThan(0.9);
    expect(before.wakeOpacity).toBe(0);
    expect(contact.wakeOpacity).toBeCloseTo(0, 6);
    expect(wake.wakeOpacity).toBeGreaterThan(0);
    expect(later.wakeAngle).toBeGreaterThan(wake.wakeAngle);
    expect(quiet.wakeOpacity).toBeCloseTo(0, 6);
  });

  it("入射方向使用屏幕实际投影，右侧与下侧不会镜像", () => {
    const f = frame([point(150, 0), point(0, 120), point(-90, -120)]);
    expect(f.contacts[0]).toBeCloseTo(1);
    expect(f.contacts[1]).toBeCloseTo(0);
    expect(f.contacts[3]).toBeCloseTo(0);
    expect(f.contacts[4]).toBeCloseTo(1);
    expect(f.contacts[6]).toBeCloseTo(-0.6);
    expect(f.contacts[7]).toBeCloseTo(-0.8);
  });

  it("衰减至余韵、重合投影和非法坐标不制造入射", () => {
    const f = frame([
      point(160, 0, 0.299),
      point(0, 0, 1),
      point(Number.NaN, 150, 0.8),
      point(100, 100, Number.NaN),
    ]);
    expect(f.contacts.every(v => v === 0)).toBe(true);
    expect(f.wakeOpacity).toBe(0);
  });

  it("恰好达到激活阈值的真实情绪允许产生涟漪", () => {
    const f = frame([point(-130, 40, 0.30)]);
    expect(f.contacts[2]).toBeCloseTo(0.30);
    expect(f.wakeOpacity).toBeGreaterThan(0);
  });

  it("低动态偏好关闭收缩、光丝流动与涟漪，但保留真实极性", () => {
    const f = frame(undefined, undefined, true);
    expect(f.time).toBe(0);
    expect(f.beat).toBe(0);
    expect(f.wakeOpacity).toBe(0);
    expect(f.warm).toBe(mixed.warm);
    expect(f.cool).toBe(mixed.cool);
    expect(f.power).toBe(mixed.power);
  });

  it("无情绪信号不产生可见入射能量", () => {
    const f = frame([], arrival + 0.04, false, { warm: 0, cool: 0, power: 0 });
    expect(f.wakeOpacity).toBe(0);
    expect(f.power).toBe(0);
    expect(f.contacts.every(v => Number.isFinite(v))).toBe(true);
  });
});

describe("P20 v6 · 双股三维五线谱与情绪心电弦", () => {
  it("双股五线谱每带 5 根谱线间距宽舒、三维中空有界且首尾闭合无接缝", () => {
    expect(STAFF_BAND_SPECS.length).toBe(2);
    expect(STAFF_LINES_PER_BAND).toBe(5);
    const sig: JadeSignal = { warm: 0.48, cool: 0.42, power: 0.82, arousal: 0.68 };
    const attractors: CoreAttractor3D[] = [
      { dir: [1, 0, 0], val: 0.85, rgb: [0.98, 0.72, 0.25], valence: 0.8 },
    ];

    for (let bi = 0; bi < STAFF_BAND_SPECS.length; bi++) {
      for (const time of [0, 1.7, 9.2, 37]) {
        let min3D = Infinity;
        let max3D = 0;
        let zSpan = 0;
        let minLineGap = Infinity;
        for (let j = 0; j < 128; j++) {
          const sec = sampleStaffCrossSection3D(bi, (j * TAU) / 128, time, sig, attractors, 0.5, 0.6, 0.4, false);
          expect(sec.lines.length).toBe(5);
          for (let li = 1; li < 5; li++) {
            const gap = Math.hypot(
              sec.lines[li][0] - sec.lines[li - 1][0],
              sec.lines[li][1] - sec.lines[li - 1][1],
              sec.lines[li][2] - sec.lines[li - 1][2],
            );
            minLineGap = Math.min(minLineGap, gap);
          }
          const r3 = Math.hypot(sec.center[0], sec.center[1], sec.center[2]);
          min3D = Math.min(min3D, r3);
          max3D = Math.max(max3D, r3);
          zSpan = Math.max(zSpan, Math.abs(sec.center[2]));
        }
        expect(minLineGap).toBeGreaterThan(0.026);
        expect(min3D).toBeGreaterThan(0.14);
        expect(max3D).toBeLessThan(0.42);
        expect(zSpan).toBeGreaterThan(0.08);

        const start = sampleStaffCrossSection3D(bi, 0, time, sig, attractors, 0.5, 0.6, 0.4, false);
        const end = sampleStaffCrossSection3D(bi, TAU, time, sig, attractors, 0.5, 0.6, 0.4, false);
        for (let li = 0; li < 5; li++) {
          expect(start.lines[li][0]).toBeCloseTo(end.lines[li][0], 8);
          expect(start.lines[li][1]).toBeCloseTo(end.lines[li][1], 8);
          expect(start.lines[li][2]).toBeCloseTo(end.lines[li][2], 8);
        }
      }
    }

    for (const side of [-1, 1]) {
      const a = jadeStrandPoint(0, 4.2, side, 0.5);
      const b = jadeStrandPoint(TAU, 4.2, side, 0.5);
      expect(a[0]).toBeCloseTo(b[0], 8);
      expect(a[1]).toBeCloseTo(b[1], 8);
    }
  });

  it("取消实心黑圆遮挡，星云微雾含三维视差矩阵与柔和透明度上限", () => {
    expect(JADE_FRAGMENT_SHADER).not.toContain("aperture");
    expect(JADE_FRAGMENT_SHADER).toContain("uCamBasis");
    expect(JADE_FRAGMENT_SHADER).toContain("uAttractors");
    expect(JADE_FRAGMENT_SHADER).toContain("clamp(mistAlpha + wakeShell, 0.0, 0.34)");
  });

  it("拖动旋转相机真实改变天枢三维基底与五线谱立体投影", () => {
    const rotY = (a: number) => {
      const c = Math.cos(a), s = Math.sin(a);
      const m = new Float32Array(16);
      m[0] = c; m[2] = -s; m[5] = 1; m[8] = s; m[10] = c; m[15] = 1;
      return m;
    };
    const mA = rotY(0.2);
    const mB = rotY(1.35);
    const fA = makeJadeFrame(W, H, 1, projection(), [point(150, 0)], mixed, 0.4, 0.2, 5, false, mA);
    const fB = makeJadeFrame(W, H, 1, projection(), [point(150, 0)], mixed, 0.4, 0.2, 5, false, mB);
    expect(Math.abs(fA.camBasis[0] - fB.camBasis[0])).toBeGreaterThan(0.5);

    const projectXY = (p: [number, number, number], m: Float32Array) => [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2],
    ];
    let diff = 0;
    for (let j = 0; j < 32; j++) {
      const p = sampleCoreStrandPoint3D(1, (j * TAU) / 32, 3.0, mixed, [], 0, 0, 0, false).pos;
      const a = projectXY(p, mA);
      const b = projectXY(p, mB);
      diff += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    expect(diff / 32).toBeGreaterThan(0.08);
  });

  it("情绪方向与起伏真正驱动五线谱不规则塑形（引力偏向 + 起伏波形）", () => {
    const posXStar: CoreAttractor3D[] = [
      { dir: [1, 0, 0], val: 0.95, rgb: [0.98, 0.70, 0.22], valence: 0.9 },
    ];
    const negXStar: CoreAttractor3D[] = [
      { dir: [-1, 0, 0], val: 0.95, rgb: [0.25, 0.72, 0.98], valence: -0.9 },
    ];
    const sig: JadeSignal = { warm: 0.8, cool: 0.1, power: 0.85, arousal: 0.5 };
    let meanXPos = 0;
    let meanXNeg = 0;
    for (let j = 0; j < 96; j++) {
      const th = (j * TAU) / 96;
      meanXPos += sampleCoreStrandPoint3D(0, th, 2.0, sig, posXStar, 0, 0, 0, false).pos[0];
      meanXNeg += sampleCoreStrandPoint3D(0, th, 2.0, sig, negXStar, 0, 0, 0, false).pos[0];
    }
    expect(meanXPos / 96).toBeGreaterThan(meanXNeg / 96 + 0.015);

    const radialVariance = (s: JadeSignal) => {
      const rs: number[] = [];
      for (let j = 0; j < 96; j++) {
        const p = sampleCoreStrandPoint3D(1, (j * TAU) / 96, 6.4, s, [], 0, 0, 0, false).pos;
        rs.push(Math.hypot(p[0], p[1], p[2]));
      }
      const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
      return rs.reduce((acc, r) => acc + (r - mean) * (r - mean), 0) / rs.length;
    };
    const calmVar = radialVariance({ warm: 0.5, cool: 0, power: 0.5, arousal: 0.10, coexistence: 0 });
    const livelyVar = radialVariance({ warm: 0.5, cool: 0.5, power: 0.85, arousal: 0.92, coexistence: 0.95 });
    expect(livelyVar).toBeGreaterThan(calmVar * 1.4);
  });

  it("情绪心电波形依起伏分化：热烈呈 P-QRS-T 尖峰，平静呈柔和圆润波峰", () => {
    // High arousal: P > 0, Q < 0, tall sharp R peak at 0, S < 0, T recovery > 0
    const pWave = ecgWaveform(0.068, 0.95);
    const qDip = ecgWaveform(0.021, 0.95);
    const rPeak = ecgWaveform(0.0, 0.95);
    const sDip = ecgWaveform(-0.023, 0.95);
    const tWave = ecgWaveform(-0.082, 0.95);
    expect(pWave).toBeGreaterThan(0.1);
    expect(qDip).toBeLessThan(-0.1);
    expect(rPeak).toBeGreaterThan(0.85);
    expect(sDip).toBeLessThan(-0.2);
    expect(tWave).toBeGreaterThan(0.15);

    // Calm emotion: gentler primary swell without harsh Q dip
    const calmPeak = ecgWaveform(0.0, 0.08);
    const calmPre = ecgWaveform(0.021, 0.08);
    expect(calmPeak).toBeGreaterThan(0.45);
    expect(calmPeak).toBeLessThan(rPeak);
    expect(calmPre).toBeGreaterThan(0.2);

    // Phosphor luminance peaks at R, trails behind (offset < 0), and fades far away
    expect(ecgPhosphor(0, 0.8)).toBeGreaterThan(ecgPhosphor(-0.12, 0.8));
    expect(ecgPhosphor(-0.12, 0.8)).toBeGreaterThan(ecgPhosphor(0.22, 0.8));
    expect(ecgPhosphor(0.4, 0.8)).toBeLessThan(0.01);
  });
});