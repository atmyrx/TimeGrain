/**
 * AgentSoulSideCard · VCPChat Right-Sidebar Home Soul Card (v1.0.0)
 * pluginType: renderer | Zero core VCPChat file changes.
 *
 * Mounts into #sidePaneViewLauncher -> section[data-launcher-section="tools"] as the
 * first native .side-pane-launcher-group right below the [ 工具 | 应用 | 通知 ] tabs.
 * Auto-hides cleanly when AgentSoul 8.0 is disabled or unreachable.
 */
(() => {
    'use strict';

    const PLUGIN_ID = 'AgentSoulSideCard';
    if (window.VCPFrontendPlugins?.get(PLUGIN_ID)) return;

    const EXPAND_KEY = 'vcpAgentSoulSideCard.expanded.v1';
    const DETAIL_TTL_MS = 12_000;
    const STALE_VISIBLE_MS = 20_000;
    const STREAM_DEBOUNCE_MS = 1_800;

    const THREAD_KIND_LABELS = {
        follow_up: '惦记',
        agreement: '约定',
        shared_event: '经历',
        curiosity: '好奇',
    };

    const LEISURE_MODE_LABELS = {
        explore: '漫游',
        create: '创作',
        share: '分享',
        rest: '小憩',
    };

    const TONE_COLORS = {
        warm: '#f59e0b',
        soft_concerned: '#f43f5e',
        calm: '#38bdf8',
        neutral: '#94a3b8',
    };

    const MOOD_FALLBACK_VA = [
        [['心服口服', '欣赏', '佩服', '惊艳', '折服'], 1, 0.50],
        [['雀跃', '兴奋', '激动', '跃跃欲试', '摩拳擦掌', '带劲', '劲头', '过瘾', '畅快'], 1, 0.85],
        [['开心', '快乐', '喜悦', '高兴', '欢喜', '欣喜', '乐呵', '甜滋滋'], 1, 0.70],
        [['温暖', '温柔', '暖意', '暖心', '温润', '心软', '熨帖', '暖融融'], 1, 0.30],
        [['踏实', '安心', '释然', '松了口气', '坦然', '笃定', '心安', '松快'], 1, 0.22],
        [['满足', '舒心', '惬意', '欣慰', '圆满', '美滋滋', '飘飘然'], 1, 0.35],
        [['自豪', '骄傲', '得意', '争气', '长脸', '成就感'], 1, 0.60],
        [['感激', '感动', '感谢', '窝心'], 1, 0.38],
        [['期待', '盼着', '向往', '盼头'], 1, 0.55],
        [['好奇', '兴致', '兴味', '着迷', '入迷', '点醒'], 1, 0.63],
        [['害羞', '耳根发烫', '耳根发热', '脸热', '脸红', '羞涩', '心虚', '被否'], -0.2, 0.56],
        [['牵挂', '担心', '心疼', '揪心', '惦记', '挂念', '不放心'], -1, 0.49],
        [['失落', '失望', '酸溜溜', '吃味', '吃醋', '别扭', '落空'], -1, 0.35],
        [['难过', '伤心', '心酸', '鼻酸', '怅然'], -1, 0.22],
        [['挫败', '委屈', '憋屈', '不甘', '泄气'], -1, 0.72],
        [['烦躁', '郁闷', '生气', '恼火', '愤怒'], -1, 0.75],
        [['懊恼', '后悔', '愧疚', '自责'], -1, 0.32],
    ];

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function svgIcon(paths, viewBox = '0 0 24 24') {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', viewBox);
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        for (const def of paths) {
            const node = document.createElementNS(SVG_NS, def.tag || 'path');
            for (const [k, v] of Object.entries(def)) {
                if (k !== 'tag') node.setAttribute(k, v);
            }
            svg.appendChild(node);
        }
        return svg;
    }

    function normalizeOrigin(rawUrl) {
        const raw = typeof rawUrl === 'string' ? rawUrl.trim() : '';
        if (!raw) return '';
        const candidate = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
        try {
            const parsed = new URL(candidate);
            if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return '';
            return parsed.origin;
        } catch {
            return '';
        }
    }

    function encodeBasicAuth(user, pass) {
        const bytes = new TextEncoder().encode(`${user}:${pass}`);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        return `Basic ${btoa(binary)}`;
    }

    function inferVaFromLabel(label) {
        const text = String(label || '');
        for (const [words, v, a] of MOOD_FALLBACK_VA) {
            for (const w of words) {
                if (text.includes(w)) return { valence: v, arousal: a };
            }
        }
        return null;
    }

    function normalizeMultimodal(raw, affects) {
        const mm = raw && typeof raw === 'object' ? raw : {};
        let valence = Number(mm.valence);
        let arousal = Number(mm.arousal);
        const list = Array.isArray(affects) ? affects : [];
        if ((!Number.isFinite(valence) || (valence === 0 && arousal === 0.4)) && list.length > 0) {
            let sw = 0;
            let sv = 0;
            let sa = 0;
            for (const item of list) {
                const w = Math.max(0.05, Number(item.intensity) || 0.3);
                const inferred = inferVaFromLabel(item.moodLabel || item.mood_label || item.kind);
                const v = Number(item.valence);
                const a = Number(item.arousal);
                sv += (inferred && v === 0 ? inferred.valence : (Number.isFinite(v) ? v : 0)) * w;
                sa += (inferred && (a === 0.4 || !Number.isFinite(a)) ? inferred.arousal : (Number.isFinite(a) ? a : 0.4)) * w;
                sw += w;
            }
            if (sw > 0) {
                valence = Number((sv / sw).toFixed(2));
                arousal = Number((sa / sw).toFixed(2));
            }
        }
        if (!Number.isFinite(valence)) valence = 0;
        if (!Number.isFinite(arousal)) arousal = 0.3;
        const dominantMood = String(mm.dominantMood || list[0]?.moodLabel || '平静');
        let warmthHint = String(mm.warmthHint || 'neutral');
        if (!TONE_COLORS[warmthHint]) warmthHint = valence > 0.25 ? 'warm' : valence < -0.25 ? 'soft_concerned' : 'calm';
        if (dominantMood === '平静' && list.length === 0) warmthHint = 'neutral';
        return {
            dominantMood,
            valence: Math.max(-1, Math.min(1, valence)),
            arousal: Math.max(0, Math.min(1, arousal)),
            warmthHint,
            intensity: Number.isFinite(Number(mm.intensity)) ? Number(mm.intensity) : 0,
            mixed: Boolean(mm.mixed),
        };
    }

    function quadrantLabel(mm) {
        if (mm.dominantMood === '平静' && mm.intensity <= 0.05) return '平和';
        if (mm.valence >= 0.15) return mm.arousal >= 0.5 ? '欢喜·激荡' : '温润·安宁';
        if (mm.valence <= -0.15) return mm.arousal >= 0.5 ? '紧绷·焦灼' : '低回·牵挂';
        return mm.arousal >= 0.55 ? '起伏·留神' : '静稳';
    }

    function affectColor(item) {
        const v = Number(item?.valence) || 0;
        const a = Number(item?.arousal) || 0.4;
        if (v > 0.15) return a >= 0.5 ? '#f59e0b' : '#38bdf8';
        if (v < -0.15) return a >= 0.5 ? '#f43f5e' : '#a78bfa';
        return '#94a3b8';
    }

    function hexRgba(hex, alpha) {
        const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
        if (!m) return `rgba(245, 158, 11, ${alpha})`;
        return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
    }

    function hashSeed(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0) / 4294967295;
    }

    function enrichAffect(item, rawById) {
        const label = String(item?.moodLabel || item?.mood_label || item?.kind || '平静');
        const inferred = inferVaFromLabel(label);
        let valence = Number(item?.valence);
        let arousal = Number(item?.arousal);
        if (!Number.isFinite(valence) || (valence === 0 && inferred)) {
            valence = inferred ? inferred.valence : 0;
        }
        if (!Number.isFinite(arousal) || (arousal === 0.4 && inferred)) {
            arousal = inferred ? inferred.arousal : 0.4;
        }
        const raw = rawById?.get?.(item?.id);
        let halfLifeHours = Number(item?.halfLifeHours);
        if (!Number.isFinite(halfLifeHours) || halfLifeHours <= 0) {
            const hlMs = Number(raw?.half_life_ms ?? item?.half_life_ms);
            halfLifeHours = Number.isFinite(hlMs) && hlMs > 0 ? hlMs / 3600000 : 6;
        }
        return {
            ...item,
            moodLabel: label,
            valence: Math.max(-1, Math.min(1, valence)),
            arousal: Math.max(0, Math.min(1, arousal)),
            intensity: Math.max(0, Math.min(1, Number(item?.intensity) || 0)),
            halfLifeHours: Math.max(0.25, Math.min(720, Number(halfLifeHours.toFixed(2)))),
        };
    }

    function astroValAt(item, hrs) {
        const hl = Math.max(0.25, Number(item?.halfLifeHours) || 6);
        return (Number(item?.intensity) || 0) * Math.pow(2, -(Math.max(0, hrs) / hl));
    }

    function readChatAgentName() {
        const header = document.getElementById('currentChatAgentName');
        if (header) {
            const cap = header.dataset?.capsuleTitle;
            if (typeof cap === 'string' && cap.trim()) return cap.trim();
            const raw = String(header.textContent || '').trim();
            if (raw && raw !== '选择一个Agent开始聊天') {
                return raw.replace(/^与\s*/, '').replace(/\s*聊天中$/, '').trim();
            }
        }
        const launcherName = document.querySelector('.side-pane-launcher-name');
        const val = typeof launcherName?.value === 'string' ? launcherName.value.trim() : '';
        return val || '';
    }

    function readExpandedPref() {
        try {
            return localStorage.getItem(EXPAND_KEY) === '1';
        } catch {
            return false;
        }
    }

    function saveExpandedPref(next) {
        try {
            localStorage.setItem(EXPAND_KEY, next ? '1' : '0');
        } catch {
            // ignore storage errors
        }
    }

    function isSidePaneShown() {
        const pane = document.getElementById('vcpSidePane');
        if (!pane) return false;
        return pane.getAttribute('aria-hidden') !== 'true';
    }

    let disposed = false;
    let expanded = readExpandedPref();
    let loading = false;
    let lastFetchAt = 0;
    let serverOrigin = '';
    let preferredPath = 'auto'; // 'auto' | 'bearer' | 'admin'
    let agentsList = [];
    let currentChatName = '';
    let peekAgentName = '';
    let activeFocus = null;
    const detailCache = new Map(); // name -> { at, focus }

    let refreshTimer = 0;
    let mountRetryTimer = 0;
    let headerObserver = null;
    let paneObserver = null;
    let unsubStream = null;
    let groupEl = null;
    let refs = null;

    // Inline & Cockpit astrolabe state
    const reduceMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
    let astroHours = 0;
    let astroFocusId = null;
    let astroHoverId = null;
    let astroCanvasEl = null;
    let astroStageEl = null;
    let astroResizeObs = null;
    let astroRaf = 0;
    let astroAnimTime = 0;
    let astroLastTs = 0;
    let astroHitNodes = [];
    let astroTickBtns = [];
    let astroAffectRowMap = new Map();
    let astroReasonEl = null;

    let cockpitOpen = false;
    let cockpitPlaying = false;
    let cockpitMaskEl = null;
    let cockpitCanvasEl = null;
    let cockpitStageEl = null;
    let cockpitResizeObs = null;
    let cockpitRaf = 0;
    let cockpitLastTs = 0;
    let cockpitHitNodes = [];
    let cockpitRefs = null;
    let cockpitKeyHandler = null;

    const astroBgStars = Array.from({ length: 64 }, (_, idx) => ({
        rx: hashSeed(`sx-${idx}`),
        ry: hashSeed(`sy-${idx}`),
        r: 0.55 + hashSeed(`sr-${idx}`) * 1.2,
        a: 0.16 + hashSeed(`sa-${idx}`) * 0.48,
        tw: 0.6 + hashSeed(`st-${idx}`) * 1.8,
    }));

    function resolveTargetName(list) {
        const names = new Set(list.map((a) => a.name));
        if (peekAgentName && names.has(peekAgentName)) return peekAgentName;
        if (currentChatName && names.has(currentChatName)) return currentChatName;
        return list[0]?.name || '';
    }

    function buildManagerUrl(agent, tab = 'mood') {
        if (!serverOrigin) return '';
        const params = new URLSearchParams();
        if (agent) params.set('agent', agent);
        if (tab) params.set('tab', tab);
        const qs = params.toString();
        return `${serverOrigin}/AdminPanel/agent-soul-manager${qs ? `?${qs}` : ''}`;
    }

    function openExternalManager(agent, tab = 'mood') {
        const url = buildManagerUrl(agent, tab);
        if (!url) return;
        const api = window.chatAPI;
        if (typeof api?.browserOpenExternal === 'function') {
            Promise.resolve(api.browserOpenExternal(url)).catch(() => {
                window.open(url, '_blank', 'noopener');
            });
            return;
        }
        window.open(url, '_blank', 'noopener');
    }

    async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 4500) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const resp = await fetch(url, {
                method: 'GET',
                headers,
                signal: ctrl.signal,
            });
            if (resp.status === 404 || resp.status === 401 || resp.status === 403) {
                return { ok: false, status: resp.status, data: null };
            }
            if (!resp.ok) {
                return { ok: false, status: resp.status, data: null };
            }
            const data = await resp.json();
            return { ok: true, status: resp.status, data };
        } catch {
            return { ok: false, status: 0, data: null };
        } finally {
            clearTimeout(timer);
        }
    }

    function normalizeAdminFocus(det) {
        if (!det || typeof det !== 'object') return null;
        const rawList = Array.isArray(det.affects?.raw) ? det.affects.raw : [];
        const rawById = new Map(rawList.map((r) => [r.id, r]));
        const active = (Array.isArray(det.affects?.active) ? det.affects.active : []).map((a) => enrichAffect(a, rawById));
        const echo = (Array.isArray(det.affects?.echo) ? det.affects.echo : []).map((a) => enrichAffect(a, rawById));
        const mm = normalizeMultimodal(det.multimodal, [...active, ...echo]);
        const openThreads = Array.isArray(det.threads)
            ? det.threads.filter((t) => t.status === 'open')
            : [];
        const pills = Array.isArray(det.pills) ? det.pills : [];
        const milestones = Array.isArray(det.upcomingMilestones) ? det.upcomingMilestones : [];
        const works = Array.isArray(det.works) ? det.works.filter((w) => w.status !== 'withdrawn') : [];
        const leisureLogs = Array.isArray(det.leisureLogs) ? det.leisureLogs : [];
        return {
            agentId: det.agentId,
            paused: Boolean(det.meta?.paused),
            multimodal: mm,
            affects: {
                active: active.slice(0, 5),
                echo: echo.slice(0, 4),
            },
            threads: openThreads.slice(0, 4),
            pills: pills.slice(0, 3),
            upcomingMilestones: milestones.slice(0, 2),
            latestLeisure: leisureLogs[0] || null,
            latestWork: works[0] || null,
        };
    }

    function normalizeBearerFocus(f) {
        if (!f || typeof f !== 'object') return null;
        const active = (Array.isArray(f.affects?.active) ? f.affects.active : []).map((a) => enrichAffect(a, null));
        const echo = (Array.isArray(f.affects?.echo) ? f.affects.echo : []).map((a) => enrichAffect(a, null));
        return {
            ...f,
            affects: { active, echo },
            multimodal: normalizeMultimodal(f.multimodal, [...active, ...echo]),
        };
    }

    async function loadCredentials() {
        const api = window.chatAPI;
        let origin = '';
        let apiKey = '';
        try {
            const settings = await api?.loadSettings?.();
            origin = normalizeOrigin(settings?.vcpServerUrl);
            apiKey = typeof settings?.vcpApiKey === 'string' ? settings.vcpApiKey.trim() : '';
        } catch {
            // ignore
        }
        return { origin, apiKey };
    }

    async function loadForumAuth() {
        try {
            const cfg = await window.chatAPI?.loadForumConfig?.();
            const user = typeof cfg?.username === 'string' ? cfg.username : '';
            const pass = typeof cfg?.password === 'string' ? cfg.password : '';
            if (user && pass) return encodeBasicAuth(user, pass);
        } catch {
            // ignore
        }
        return '';
    }

    async function refreshData({ force = false, onlyTarget = '' } = {}) {
        if (disposed || loading) return;
        const { origin, apiKey } = await loadCredentials();
        if (!origin) {
            hideCard();
            return;
        }
        serverOrigin = origin;

        const targetHint = onlyTarget || resolveTargetName(agentsList) || currentChatName;
        if (!force && targetHint && detailCache.has(targetHint)) {
            const cached = detailCache.get(targetHint);
            if (Date.now() - cached.at < DETAIL_TTL_MS && agentsList.length > 0) {
                activeFocus = cached.focus;
                renderCard();
                return;
            }
        }

        loading = true;
        setSpinning(true);
        try {
            // Path A: Zero-config Bearer vcpApiKey route on /v1/agentsoul/status
            if (apiKey && preferredPath !== 'admin') {
                const qs = targetHint ? `?agent=${encodeURIComponent(targetHint)}` : '';
                const res = await fetchJsonWithTimeout(`${origin}/v1/agentsoul/status${qs}`, {
                    Authorization: `Bearer ${apiKey}`,
                });
                if (res.ok && res.data?.status === 'success' && Array.isArray(res.data.agents)) {
                    preferredPath = 'bearer';
                    agentsList = res.data.agents;
                    const resolved = resolveTargetName(agentsList);
                    if (res.data.focus && (!resolved || res.data.focus.agentId === resolved)) {
                        const f = normalizeBearerFocus(res.data.focus);
                        if (f) {
                            activeFocus = f;
                            detailCache.set(f.agentId, { at: Date.now(), focus: f });
                        }
                    } else if (resolved) {
                        const second = await fetchJsonWithTimeout(
                            `${origin}/v1/agentsoul/status?agent=${encodeURIComponent(resolved)}`,
                            { Authorization: `Bearer ${apiKey}` },
                        );
                        if (second.ok && second.data?.focus) {
                            const f = normalizeBearerFocus(second.data.focus);
                            if (f) {
                                activeFocus = f;
                                detailCache.set(f.agentId, { at: Date.now(), focus: f });
                            }
                        }
                    } else {
                        activeFocus = null;
                    }
                    lastFetchAt = Date.now();
                    renderCard();
                    return;
                }
                if (res.status === 404) {
                    preferredPath = 'admin';
                }
            }

            // Path B: Seamless fallback to /admin_api/agent-soul-v8/* using saved Basic Auth
            const basic = await loadForumAuth();
            if (!basic) {
                hideCard();
                return;
            }
            const ovRes = await fetchJsonWithTimeout(`${origin}/admin_api/agent-soul-v8/overview`, {
                Authorization: basic,
            });
            if (!ovRes.ok || ovRes.data?.status !== 'success' || !Array.isArray(ovRes.data.agents)) {
                hideCard();
                return;
            }
            agentsList = ovRes.data.agents;
            const resolved = resolveTargetName(agentsList);
            if (!resolved) {
                activeFocus = null;
                hideCard();
                return;
            }
            const detRes = await fetchJsonWithTimeout(
                `${origin}/admin_api/agent-soul-v8/agent/${encodeURIComponent(resolved)}`,
                { Authorization: basic },
            );
            if (detRes.ok && detRes.data?.status === 'success') {
                const f = normalizeAdminFocus(detRes.data);
                if (f) {
                    activeFocus = f;
                    detailCache.set(f.agentId, { at: Date.now(), focus: f });
                }
            }
            lastFetchAt = Date.now();
            renderCard();
        } finally {
            loading = false;
            setSpinning(false);
        }
    }

    function setSpinning(on) {
        refs?.refreshBtn?.classList.toggle('is-spinning', Boolean(on));
    }

    function hideCard() {
        if (groupEl) groupEl.hidden = true;
    }

    function buildDom() {
        const group = el('div', 'side-pane-launcher-group vcp-agentsoul-side-group');
        group.hidden = true;
        group.setAttribute('data-launcher-group', 'agentsoul');

        const header = el('div', 'side-pane-launcher-group-header');
        const headLeft = el('div', 'vcp-as-head-left');
        const title = el('h3', 'side-pane-launcher-group-title', '岁月有痕');
        const targetTag = el('span', 'vcp-as-target-tag');
        targetTag.addEventListener('click', (e) => {
            if (!peekAgentName) return;
            e.stopPropagation();
            peekAgentName = '';
            void refreshData({ force: false });
        });
        headLeft.append(title, targetTag);

        const actions = el('div', 'vcp-as-head-actions');
        const refreshBtn = el('button', 'vcp-as-icon-btn');
        refreshBtn.type = 'button';
        refreshBtn.title = '刷新心境状态';
        refreshBtn.setAttribute('aria-label', '刷新心境状态');
        refreshBtn.appendChild(svgIcon([
            { d: 'M21 12a9 9 0 1 1-2.64-6.36' },
            { d: 'M21 3v6h-6' },
        ]));
        refreshBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            void refreshData({ force: true });
        });

        const openBtn = el('button', 'vcp-as-icon-btn');
        openBtn.type = 'button';
        openBtn.title = '打开 AgentSoul 管理端';
        openBtn.setAttribute('aria-label', '打开 AgentSoul 管理端');
        openBtn.appendChild(svgIcon([
            { d: 'M7 17 17 7' },
            { d: 'M7 7h10v10' },
        ]));
        openBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openExternalManager(activeFocus?.agentId || resolveTargetName(agentsList), 'mood');
        });

        actions.append(refreshBtn, openBtn);
        header.append(headLeft, actions);

        const card = el('div', 'vcp-as-card');
        card.setAttribute('data-tone', 'neutral');

        // Summary trigger (top row + whisper line)
        const summaryBtn = el('div', 'vcp-as-summary-btn');
        summaryBtn.setAttribute('role', 'button');
        summaryBtn.setAttribute('tabindex', '0');
        summaryBtn.setAttribute('aria-expanded', String(expanded));
        const toggleDrawer = () => {
            expanded = !expanded;
            saveExpandedPref(expanded);
            card.classList.toggle('is-expanded', expanded);
            summaryBtn.setAttribute('aria-expanded', String(expanded));
            syncAstroLoop();
        };
        summaryBtn.addEventListener('click', toggleDrawer);
        summaryBtn.addEventListener('keydown', (e) => {
            if (e.target !== summaryBtn) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleDrawer();
            }
        });

        const heroRow = el('div', 'vcp-as-hero-row');
        const orb = el('div', 'vcp-as-orb');
        orb.setAttribute('role', 'button');
        orb.setAttribute('tabindex', '0');
        orb.setAttribute('aria-label', '展开全息心域星盘座舱');
        orb.title = '点击展开全息心域星盘座舱';
        orb.append(el('span', 'vcp-as-orb-ring'), el('span', 'vcp-as-orb-core'));
        orb.addEventListener('click', (e) => {
            e.stopPropagation();
            openCockpitModal();
        });
        orb.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                openCockpitModal();
            }
        });

        const heroBody = el('div', 'vcp-as-hero-body');
        const moodLine = el('div', 'vcp-as-mood-line');
        const moodTitle = el('span', 'vcp-as-mood-title', '读取中…');
        const quadChip = el('span', 'vcp-as-quad-chip', '静稳');
        moodLine.append(moodTitle, quadChip);

        const vaRow = el('div', 'vcp-as-va-row');
        const valItem = el('div', 'vcp-as-va-item');
        const valTrack = el('div', 'vcp-as-va-track');
        const valFill = el('div', 'vcp-as-va-fill is-valence');
        const valNum = el('span', 'vcp-as-va-num', '+0.00');
        valTrack.appendChild(valFill);
        valItem.append(el('span', 'vcp-as-va-lbl', '暖'), valTrack, valNum);

        const aroItem = el('div', 'vcp-as-va-item');
        const aroTrack = el('div', 'vcp-as-va-track');
        const aroFill = el('div', 'vcp-as-va-fill is-arousal');
        const aroNum = el('span', 'vcp-as-va-num', '0.30');
        aroTrack.appendChild(aroFill);
        aroItem.append(el('span', 'vcp-as-va-lbl', '起'), aroTrack, aroNum);

        vaRow.append(valItem, aroItem);
        heroBody.append(moodLine, vaRow);

        const rightMeta = el('div', 'vcp-as-right-meta');
        const miniBadges = el('div', 'vcp-as-mini-badges');
        const chevron = svgIcon([{ d: 'm6 9 6 6 6-6' }]);
        chevron.classList.add('vcp-as-chevron');
        rightMeta.append(miniBadges, chevron);

        heroRow.append(orb, heroBody, rightMeta);

        const whisper = el('p', 'vcp-as-whisper');
        summaryBtn.append(heroRow, whisper);

        // Expandable accordion drawer
        const drawerOuter = el('div', 'vcp-as-drawer-outer');
        const drawerInner = el('div', 'vcp-as-drawer-inner');
        const drawerContent = el('div', 'vcp-as-drawer-content');
        drawerInner.appendChild(drawerContent);
        drawerOuter.appendChild(drawerInner);

        // Family pulse strip
        const familyStrip = el('div', 'vcp-as-family-strip');

        card.append(summaryBtn, drawerOuter, familyStrip);
        card.classList.toggle('is-expanded', expanded);
        group.append(header, card);

        refs = {
            targetTag,
            refreshBtn,
            openBtn,
            card,
            summaryBtn,
            moodTitle,
            quadChip,
            valFill,
            valNum,
            aroFill,
            aroNum,
            miniBadges,
            whisper,
            drawerContent,
            familyStrip,
        };
        return group;
    }

    function getAstroAffects() {
        if (!activeFocus) return [];
        return [...(activeFocus.affects?.active || []), ...(activeFocus.affects?.echo || [])].slice(0, 6);
    }

    function stopAstroLoop() {
        if (astroRaf) {
            cancelAnimationFrame(astroRaf);
            astroRaf = 0;
        }
        astroLastTs = 0;
    }

    function resizeCanvasToStage(canvasEl, stageEl, minW = 180, minH = 160) {
        if (!canvasEl || !stageEl) return;
        const rect = stageEl.getBoundingClientRect();
        const w = Math.max(minW, Math.floor(rect.width));
        const h = Math.max(minH, Math.floor(rect.height));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const tw = Math.floor(w * dpr);
        const th = Math.floor(h * dpr);
        if (canvasEl.width !== tw || canvasEl.height !== th) {
            canvasEl.width = tw;
            canvasEl.height = th;
        }
    }

    function resizeAstroCanvas() {
        resizeCanvasToStage(astroCanvasEl, astroStageEl, 180, 220);
    }

    function syncAstroSelectionUi() {
        const items = getAstroAffects();
        if (items.length === 0) return;
        const focusId = astroHoverId || astroFocusId || items[0].id;
        const focused = items.find((a) => a.id === focusId) || items[0];
        const color = affectColor(focused);

        for (const btn of astroTickBtns) {
            const hVal = Number(btn.dataset.astroHour);
            btn.classList.toggle('is-active', Math.abs(astroHours - hVal) < 0.25);
        }
        for (const [id, parts] of astroAffectRowMap.entries()) {
            const item = items.find((x) => x.id === id);
            if (!item) continue;
            const pct = Math.max(0, Math.min(100, Math.round(astroValAt(item, astroHours) * 100)));
            parts.row.classList.toggle('is-focused', id === focused.id);
            parts.fill.style.width = `${Math.max(item.intensity > 0 ? 3 : 0, pct)}%`;
            parts.pct.textContent = `${pct}%`;
        }
        if (astroReasonEl) {
            const pct = Math.round(astroValAt(focused, astroHours) * 100);
            const hlText = `t½ ${focused.halfLifeHours}h`;
            astroReasonEl.style.setProperty('--focus-tone', color);
            astroReasonEl.textContent = focused.reason
                ? `${focused.moodLabel} ${pct}%（${hlText}）· ${focused.reason}`
                : `${focused.moodLabel} ${pct}%（${hlText}）`;
        }
    }

    function computeAstroTelemetry(items, hrs) {
        let sumW = 0;
        let sumV = 0;
        let sumA = 0;
        let inv = 1;
        let activeCount = 0;
        let echoCount = 0;
        for (const a of items) {
            const wt = astroValAt(a, hrs);
            if (wt >= 0.30) activeCount += 1;
            else if (wt >= 0.10) echoCount += 1;
            sumW += wt;
            sumV += a.valence * wt;
            sumA += a.arousal * wt;
            inv *= 1 - wt;
        }
        const vAvg = sumW > 0.001 ? sumV / sumW : 0;
        const aAvg = sumW > 0.001 ? sumA / sumW : 0.3;
        return { vAvg, aAvg, energy: 1 - inv, activeCount, echoCount };
    }

    function paintAstrolabeCanvas(canvasEl, stageEl, mode) {
        if (!canvasEl || !stageEl) return [];
        const items = getAstroAffects();
        const ctx = canvasEl.getContext('2d');
        if (!ctx) return [];

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvasEl.width / dpr;
        const h = canvasEl.height / dpr;
        if (w < 60 || h < 60) return [];

        const isCockpit = mode === 'cockpit';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const hrs = astroHours;
        const tRot = reduceMotionQuery?.matches ? 0 : astroAnimTime;
        const cx = w * 0.5;
        const cy = isCockpit ? h * 0.51 : h * 0.52;
        const maxR = isCockpit
            ? Math.max(96, Math.min(w * 0.24, h * 0.39))
            : Math.max(88, Math.min(w, h) * 0.44);
        const rEcho = maxR * 0.72;
        const rFade = maxR * 0.96;

        // Deep cosmos nebula backdrop
        const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, h) * 0.75);
        bg.addColorStop(0, 'rgba(30, 58, 138, 0.30)');
        bg.addColorStop(0.55, 'rgba(8, 14, 30, 0.88)');
        bg.addColorStop(1, '#050811');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Twinkling starfield
        const starCount = isCockpit ? astroBgStars.length : 38;
        for (let i = 0; i < starCount; i++) {
            const s = astroBgStars[i];
            const twinkle = 0.65 + 0.35 * Math.sin(tRot * s.tw + s.rx * 12);
            ctx.fillStyle = `rgba(226, 232, 240, ${(s.a * twinkle).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(s.rx * w, s.ry * h, s.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // 4-quadrant axes
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - rFade, cy);
        ctx.lineTo(cx + rFade, cy);
        ctx.moveTo(cx, cy - rFade);
        ctx.lineTo(cx, cy + rFade);
        ctx.stroke();

        // Outer compass arc ticks in cockpit
        if (isCockpit) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
            ctx.lineWidth = 1.2;
            for (let i = 0; i < 4; i++) {
                const a0 = i * Math.PI * 0.5 + 0.22;
                ctx.beginPath();
                ctx.arc(cx, cy, rFade + 9, a0, a0 + 0.55);
                ctx.stroke();
            }
        }

        // Outer 10% horizon ring
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rFade, 0, Math.PI * 2);
        ctx.stroke();

        // 30% echo dashed ring
        ctx.save();
        ctx.setLineDash([3.5, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.beginPath();
        ctx.arc(cx, cy, rEcho, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Quadrant watermarks
        ctx.font = isCockpit ? '11px sans-serif' : '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(186, 230, 253, 0.36)';
        ctx.fillText(isCockpit ? '欢喜 · 激荡' : '欢喜', cx + maxR * 0.46, cy - maxR * 0.40);
        ctx.fillText(isCockpit ? '温润 · 安宁' : '温润', cx + maxR * 0.46, cy + maxR * 0.47);
        ctx.fillText(isCockpit ? '紧绷 · 焦灼' : '紧绷', cx - maxR * 0.46, cy - maxR * 0.40);
        ctx.fillText(isCockpit ? '低回 · 牵挂' : '低回', cx - maxR * 0.46, cy + maxR * 0.47);

        if (isCockpit) {
            ctx.font = '10px sans-serif';
            ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
            ctx.fillText('30% 余韵界', cx, cy + rEcho - 5);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
            ctx.fillText('10% 视界', cx, cy + rFade - 5);
        }

        if (items.length === 0) {
            ctx.font = '13px sans-serif';
            ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
            ctx.textAlign = 'center';
            ctx.fillText('此刻心境平和，暂无星点', cx, cy + 4);
            return [];
        }

        const focusId = astroHoverId || astroFocusId || items[0].id;
        const nodes = items.map((a, idx) => {
            const val = astroValAt(a, hrs);
            const quadBase = a.valence >= 0
                ? (a.arousal >= 0.5 ? -Math.PI * 0.25 : Math.PI * 0.25)
                : (a.arousal >= 0.5 ? -Math.PI * 0.75 : Math.PI * 0.75);
            const spread = (hashSeed(a.id) - 0.5) * 0.68 + (idx % 2 === 0 ? -0.14 : 0.14);
            const angle = quadBase + spread + Math.sin(tRot * 0.35 + idx * 1.4) * 0.025;
            const normR = val >= 0.30
                ? (0.24 + (1 - Math.min(1, (val - 0.30) / 0.70)) * 0.46) * maxR
                : val >= 0.10
                    ? (0.72 + (1 - (val - 0.10) / 0.20) * 0.24) * maxR
                    : 0.99 * maxR;
            return {
                item: a,
                val,
                color: affectColor(a),
                x: cx + Math.cos(angle) * normR,
                y: cy + Math.sin(angle) * normR,
            };
        });

        // Constellation edges
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let i = 0; i < nodes.length - 1; i++) {
            if (nodes[i].val < 0.08 || nodes[i + 1].val < 0.08) continue;
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[i + 1].x, nodes[i + 1].y);
        }
        ctx.stroke();

        const sorted = [...nodes].sort((a, b) => b.val - a.val);
        const leadColor = sorted[0]?.color || '#f59e0b';
        const tel = computeAstroTelemetry(items, hrs);

        // Centroid calculation + 24h drift curve
        const centroidAt = (t) => {
            const c = computeAstroTelemetry(items, t);
            if (c.energy < 0.01) return { x: cx, y: cy, energy: 0 };
            const dx = c.vAvg * c.energy * rEcho * 0.80;
            const dy = -(c.aAvg - 0.45) * 1.5 * c.energy * rEcho * 0.80;
            const d = Math.hypot(dx, dy);
            const lim = rFade * 0.82;
            const k = d > lim ? lim / d : 1;
            return { x: cx + dx * k, y: cy + dy * k, energy: c.energy };
        };

        const cNow = centroidAt(hrs);
        if (cNow.energy >= 0.06) {
            ctx.save();
            ctx.setLineDash([2.5, 3.5]);
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            for (let s = 0; s <= 20; s++) {
                const pt = centroidAt(hrs + ((24 - hrs) * s) / 20);
                if (s === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
            }
            ctx.stroke();
            ctx.restore();
        }

        // Solar-Corona Singularity Core
        const pulse = 1 + 0.1 * Math.sin(tRot * 2.2);
        const glowR = isCockpit ? 32 : 24;
        const cg = ctx.createRadialGradient(cx, cy, 1.5, cx, cy, glowR * pulse);
        cg.addColorStop(0, 'rgba(255,255,255,0.96)');
        cg.addColorStop(0.26, hexRgba(leadColor, 0.82));
        cg.addColorStop(0.60, hexRgba(leadColor, 0.16));
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, cy, glowR * pulse, 0, Math.PI * 2);
        ctx.fill();

        if (isCockpit && !reduceMotionQuery?.matches) {
            const rp = (tRot * 0.42) % 1;
            ctx.strokeStyle = hexRgba(leadColor, (1 - rp) * 0.38);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(cx, cy, 9 + rp * 26, 0, Math.PI * 2);
            ctx.stroke();
        }

        const rings = isCockpit
            ? [
                { r: 12, speed: 0.92, span: 1.75, color: 'rgba(255,255,255,0.82)', pearl: '#fff' },
                { r: 17.5, speed: -0.62, span: 1.45, color: hexRgba(leadColor, 0.82), pearl: leadColor },
                { r: 23, speed: 0.36, span: 1.15, color: 'rgba(125,211,252,0.56)', pearl: '#bae6fd' },
            ]
            : [
                { r: 10, speed: 0.9, span: 1.7, color: 'rgba(255,255,255,0.80)', pearl: '#fff' },
                { r: 15, speed: -0.6, span: 1.4, color: hexRgba(leadColor, 0.80), pearl: leadColor },
            ];
        for (const ring of rings) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.strokeStyle = ring.color;
            ctx.lineWidth = isCockpit ? 1.4 : 1.25;
            ctx.lineCap = 'round';
            const b = tRot * ring.speed;
            for (let k = 0; k < 2; k++) {
                const start = b + k * Math.PI;
                const end = start + ring.span;
                ctx.beginPath();
                ctx.arc(0, 0, ring.r, start, end);
                ctx.stroke();
                if (isCockpit) {
                    ctx.fillStyle = ring.pearl;
                    ctx.beginPath();
                    ctx.arc(Math.cos(end) * ring.r, Math.sin(end) * ring.r, 1.7, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, isCockpit ? 4.2 : 3.4, 0, Math.PI * 2);
        ctx.fill();

        // Centroid diamond reticle
        if (cNow.energy >= 0.06) {
            ctx.save();
            ctx.translate(cNow.x, cNow.y);
            ctx.fillStyle = '#fef08a';
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 8;
            const dSz = isCockpit ? 4.4 : 3.6;
            ctx.beginPath();
            ctx.moveTo(0, -dSz);
            ctx.lineTo(dSz, 0);
            ctx.lineTo(0, dSz);
            ctx.lineTo(-dSz, 0);
            ctx.closePath();
            ctx.fill();
            ctx.shadowBlur = 0;
            if (isCockpit && cNow.energy >= 0.08) {
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = 'rgba(254, 240, 138, 0.88)';
                ctx.fillText('心境重心', 0, cNow.y > cy + rEcho * 0.3 ? -12 : 16);
            }
            ctx.restore();
        }

        // Draw stars & collect hits
        const hits = [];
        for (const n of nodes) {
            const isFocus = n.item.id === focusId;
            const alpha = n.val >= 0.30 ? 1 : n.val >= 0.10 ? 0.72 : 0.34;
            const rad = isFocus ? (isCockpit ? 6.2 : 5.4) : (n.val >= 0.30 ? (isCockpit ? 4.5 : 4.0) : 3.0);

            if (isFocus) {
                ctx.strokeStyle = hexRgba(n.color, 0.62);
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(n.x, n.y, rad + 5, 0, Math.PI * 2);
                ctx.stroke();
            }

            const g = ctx.createRadialGradient(n.x, n.y, 0.5, n.x, n.y, rad * 3.1);
            g.addColorStop(0, hexRgba(n.color, 0.86 * alpha));
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(n.x, n.y, rad * 3.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = n.color;
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(n.x, n.y, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            if (isFocus) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(n.x, n.y, isCockpit ? 2.2 : 1.9, 0, Math.PI * 2);
                ctx.fill();
            }

            hits.push({ id: n.item.id, x: n.x, y: n.y, r: Math.max(14, rad + 9) });
        }

        // Labels: cockpit uses wide collision-spaced leader-line callouts; inline uses crisp focused badge
        if (isCockpit && w >= 520) {
            const sideSpace = cx - rFade - 28;
            if (sideSpace >= 100) {
                const tagW = Math.min(200, Math.max(118, sideSpace - 14));
                const tagH = 24;
                const minGap = 32;
                const maxChars = Math.max(6, Math.floor((tagW - 54) / 11));
                const layoutSide = (sideNodes, isRight) => {
                    const placed = sideNodes.slice().sort((a, b) => a.y - b.y).map((n) => ({ n, ly: Math.max(46, Math.min(h - 32, n.y)) }));
                    for (let i = 1; i < placed.length; i++) {
                        if (placed[i].ly - placed[i - 1].ly < minGap) placed[i].ly = placed[i - 1].ly + minGap;
                    }
                    const overflow = placed.length > 0 ? placed[placed.length - 1].ly - (h - 26) : 0;
                    if (overflow > 0) {
                        for (const p of placed) p.ly = Math.max(44, p.ly - overflow);
                    }
                    for (const { n, ly } of placed) {
                        const isFocus = n.item.id === focusId;
                        const tx = isRight ? Math.min(w - tagW - 14, cx + rFade + 22) : Math.max(14, cx - rFade - 22 - tagW);
                        const ty = ly - tagH / 2;
                        const elbowX = isRight ? tx - 10 : tx + tagW + 10;

                        ctx.strokeStyle = hexRgba(n.color, isFocus ? 0.85 : 0.36);
                        ctx.lineWidth = isFocus ? 1.3 : 1;
                        ctx.beginPath();
                        ctx.moveTo(n.x, n.y);
                        ctx.lineTo(elbowX, ly);
                        ctx.lineTo(isRight ? tx : tx + tagW, ly);
                        ctx.stroke();

                        ctx.fillStyle = isFocus ? 'rgba(15, 23, 42, 0.94)' : 'rgba(9, 14, 28, 0.80)';
                        ctx.strokeStyle = hexRgba(n.color, isFocus ? 0.92 : 0.38);
                        ctx.lineWidth = isFocus ? 1.3 : 1;
                        ctx.beginPath();
                        if (typeof ctx.roundRect === 'function') ctx.roundRect(tx, ty, tagW, tagH, 7);
                        else ctx.rect(tx, ty, tagW, tagH);
                        ctx.fill();
                        ctx.stroke();

                        const short = n.item.moodLabel.length > maxChars ? `${n.item.moodLabel.slice(0, maxChars)}…` : n.item.moodLabel;
                        ctx.font = '11px sans-serif';
                        ctx.textAlign = 'left';
                        ctx.fillStyle = '#f1f5f9';
                        ctx.fillText(short, tx + 9, ly + 4);
                        ctx.font = '11px monospace';
                        ctx.textAlign = 'right';
                        ctx.fillStyle = n.color;
                        ctx.fillText(`${Math.round(n.val * 100)}%`, tx + tagW - 9, ly + 4);
                    }
                };
                layoutSide(nodes.filter((n) => n.x < cx), false);
                layoutSide(nodes.filter((n) => n.x >= cx), true);
            }
        } else {
            const focusedNode = nodes.find((n) => n.item.id === focusId) || nodes[0];
            if (focusedNode) {
                const short = focusedNode.item.moodLabel.length > 9
                    ? `${focusedNode.item.moodLabel.slice(0, 9)}…`
                    : focusedNode.item.moodLabel;
                const labelText = `${short} ${Math.round(focusedNode.val * 100)}%`;
                ctx.font = '10.5px sans-serif';
                const tw = ctx.measureText(labelText).width + 12;
                const lx = Math.max(8, Math.min(w - tw - 8, focusedNode.x > cx ? focusedNode.x - tw - 10 : focusedNode.x + 10));
                const ly = Math.max(22, Math.min(h - 24, focusedNode.y - 9));
                ctx.fillStyle = 'rgba(9, 14, 28, 0.90)';
                ctx.strokeStyle = hexRgba(focusedNode.color, 0.82);
                ctx.lineWidth = 1;
                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') ctx.roundRect(lx, ly, tw, 18, 6);
                else ctx.rect(lx, ly, tw, 18);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#f8fafc';
                ctx.textAlign = 'left';
                ctx.fillText(labelText, lx + 6, ly + 12.5);
            }
        }

        // Corner brackets & telemetry HUD
        const m = isCockpit ? 10 : 7;
        const len = isCockpit ? 13 : 9;
        ctx.strokeStyle = 'rgba(245, 196, 105, 0.54)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
        ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
        ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
        ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
        ctx.stroke();

        ctx.font = isCockpit ? '11px monospace' : '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.90)';
        ctx.fillText(isCockpit ? `AST-V8 // T+${hrs.toFixed(1)}H` : `T+${hrs.toFixed(0)}H`, isCockpit ? 18 : 14, isCockpit ? 24 : 18);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(186, 230, 253, 0.86)';
        const vStr = `${tel.vAvg >= 0 ? '+' : ''}${tel.vAvg.toFixed(2)}`;
        ctx.fillText(
            isCockpit ? `暖意 ${vStr} · 起伏 ${tel.aAvg.toFixed(2)} · 燃${tel.activeCount} 余${tel.echoCount}` : `燃${tel.activeCount} 余${tel.echoCount}`,
            w - (isCockpit ? 18 : 14),
            isCockpit ? 24 : 18,
        );

        return hits;
    }

    function drawAstroFrame() {
        if (!astroCanvasEl || !astroStageEl) return;
        astroHitNodes = paintAstrolabeCanvas(astroCanvasEl, astroStageEl, 'inline');
    }

    function drawCockpitFrame() {
        if (!cockpitCanvasEl || !cockpitStageEl) return;
        cockpitHitNodes = paintAstrolabeCanvas(cockpitCanvasEl, cockpitStageEl, 'cockpit');
    }

    function astroStep(ts) {
        if (disposed || !expanded || !astroCanvasEl || groupEl?.hidden || !isSidePaneShown() || document.hidden || cockpitOpen) {
            stopAstroLoop();
            return;
        }
        if (!astroLastTs) astroLastTs = ts;
        const dt = Math.min(0.05, (ts - astroLastTs) / 1000);
        astroLastTs = ts;
        astroAnimTime += dt;
        drawAstroFrame();
        astroRaf = requestAnimationFrame(astroStep);
    }

    function syncAstroLoop() {
        const items = getAstroAffects();
        const shouldDraw = !disposed && expanded && !groupEl?.hidden && items.length > 0 && Boolean(astroCanvasEl);
        if (!shouldDraw) {
            stopAstroLoop();
            return;
        }
        resizeAstroCanvas();
        drawAstroFrame();
        if (reduceMotionQuery?.matches || !isSidePaneShown() || document.hidden || cockpitOpen) {
            stopAstroLoop();
            return;
        }
        if (!astroRaf) {
            astroRaf = requestAnimationFrame(astroStep);
        }
    }

    function stopCockpitLoop() {
        if (cockpitRaf) {
            cancelAnimationFrame(cockpitRaf);
            cockpitRaf = 0;
        }
        cockpitLastTs = 0;
    }

    function cockpitStep(ts) {
        if (disposed || !cockpitOpen || !cockpitCanvasEl || document.hidden) {
            stopCockpitLoop();
            return;
        }
        if (!cockpitLastTs) cockpitLastTs = ts;
        const dt = Math.min(0.05, (ts - cockpitLastTs) / 1000);
        cockpitLastTs = ts;
        astroAnimTime += dt;
        if (cockpitPlaying) {
            astroHours = astroHours + dt * 2.4;
            if (astroHours > 24) astroHours = 0;
            renderCockpitHud();
            syncAstroSelectionUi();
        }
        drawCockpitFrame();
        cockpitRaf = requestAnimationFrame(cockpitStep);
    }

    function syncCockpitLoop() {
        if (disposed || !cockpitOpen || !cockpitCanvasEl) {
            stopCockpitLoop();
            return;
        }
        resizeCanvasToStage(cockpitCanvasEl, cockpitStageEl, 300, 300);
        drawCockpitFrame();
        if (reduceMotionQuery?.matches && !cockpitPlaying) {
            stopCockpitLoop();
            return;
        }
        if (!cockpitRaf) {
            cockpitRaf = requestAnimationFrame(cockpitStep);
        }
    }

    function renderCockpitHud() {
        if (!cockpitOpen || !cockpitRefs) return;
        const items = getAstroAffects();
        const agentId = activeFocus?.agentId || resolveTargetName(agentsList);

        // Topbar members
        cockpitRefs.membersWrap.replaceChildren();
        for (const m of agentsList) {
            const btn = el('button', 'vcp-as-cockpit-member');
            btn.type = 'button';
            const tone = TONE_COLORS[m.multimodal?.warmthHint] || TONE_COLORS.neutral;
            btn.style.setProperty('--m-tone', tone);
            btn.classList.toggle('is-active', m.name === agentId);
            const dot = el('span', 'vcp-as-cockpit-member-dot');
            dot.style.background = tone;
            btn.append(dot, el('span', '', m.name));
            btn.addEventListener('click', () => {
                if (m.name === currentChatName) peekAgentName = '';
                else peekAgentName = m.name;
                astroFocusId = null;
                astroHoverId = null;
                void refreshData({ force: false, onlyTarget: m.name });
            });
            cockpitRefs.membersWrap.appendChild(btn);
        }

        // Controls state
        cockpitRefs.playBtn.classList.toggle('is-playing', cockpitPlaying);
        cockpitRefs.playBtn.textContent = cockpitPlaying ? '⏸ 暂停' : '▶ 星轨推演';
        cockpitRefs.slider.value = String(astroHours.toFixed(1));
        cockpitRefs.timeLabel.textContent = astroHours < 0.05 ? '此刻' : `+${astroHours.toFixed(1)}h`;
        for (const tb of cockpitRefs.tickBtns) {
            const hVal = Number(tb.dataset.h);
            tb.classList.toggle('is-active', Math.abs(astroHours - hVal) < 0.25);
        }

        // Telemetry metrics
        const tel = computeAstroTelemetry(items, astroHours);
        cockpitRefs.valNum.textContent = `${tel.vAvg >= 0 ? '+' : ''}${tel.vAvg.toFixed(2)}`;
        cockpitRefs.valFill.style.width = `${Math.max(4, Math.min(100, Math.round(((tel.vAvg + 1) / 2) * 100)))}%`;
        cockpitRefs.aroNum.textContent = tel.aAvg.toFixed(2);
        cockpitRefs.aroFill.style.width = `${Math.max(4, Math.min(100, Math.round(tel.aAvg * 100)))}%`;
        cockpitRefs.countNum.textContent = `${tel.activeCount} / ${tel.echoCount}`;
        const quadText = quadrantLabel({
            dominantMood: items[0]?.moodLabel || '平静',
            intensity: tel.energy,
            valence: tel.vAvg,
            arousal: tel.aAvg,
        });
        cockpitRefs.centroidText.textContent = `心境重心：${quadText}`;

        // Focused mood card
        cockpitRefs.focusCard.replaceChildren();
        cockpitRefs.listWrap.replaceChildren();
        if (items.length === 0) {
            cockpitRefs.focusCard.style.setProperty('--focus-tone', '#94a3b8');
            cockpitRefs.focusCard.appendChild(el('div', 'vcp-as-hud-empty', '此刻心境平和，暂无显著波动'));
            return;
        }
        const focusId = astroHoverId || astroFocusId || items[0].id;
        const focused = items.find((a) => a.id === focusId) || items[0];
        const fColor = affectColor(focused);
        const fVal = astroValAt(focused, astroHours);
        const fPct = Math.round(fVal * 100);
        const fStage = fVal >= 0.30 ? '在燃' : fVal >= 0.10 ? '余韵' : '已平复';

        cockpitRefs.focusCard.style.setProperty('--focus-tone', fColor);
        const fHead = el('div', 'vcp-as-hud-focus-head');
        const fDot = el('span', 'vcp-as-hud-focus-dot');
        fDot.style.background = fColor;
        fDot.style.boxShadow = `0 0 10px ${fColor}`;
        const fTitle = el('span', 'vcp-as-hud-focus-title', focused.moodLabel);
        const fPctEl = el('span', 'vcp-as-hud-focus-pct', `${fPct}%`);
        fPctEl.style.color = fColor;
        fHead.append(fDot, fTitle, fPctEl);
        cockpitRefs.focusCard.appendChild(fHead);

        if (focused.reason) {
            cockpitRefs.focusCard.appendChild(el('p', 'vcp-as-hud-focus-reason', focused.reason));
        }
        const fPills = el('div', 'vcp-as-hud-pills');
        fPills.append(
            el('span', 'vcp-as-hud-pill', fStage),
            el('span', 'vcp-as-hud-pill', `t½ ${focused.halfLifeHours}h`),
            el('span', 'vcp-as-hud-pill', `暖 ${focused.valence >= 0 ? '+' : ''}${focused.valence.toFixed(2)}`),
        );
        cockpitRefs.focusCard.appendChild(fPills);

        // Star list
        for (const a of items) {
            const row = el('button', 'vcp-as-hud-row');
            row.type = 'button';
            const c = affectColor(a);
            const pct = Math.max(0, Math.min(100, Math.round(astroValAt(a, astroHours) * 100)));
            row.style.setProperty('--star-tone', c);
            row.classList.toggle('is-focused', a.id === focused.id);

            const dot = el('span', 'vcp-as-affect-dot');
            dot.style.background = c;
            dot.style.boxShadow = `0 0 6px ${c}`;
            const nm = el('span', 'vcp-as-affect-name', a.moodLabel);
            const trk = el('div', 'vcp-as-affect-track');
            const fl = el('div', 'vcp-as-affect-fill');
            fl.style.width = `${Math.max(pct > 0 ? 3 : 0, pct)}%`;
            fl.style.background = c;
            trk.appendChild(fl);
            const pc = el('span', 'vcp-as-affect-pct', `${pct}%`);
            row.append(dot, nm, trk, pc);
            row.addEventListener('click', () => {
                astroFocusId = a.id;
                renderCockpitHud();
                drawCockpitFrame();
                syncAstroSelectionUi();
            });
            row.addEventListener('pointerenter', () => {
                astroHoverId = a.id;
                renderCockpitHud();
                drawCockpitFrame();
            });
            row.addEventListener('pointerleave', () => {
                if (astroHoverId === a.id) {
                    astroHoverId = null;
                    renderCockpitHud();
                    drawCockpitFrame();
                }
            });
            cockpitRefs.listWrap.appendChild(row);
        }
    }

    function closeCockpitModal() {
        cockpitOpen = false;
        cockpitPlaying = false;
        stopCockpitLoop();
        if (cockpitResizeObs) {
            cockpitResizeObs.disconnect();
            cockpitResizeObs = null;
        }
        if (cockpitKeyHandler) {
            document.removeEventListener('keydown', cockpitKeyHandler);
            cockpitKeyHandler = null;
        }
        cockpitMaskEl?.remove();
        cockpitMaskEl = null;
        cockpitCanvasEl = null;
        cockpitStageEl = null;
        cockpitRefs = null;
        cockpitHitNodes = [];
        syncAstroLoop();
    }

    function openCockpitModal() {
        if (disposed) return;
        if (cockpitOpen) {
            renderCockpitHud();
            syncCockpitLoop();
            return;
        }
        cockpitOpen = true;
        stopAstroLoop();

        const mask = el('div', 'vcp-as-cockpit-mask');
        mask.setAttribute('role', 'dialog');
        mask.setAttribute('aria-modal', 'true');
        mask.setAttribute('aria-label', '全息心域星盘座舱');
        mask.addEventListener('click', (e) => {
            if (e.target === mask) closeCockpitModal();
        });

        const dialog = el('div', 'vcp-as-cockpit-dialog');
        const topbar = el('div', 'vcp-as-cockpit-topbar');
        const brand = el('div', 'vcp-as-cockpit-brand');
        const title = el('h2', 'vcp-as-cockpit-title');
        title.append(el('span', 'vcp-as-cockpit-title-dot'), el('span', '', '全息心域星盘'));
        const membersWrap = el('div', 'vcp-as-cockpit-members');
        brand.append(title, membersWrap);

        const controls = el('div', 'vcp-as-cockpit-controls');
        const playBtn = el('button', 'vcp-as-cockpit-play', '▶ 星轨推演');
        playBtn.type = 'button';
        playBtn.addEventListener('click', () => {
            cockpitPlaying = !cockpitPlaying;
            renderCockpitHud();
            syncCockpitLoop();
        });

        const ticksWrap = el('div', 'vcp-as-cockpit-ticks');
        const tickBtns = [];
        for (const h of [0, 6, 12, 24]) {
            const tb = el('button', 'vcp-as-cockpit-tick', h === 0 ? '此刻' : `+${h}h`);
            tb.type = 'button';
            tb.dataset.h = String(h);
            tb.addEventListener('click', () => {
                cockpitPlaying = false;
                astroHours = h;
                renderCockpitHud();
                drawCockpitFrame();
                syncAstroSelectionUi();
            });
            ticksWrap.appendChild(tb);
            tickBtns.push(tb);
        }

        const slider = el('input', 'vcp-as-cockpit-slider');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '24';
        slider.step = '0.5';
        slider.value = String(astroHours);
        slider.setAttribute('aria-label', '推演小时');
        slider.addEventListener('input', () => {
            cockpitPlaying = false;
            astroHours = Number(slider.value) || 0;
            renderCockpitHud();
            drawCockpitFrame();
            syncAstroSelectionUi();
        });

        const timeLabel = el('span', 'vcp-as-cockpit-time', '此刻');
        const mgrBtn = el('button', 'vcp-as-cockpit-link', '管理端 ↗');
        mgrBtn.type = 'button';
        mgrBtn.addEventListener('click', () => {
            openExternalManager(activeFocus?.agentId || resolveTargetName(agentsList), 'mood');
        });
        const closeBtn = el('button', 'vcp-as-cockpit-close', '×');
        closeBtn.type = 'button';
        closeBtn.title = '关闭（Esc）';
        closeBtn.setAttribute('aria-label', '关闭全息心域星盘');
        closeBtn.addEventListener('click', closeCockpitModal);

        controls.append(playBtn, ticksWrap, slider, timeLabel, mgrBtn, closeBtn);
        topbar.append(brand, controls);

        const body = el('div', 'vcp-as-cockpit-body');
        const stage = el('div', 'vcp-as-cockpit-stage');
        const canvas = el('canvas', 'vcp-as-cockpit-canvas');
        const findHit = (e) => {
            const rect = canvas.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            for (const n of cockpitHitNodes) {
                if (Math.hypot(mx - n.x, my - n.y) <= n.r) return n.id;
            }
            return null;
        };
        canvas.addEventListener('pointermove', (e) => {
            const hit = findHit(e);
            canvas.style.cursor = hit ? 'pointer' : 'crosshair';
            if (hit !== astroHoverId) {
                astroHoverId = hit;
                renderCockpitHud();
                drawCockpitFrame();
            }
        });
        canvas.addEventListener('pointerleave', () => {
            if (astroHoverId) {
                astroHoverId = null;
                renderCockpitHud();
                drawCockpitFrame();
            }
        });
        canvas.addEventListener('click', (e) => {
            const hit = findHit(e);
            if (hit) {
                astroFocusId = hit;
                renderCockpitHud();
                drawCockpitFrame();
                syncAstroSelectionUi();
            }
        });
        stage.appendChild(canvas);

        const hud = el('div', 'vcp-as-cockpit-hud');
        const metrics = el('div', 'vcp-as-hud-metrics');

        const mVal = el('div', 'vcp-as-hud-metric');
        const valNum = el('span', 'vcp-as-hud-metric-val', '+0.00');
        const valTrk = el('div', 'vcp-as-hud-mini-track');
        const valFill = el('div', 'vcp-as-hud-mini-fill is-valence');
        valTrk.appendChild(valFill);
        mVal.append(el('span', 'vcp-as-hud-metric-lbl', '暖意'), valNum, valTrk);

        const mAro = el('div', 'vcp-as-hud-metric');
        const aroNum = el('span', 'vcp-as-hud-metric-val', '0.30');
        const aroTrk = el('div', 'vcp-as-hud-mini-track');
        const aroFill = el('div', 'vcp-as-hud-mini-fill is-arousal');
        aroTrk.appendChild(aroFill);
        mAro.append(el('span', 'vcp-as-hud-metric-lbl', '起伏'), aroNum, aroTrk);

        const mCnt = el('div', 'vcp-as-hud-metric');
        const countNum = el('span', 'vcp-as-hud-metric-val', '0 / 0');
        mCnt.append(el('span', 'vcp-as-hud-metric-lbl', '在燃 / 余韵'), countNum);
        metrics.append(mVal, mAro, mCnt);

        const centroid = el('div', 'vcp-as-hud-centroid');
        const centroidText = el('span', '', '心境重心：平和');
        centroid.append(el('span', 'vcp-as-centroid-gem'), centroidText);

        const focusCard = el('div', 'vcp-as-hud-focus');
        const listWrap = el('div', 'vcp-as-hud-list');
        hud.append(metrics, centroid, focusCard, listWrap);

        body.append(stage, hud);
        dialog.append(topbar, body);
        mask.appendChild(dialog);
        document.body.appendChild(mask);

        cockpitMaskEl = mask;
        cockpitStageEl = stage;
        cockpitCanvasEl = canvas;
        cockpitRefs = {
            membersWrap,
            playBtn,
            tickBtns,
            slider,
            timeLabel,
            valNum,
            valFill,
            aroNum,
            aroFill,
            countNum,
            centroidText,
            focusCard,
            listWrap,
        };

        cockpitKeyHandler = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeCockpitModal();
            }
        };
        document.addEventListener('keydown', cockpitKeyHandler);

        if (typeof ResizeObserver !== 'undefined') {
            cockpitResizeObs = new ResizeObserver(() => {
                resizeCanvasToStage(cockpitCanvasEl, cockpitStageEl, 300, 300);
                drawCockpitFrame();
            });
            cockpitResizeObs.observe(stage);
        }

        renderCockpitHud();
        requestAnimationFrame(() => syncCockpitLoop());
    }

    function renderDrawer(focus) {
        const container = refs.drawerContent;
        stopAstroLoop();
        if (astroResizeObs) {
            astroResizeObs.disconnect();
            astroResizeObs = null;
        }
        astroCanvasEl = null;
        astroStageEl = null;
        astroTickBtns = [];
        astroAffectRowMap = new Map();
        astroReasonEl = null;
        astroHitNodes = [];
        container.replaceChildren();
        const agentId = focus.agentId;

        // 1. Affects + Live Mini-Astrolabe
        const allAffects = [...(focus.affects?.active || []), ...(focus.affects?.echo || [])].slice(0, 6);
        if (astroFocusId && !allAffects.some((a) => a.id === astroFocusId)) {
            astroFocusId = null;
        }
        const affSec = el('div', 'vcp-as-section');
        const affHead = el('div', 'vcp-as-sec-head');
        affHead.appendChild(el('span', 'vcp-as-sec-title', '此刻心境'));
        if (allAffects.length > 0) {
            const ticksWrap = el('div', 'vcp-as-astro-ticks');
            for (const h of [0, 6, 12, 24]) {
                const tb = el('button', 'vcp-as-tick-btn', h === 0 ? '此刻' : `+${h}h`);
                tb.type = 'button';
                tb.dataset.astroHour = String(h);
                tb.classList.toggle('is-active', astroHours === h);
                tb.addEventListener('click', (e) => {
                    e.stopPropagation();
                    astroHours = h;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                });
                ticksWrap.appendChild(tb);
                astroTickBtns.push(tb);
            }
            affHead.appendChild(ticksWrap);
        }
        affSec.appendChild(affHead);

        if (allAffects.length === 0) {
            affSec.appendChild(el('div', 'vcp-as-empty-line', '此刻心境平和，暂无显著波动'));
        } else {
            const astroWrap = el('div', 'vcp-as-astro-wrap');
            const stage = el('div', 'vcp-as-astro-stage');
            const canvas = el('canvas', 'vcp-as-astro-canvas');
            const findHit = (e) => {
                const rect = canvas.getBoundingClientRect();
                const mx = e.clientX - rect.left;
                const my = e.clientY - rect.top;
                for (const n of astroHitNodes) {
                    if (Math.hypot(mx - n.x, my - n.y) <= n.r) return n.id;
                }
                return null;
            };
            canvas.addEventListener('pointermove', (e) => {
                const hit = findHit(e);
                canvas.style.cursor = hit ? 'pointer' : 'crosshair';
                if (hit !== astroHoverId) {
                    astroHoverId = hit;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                }
            });
            canvas.addEventListener('pointerleave', () => {
                if (astroHoverId) {
                    astroHoverId = null;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                }
            });
            canvas.addEventListener('click', (e) => {
                e.stopPropagation();
                const hit = findHit(e);
                if (hit) {
                    astroFocusId = hit;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                }
            });
            canvas.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                openCockpitModal();
            });
            stage.appendChild(canvas);

            const expandBtn = el('button', 'vcp-as-astro-expand-btn', '⤢ 星舱');
            expandBtn.type = 'button';
            expandBtn.title = '展开大屏全息心域星盘座舱';
            expandBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openCockpitModal();
            });
            stage.appendChild(expandBtn);

            astroWrap.appendChild(stage);
            astroStageEl = stage;
            astroCanvasEl = canvas;

            const reasonBox = el('p', 'vcp-as-affect-reason');
            astroWrap.appendChild(reasonBox);
            astroReasonEl = reasonBox;
            affSec.appendChild(astroWrap);

            for (const a of allAffects.slice(0, 4)) {
                const row = el('button', 'vcp-as-affect-row');
                row.type = 'button';
                const color = affectColor(a);
                row.style.setProperty('--row-tone', color);
                const dot = el('span', 'vcp-as-affect-dot');
                dot.style.background = color;
                dot.style.boxShadow = `0 0 6px ${color}`;
                const name = el('span', 'vcp-as-affect-name', a.moodLabel || a.mood_label || a.kind);
                const track = el('div', 'vcp-as-affect-track');
                const fill = el('div', 'vcp-as-affect-fill');
                fill.style.background = color;
                track.appendChild(fill);
                const pctEl = el('span', 'vcp-as-affect-pct', '0%');
                row.append(dot, name, track, pctEl);
                row.addEventListener('click', (e) => {
                    e.stopPropagation();
                    astroFocusId = a.id;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                });
                row.addEventListener('pointerenter', () => {
                    astroHoverId = a.id;
                    syncAstroSelectionUi();
                    drawAstroFrame();
                });
                row.addEventListener('pointerleave', () => {
                    if (astroHoverId === a.id) {
                        astroHoverId = null;
                        syncAstroSelectionUi();
                        drawAstroFrame();
                    }
                });
                astroAffectRowMap.set(a.id, { row, fill, pct: pctEl });
                affSec.appendChild(row);
            }

            syncAstroSelectionUi();
            if (typeof ResizeObserver !== 'undefined') {
                astroResizeObs = new ResizeObserver(() => {
                    resizeAstroCanvas();
                    drawAstroFrame();
                });
                astroResizeObs.observe(stage);
            }
            requestAnimationFrame(() => syncAstroLoop());
        }
        container.appendChild(affSec);

        // 2. Open threads
        const threads = Array.isArray(focus.threads) ? focus.threads.slice(0, 3) : [];
        if (threads.length > 0) {
            const thrSec = el('div', 'vcp-as-section');
            const thrHead = el('div', 'vcp-as-sec-head');
            thrHead.appendChild(el('span', 'vcp-as-sec-title', '心里惦记'));
            const thrJump = el('button', 'vcp-as-sec-link', '管理 ↗');
            thrJump.type = 'button';
            thrJump.addEventListener('click', () => openExternalManager(agentId, 'threads'));
            thrHead.appendChild(thrJump);
            thrSec.appendChild(thrHead);
            for (const t of threads) {
                const row = el('div', 'vcp-as-item-row');
                const badge = el('span', 'vcp-as-kind-badge', THREAD_KIND_LABELS[t.kind] || '惦记');
                const text = el('span', 'vcp-as-item-text', t.title || t.summary || '待跟进事项');
                if (t.summary) text.title = t.summary;
                row.append(badge, text);
                thrSec.appendChild(row);
            }
            container.appendChild(thrSec);
        }

        // 3. Pills / Leisure / Latest Work / Milestones
        const pills = Array.isArray(focus.pills) ? focus.pills : [];
        const milestones = Array.isArray(focus.upcomingMilestones) ? focus.upcomingMilestones : [];
        if (pills.length > 0 || focus.latestLeisure || focus.latestWork || milestones.length > 0) {
            const extraSec = el('div', 'vcp-as-section');
            extraSec.appendChild(el('span', 'vcp-as-sec-title', '药盒与近况'));
            for (const p of pills.slice(0, 2)) {
                const row = el('div', 'vcp-as-item-row');
                row.append(el('span', 'vcp-as-kind-badge is-indigo', '药盒'), el('span', 'vcp-as-item-text', p.text));
                extraSec.appendChild(row);
            }
            for (const m of milestones.slice(0, 1)) {
                const row = el('div', 'vcp-as-item-row');
                const dayHint = m.daysDiff === 0 ? '今天' : m.daysDiff > 0 ? `${m.daysDiff}天后` : `${Math.abs(m.daysDiff)}天前`;
                row.append(
                    el('span', 'vcp-as-kind-badge is-rose', dayHint),
                    el('span', 'vcp-as-item-text', m.title),
                );
                extraSec.appendChild(row);
            }
            if (focus.latestLeisure?.summary) {
                const row = el('div', 'vcp-as-item-row');
                const lbl = LEISURE_MODE_LABELS[focus.latestLeisure.mode] || '闲暇';
                row.append(el('span', 'vcp-as-kind-badge is-emerald', lbl), el('span', 'vcp-as-item-text', focus.latestLeisure.summary));
                extraSec.appendChild(row);
            } else if (focus.latestWork?.title) {
                const row = el('div', 'vcp-as-item-row');
                row.append(el('span', 'vcp-as-kind-badge is-emerald', '作品'), el('span', 'vcp-as-item-text', focus.latestWork.title));
                extraSec.appendChild(row);
            }
            container.appendChild(extraSec);
        }

        // 4. Footer launcher (single clean action)
        const foot = el('div', 'vcp-as-drawer-foot');
        const extBtn = el('button', 'vcp-as-foot-btn is-primary', '打开完整管理端 ↗');
        extBtn.type = 'button';
        extBtn.addEventListener('click', () => openExternalManager(agentId, 'mood'));
        foot.appendChild(extBtn);
        container.appendChild(foot);
    }

    function renderCard() {
        if (!groupEl || !refs || agentsList.length === 0) {
            hideCard();
            return;
        }
        groupEl.hidden = false;

        const targetName = resolveTargetName(agentsList);
        const overviewRow = agentsList.find((a) => a.name === targetName) || agentsList[0];
        const focus = (activeFocus && activeFocus.agentId === targetName) ? activeFocus : {
            agentId: overviewRow.name,
            paused: overviewRow.paused,
            multimodal: normalizeMultimodal(overviewRow.multimodal, []),
            affects: { active: [], echo: [] },
            threads: [],
            pills: [],
            upcomingMilestones: [],
            latestLeisure: null,
            latestWork: null,
        };

        const isPeeking = Boolean(peekAgentName && peekAgentName === focus.agentId && peekAgentName !== currentChatName);
        const matchedChat = Boolean(currentChatName && currentChatName === focus.agentId);
        refs.targetTag.classList.toggle('is-peek', isPeeking);
        if (isPeeking) {
            refs.targetTag.textContent = `预览 ${focus.agentId} ×`;
            refs.targetTag.title = '点击回到当前聊天对象';
        } else if (matchedChat) {
            refs.targetTag.textContent = `· ${focus.agentId}`;
            refs.targetTag.title = '正跟随当前聊天对象';
        } else {
            refs.targetTag.textContent = `· ${focus.agentId}`;
            refs.targetTag.title = '点击下方脉冲条可切换成员';
        }

        const mm = focus.multimodal;
        refs.card.setAttribute('data-tone', mm.warmthHint || 'neutral');
        refs.card.classList.toggle('is-paused', Boolean(focus.paused));
        refs.card.classList.toggle('is-expanded', expanded);
        refs.summaryBtn.setAttribute('aria-expanded', String(expanded));

        refs.moodTitle.textContent = focus.paused ? `${mm.dominantMood}（已暂停）` : mm.dominantMood;
        refs.quadChip.textContent = quadrantLabel(mm);

        const vPct = Math.round(((mm.valence + 1) / 2) * 100);
        const aPct = Math.round(mm.arousal * 100);
        refs.valFill.style.width = `${Math.max(4, Math.min(100, vPct))}%`;
        refs.valNum.textContent = `${mm.valence >= 0 ? '+' : ''}${mm.valence.toFixed(2)}`;
        refs.aroFill.style.width = `${Math.max(4, Math.min(100, aPct))}%`;
        refs.aroNum.textContent = mm.arousal.toFixed(2);

        // Compact status pills on top-right
        refs.miniBadges.replaceChildren();
        const pillCnt = overviewRow.pendingPillsCount || focus.pills.length || 0;
        const thrCnt = overviewRow.openThreadsCount || focus.threads.length || 0;
        const msCnt = overviewRow.upcomingMilestonesCount || focus.upcomingMilestones.length || 0;
        if (pillCnt > 0) {
            const p = el('span', 'vcp-as-mini-pill is-indigo', `药${pillCnt}`);
            p.title = `${pillCnt} 条待触发单轮提醒`;
            refs.miniBadges.appendChild(p);
        }
        if (msCnt > 0) {
            const m = el('span', 'vcp-as-mini-pill is-rose', `礼${msCnt}`);
            m.title = `${msCnt} 个临近纪念日`;
            refs.miniBadges.appendChild(m);
        }
        if (thrCnt > 0 && pillCnt === 0 && msCnt === 0) {
            const t = el('span', 'vcp-as-mini-pill', `记${thrCnt}`);
            t.title = `${thrCnt} 件惦记的事`;
            refs.miniBadges.appendChild(t);
        }

        // Whisper line
        const topAffect = focus.affects.active[0] || focus.affects.echo[0] || null;
        const topThread = focus.threads[0] || null;
        if (topAffect?.reason) {
            refs.whisper.textContent = topAffect.reason;
            refs.whisper.hidden = false;
        } else if (topThread?.title) {
            refs.whisper.textContent = `惦记：${topThread.title}`;
            refs.whisper.hidden = false;
        } else if (focus.latestLeisure?.summary) {
            refs.whisper.textContent = `近况：${focus.latestLeisure.summary}`;
            refs.whisper.hidden = false;
        } else {
            refs.whisper.hidden = true;
        }

        renderDrawer(focus);
        if (cockpitOpen) {
            renderCockpitHud();
            syncCockpitLoop();
        }

        // Family pulse strip
        refs.familyStrip.replaceChildren();
        if (agentsList.length > 1) {
            refs.familyStrip.hidden = false;
            for (const member of agentsList) {
                const chip = el('button', 'vcp-as-chip');
                chip.type = 'button';
                const mTone = TONE_COLORS[member.multimodal?.warmthHint] || TONE_COLORS.neutral;
                chip.style.setProperty('--chip-tone', mTone);
                chip.classList.toggle('is-active', member.name === focus.agentId);
                chip.classList.toggle('is-paused', Boolean(member.paused));
                chip.title = `${member.name} · ${member.multimodal?.dominantMood || '平静'} · 惦记 ${member.openThreadsCount || 0}`;

                const dot = el('span', 'vcp-as-chip-dot');
                dot.style.background = mTone;
                chip.append(dot, el('span', '', member.name));
                if ((member.pendingPillsCount || 0) > 0) {
                    chip.appendChild(el('span', 'vcp-as-chip-count', `·${member.pendingPillsCount}`));
                }
                chip.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (member.name === currentChatName) peekAgentName = '';
                    else peekAgentName = member.name;
                    void refreshData({ force: false, onlyTarget: member.name });
                });
                refs.familyStrip.appendChild(chip);
            }
        } else {
            refs.familyStrip.hidden = true;
        }
    }

    function scheduleRefresh(delayMs = STREAM_DEBOUNCE_MS, force = true) {
        if (disposed) return;
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
            if (!disposed) void refreshData({ force });
        }, delayMs);
    }

    function attachObservers() {
        const header = document.getElementById('currentChatAgentName');
        if (header) {
            currentChatName = readChatAgentName();
            headerObserver = new MutationObserver(() => {
                if (disposed) return;
                const next = readChatAgentName();
                if (next === currentChatName) return;
                currentChatName = next;
                peekAgentName = '';
                void refreshData({ force: false, onlyTarget: next });
            });
            headerObserver.observe(header, {
                attributes: true,
                attributeFilter: ['data-capsule-title', 'data-classic-title'],
                childList: true,
                characterData: true,
                subtree: true,
            });
        }

        const pane = document.getElementById('vcpSidePane');
        if (pane) {
            let wasShown = isSidePaneShown();
            paneObserver = new MutationObserver(() => {
                if (disposed) return;
                const shown = isSidePaneShown();
                if (shown && !wasShown) {
                    syncAstroLoop();
                    if (Date.now() - lastFetchAt > STALE_VISIBLE_MS) {
                        void refreshData({ force: true });
                    }
                } else if (!shown && wasShown) {
                    stopAstroLoop();
                }
                wasShown = shown;
            });
            paneObserver.observe(pane, {
                attributes: true,
                attributeFilter: ['aria-hidden', 'class'],
            });
        }

        if (typeof window.chatAPI?.onVCPStreamEvent === 'function') {
            unsubStream = window.chatAPI.onVCPStreamEvent((evt) => {
                if (disposed || !evt) return;
                if (evt.type === 'end') {
                    detailCache.delete(currentChatName);
                    scheduleRefresh(STREAM_DEBOUNCE_MS, true);
                }
            });
        }
    }

    function tryMount(attempts = 0) {
        if (disposed) return;
        const toolsSection = document.querySelector('#sidePaneViewLauncher section[data-launcher-section="tools"]');
        if (!toolsSection) {
            if (attempts < 40) {
                mountRetryTimer = setTimeout(() => tryMount(attempts + 1), 250);
            }
            return;
        }
        if (toolsSection.querySelector('.vcp-agentsoul-side-group')) return;

        groupEl = buildDom();
        toolsSection.insertBefore(groupEl, toolsSection.firstChild);
        attachObservers();
        void refreshData({ force: true });
    }

    function onVisibilityChange() {
        if (document.hidden) {
            stopAstroLoop();
            stopCockpitLoop();
        } else {
            syncAstroLoop();
            syncCockpitLoop();
        }
    }

    function destroy() {
        disposed = true;
        closeCockpitModal();
        stopAstroLoop();
        if (astroResizeObs) {
            astroResizeObs.disconnect();
            astroResizeObs = null;
        }
        document.removeEventListener('visibilitychange', onVisibilityChange);
        clearTimeout(refreshTimer);
        clearTimeout(mountRetryTimer);
        headerObserver?.disconnect();
        headerObserver = null;
        paneObserver?.disconnect();
        paneObserver = null;
        if (typeof unsubStream === 'function') {
            try { unsubStream(); } catch { /* ignore */ }
        } else if (typeof unsubStream?.dispose === 'function') {
            try { unsubStream.dispose(); } catch { /* ignore */ }
        }
        unsubStream = null;
        groupEl?.remove();
        groupEl = null;
        refs = null;
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.VCPFrontendPlugins?.register(PLUGIN_ID, { destroy });
    tryMount(0);
})();
