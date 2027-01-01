import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Droplets,
  ArrowRight,
  ScanSearch,
  Download,
  Sparkles,
  Palette,
} from 'lucide-react';
import {
  CARPET_PRESETS,
  DEFAULT_FLOW,
  FEED_TAPS_TO_UNLOCK,
  HIGHLIGHT_HINT_THRESHOLD,
  MAX_FLOW,
  MIN_FLOW,
  VICTORY_CLEAN_THRESHOLD,
  formatElapsedTime,
  shouldShowEnterDetail,
} from './game/rules';
import { HudSnapshot, WasherSceneEngine } from './game/sceneEngine';

const INITIAL_HUD: HudSnapshot = {
  scene: 'feed',
  phase: 'playing',
  tool: 'rinse',
  cleanPercent: 0,
  foamPercent: 0,
  feedTaps: 0,
  elapsedSeconds: 0,
  stars: 3,
  flow: DEFAULT_FLOW,
  nozzleMode: '均衡喷',
  highlightDirt: false,
  muted: false,
  presetId: CARPET_PRESETS[0].id,
  presetName: CARPET_PRESETS[0].name,
  bestSeconds: null,
  isNewRecord: false,
  hintText: '轻点地毯冲掉污渍（点 3 下解锁详情页）',
};

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-10 h-10 transition-transform duration-300"
      aria-hidden="true"
    >
      <path
        d="M12 2.4l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.29l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
        fill={filled ? '#f4c95d' : 'rgba(255,244,214,0.14)'}
        stroke={filled ? '#7a5210' : 'rgba(232,191,102,0.38)'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M12 4.6l1.75 3.55 3.92.57-2.83 2.76"
          fill="none"
          stroke="#fff6d6"
          strokeWidth="0.9"
          strokeLinecap="round"
          opacity="0.72"
        />
      )}
    </svg>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WasherSceneEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    return autostart
      ? { ...INITIAL_HUD, scene: 'detail', hintText: '按住并拖动冲洗地毯' }
      : INITIAL_HUD;
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const params = new URLSearchParams(window.location.search);
    const initialMode = params.get('autostart') === '1' ? 'detail' : 'feed';

    const engine = new WasherSceneEngine(mount, initialMode, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Mirror state attributes onto <body> for clean accessibility & verification checks
  useEffect(() => {
    document.body.dataset.state = hud.phase === 'victory' ? 'gameover' : 'playing';
    document.body.dataset.scene = hud.scene;
    document.body.dataset.tool = hud.tool;
    document.body.dataset.clean = String(Math.round(hud.cleanPercent));
    document.body.dataset.foam = String(Math.round(hud.foamPercent));
    document.body.dataset.taps = String(hud.feedTaps);
    document.body.dataset.flow = hud.flow.toFixed(2);
    document.body.dataset.highlight = hud.highlightDirt ? '1' : '0';
  }, [hud.phase, hud.scene, hud.tool, hud.cleanPercent, hud.foamPercent, hud.feedTaps, hud.flow, hud.highlightDirt]);

  // Desktop quick toggle: F switches between Foam & Rinse inside Detail mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.repeat) return;
      if (hud.scene !== 'detail' || hud.phase !== 'playing') return;
      engineRef.current?.setTool(hud.tool === 'foam' ? 'rinse' : 'foam');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.scene, hud.phase, hud.tool]);

  const cleanInt =
    hud.phase === 'victory'
      ? 100
      : Math.min(99, Math.floor(hud.cleanPercent + 1e-6));
  const progressPct = Math.min(100, (hud.cleanPercent / VICTORY_CLEAN_THRESHOLD) * 100);
  const showEnterDetail = shouldShowEnterDetail(hud.scene, hud.feedTaps);
  const suggestHighlight = hud.scene === 'detail' && cleanInt >= HIGHLIGHT_HINT_THRESHOLD && hud.phase === 'playing';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#dfd3c2]">
      {/* Isolated full-bleed WebGL canvas container */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0"
        aria-label="3D 波斯地毯高压清洗舞台"
      />

      {/* Top HUD — clears Douyin right rail (>= 44pt) and keeps >= 44pt (88x88@2x) button hitboxes */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-10 pl-3 pr-[58px] sm:pl-4 sm:pr-[64px] pt-[max(10px,env(safe-area-inset-top))] pb-1.5 sm:pb-3 bg-gradient-to-b from-[#f6e3cb]/55 via-[#f6e3cb]/18 to-transparent">
        <div className="max-w-lg mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            {/* Title */}
            <div className="order-1 flex items-baseline gap-2 min-w-0 shrink-0">
              <h1 className="text-[15px] sm:text-[19px] font-extrabold tracking-tight text-[#4a301d] whitespace-nowrap shrink-0 drop-shadow-[0_1px_0_rgba(255,250,240,0.85)]">
                冲冲冲！清理大师
              </h1>
              <span
                className="hidden sm:inline text-xs text-[#9e7c5a] whitespace-nowrap shrink-0"
                aria-hidden="true"
              >
                ·
              </span>
              <span className="hidden sm:inline text-xs font-bold text-[#c96e20] whitespace-nowrap shrink-0 drop-shadow-[0_1px_0_rgba(255,250,240,0.75)]">
                {hud.scene === 'feed' ? '预览点喷' : '详情冲洗'}
              </span>
            </div>

            {/* Cleanliness progress bar + percent (inline with title on mobile, Row 2 on sm+) */}
            <div className="order-2 flex-1 min-w-[110px] sm:order-3 sm:basis-full sm:w-full flex items-center gap-2 sm:gap-3">
              <div className="flex-1 min-w-0">
                <div className="hidden sm:flex items-center justify-between text-[11px] font-bold text-[#5e4128] mb-1 drop-shadow-[0_1px_0_rgba(255,250,240,0.8)]">
                  <span>
                    {`清洁度 · 目标 ${VICTORY_CLEAN_THRESHOLD}%`}
                  </span>
                  <span className="tabular-nums text-[#6e4c30]">
                    {formatElapsedTime(hud.elapsedSeconds)}
                  </span>
                </div>
                <div
                  className="relative h-3 sm:h-3.5 rounded-full bg-[#fff7ea]/80 border-2 border-[#f6e7ce] overflow-hidden shadow-[inset_0_2px_4px_rgba(88,62,38,0.18)]"
                  role="progressbar"
                  aria-label="地毯清洁度"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={cleanInt}
                >
                  <div
                    className="h-full rounded-full transition-transform duration-150 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0.015, progressPct / 100)})`,
                      background:
                        cleanInt >= VICTORY_CLEAN_THRESHOLD
                          ? 'linear-gradient(90deg, #6ec4ad, #f7c756)'
                          : 'linear-gradient(90deg, #74c2b2, #f5bd54)',
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 right-0 w-[2px] bg-[#fffaf0]"
                  />
                </div>
              </div>

              <div className="shrink-0 text-right min-w-[44px] sm:min-w-[56px]">
                <span
                  className="text-lg sm:text-[26px] font-extrabold leading-none tabular-nums text-[#d87c22] drop-shadow-[0_1px_0_rgba(255,250,240,0.9)]"
                  data-testid="clean-percent"
                >
                  {cleanInt}%
                </span>
              </div>
            </div>

            {/* Action buttons — every clickable hitbox >= 44x44pt (88x88 @2x) */}
            <div className="order-3 w-full sm:w-auto sm:order-2 flex items-center justify-between sm:justify-end gap-1.5">
              <div className="sm:hidden text-[10px] leading-tight font-bold text-[#5e4128] shrink-0 drop-shadow-[0_1px_0_rgba(255,250,240,0.8)]">
                <div>{`目标 ${VICTORY_CLEAN_THRESHOLD}%`}</div>
                <div className="tabular-nums text-[#6e4c30]">
                  {formatElapsedTime(hud.elapsedSeconds)}
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="switch-preset-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.switchNextPreset();
                  }}
                  aria-label={`切换地毯花纹（当前：${hud.presetName}）`}
                  title={`切换花纹：${hud.presetName}`}
                  className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#fff8ec]/92 border-2 border-[#f4e4c9] text-[#5c432e] shadow-[0_3px_10px_rgba(68,45,26,0.20)] hover:bg-[#ffffff] active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c]"
                >
                  <Palette className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  data-testid="highlight-dirt-btn"
                  aria-pressed={hud.highlightDirt}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.toggleHighlightDirt();
                  }}
                  aria-label={hud.highlightDirt ? '关闭残留高亮' : '高亮残留污渍'}
                  title="高亮残留污渍"
                  className={`w-11 h-11 rounded-xl flex items-center justify-center border-2 shadow-[0_3px_10px_rgba(68,45,26,0.20)] active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c] ${
                    hud.highlightDirt
                      ? 'bg-[#f8d063] border-[#fff7e0] text-[#4c331c]'
                      : suggestHighlight
                        ? 'bg-[#fff0c4] border-[#f2bc4a] text-[#6d4822]'
                        : 'bg-[#fff8ec]/92 border-[#f4e4c9] text-[#5c432e] hover:bg-[#ffffff]'
                  }`}
                >
                  <ScanSearch className="w-[18px] h-[18px]" />
                </button>
                <a
                  href="/cleaner-master.html"
                  download="冲冲冲-清理大师.html"
                  aria-label="下载单文件HTML"
                  title="下载单文件 HTML"
                  className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#fff8ec]/92 border-2 border-[#f4e4c9] text-[#5c432e] shadow-[0_3px_10px_rgba(68,45,26,0.20)] hover:bg-[#ffffff] active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c]"
                >
                  <Download className="w-[18px] h-[18px]" />
                </a>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.toggleMute();
                  }}
                  aria-label={hud.muted ? '开启音效' : '关闭音效'}
                  className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#fff8ec]/92 border-2 border-[#f4e4c9] text-[#5c432e] shadow-[0_3px_10px_rgba(68,45,26,0.20)] hover:bg-[#ffffff] active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c]"
                >
                  {hud.muted ? <VolumeX className="w-[18px] h-[18px]" /> : <Volume2 className="w-[18px] h-[18px]" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.resetCarpet(false);
                  }}
                  aria-label="重置地毯"
                  className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#fff8ec]/92 border-2 border-[#f4e4c9] text-[#5c432e] shadow-[0_3px_10px_rgba(68,45,26,0.20)] hover:bg-[#ffffff] active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c]"
                >
                  <RotateCcw className="w-[18px] h-[18px]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Bottom Controls: Single compact row on mobile, cleared above Douyin bottom title zone and left of right 44pt+ rail */}
      <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-10 pl-3 pr-[58px] sm:pl-6 sm:pr-[64px] pb-[max(78px,calc(68px+env(safe-area-inset-bottom)))] sm:pb-6 pt-3 bg-gradient-to-t from-[#e2c299]/35 via-[#e2c299]/8 to-transparent">
        <div className="w-full flex flex-col gap-1.5">
          {hud.scene === 'detail' && hud.phase === 'playing' ? (
            <div className="flex items-end justify-between gap-2 sm:gap-3">
              <div className="flex flex-1 sm:flex-initial items-stretch sm:items-center gap-1.5 sm:gap-2.5 min-w-0">
                <div
                  className="pointer-events-auto inline-flex items-center p-1 rounded-2xl bg-[#fff8ec]/94 border-2 border-[#f2dfc1] shadow-[0_5px_14px_rgba(68,45,26,0.20)] shrink-0"
                  role="group"
                  aria-label="清洗工具切换"
                >
                  <button
                    type="button"
                    data-testid="tool-foam-btn"
                    aria-pressed={hud.tool === 'foam'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setTool('foam');
                    }}
                    className={`flex items-center justify-center gap-1 sm:gap-1.5 min-w-[66px] sm:min-w-[82px] min-h-[44px] px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-[#f5b94c] ${
                      hud.tool === 'foam'
                        ? 'bg-[#d8eff8] text-[#265c72] shadow-sm'
                        : 'text-[#6c533c] hover:bg-[#f5ead8]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#5aa8c9] shrink-0" />
                    <span>打泡沫</span>
                    {hud.foamPercent >= 3 && (
                      <span className="hidden sm:inline tabular-nums text-[10px] opacity-80">
                        {Math.round(hud.foamPercent)}%
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="tool-rinse-btn"
                    aria-pressed={hud.tool === 'rinse'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setTool('rinse');
                    }}
                    className={`flex items-center justify-center gap-1 sm:gap-1.5 min-w-[66px] sm:min-w-[82px] min-h-[44px] px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-[#f5b94c] ${
                      hud.tool === 'rinse'
                        ? 'bg-gradient-to-b from-[#ffe18c] to-[#f4b342] text-[#4c331c] shadow-sm'
                        : 'text-[#6c533c] hover:bg-[#f5ead8]'
                    }`}
                  >
                    <Droplets className="w-3.5 h-3.5 shrink-0" />
                    <span>高压冲</span>
                  </button>
                </div>

                <div className="pointer-events-auto relative flex-1 min-w-[116px] sm:flex-none sm:w-[228px] h-[56px] rounded-2xl px-2.5 sm:px-3.5 pt-[10px] sm:pt-[12px] bg-[#fff8ec]/94 border-2 border-[#f2dfc1] shadow-[0_5px_14px_rgba(68,45,26,0.20)] flex items-end">
                  <div className="pointer-events-none absolute top-[5px] sm:top-[6px] left-2.5 right-2.5 sm:left-3.5 sm:right-3.5 flex items-center justify-between text-[11px] sm:text-xs leading-none gap-1">
                    <label
                      htmlFor="water-flow-slider"
                      className="flex items-center gap-1 font-bold text-[#563d28] whitespace-nowrap"
                    >
                      <Droplets className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#5aa8c9] shrink-0" />
                      <span>{hud.tool === 'foam' ? '泡沫' : '水流'}</span>
                      <span className="hidden sm:inline text-[#9e8062]" aria-hidden="true">·</span>
                      <span className="hidden sm:inline text-[#4a9387] font-semibold" data-testid="nozzle-mode">
                        {hud.nozzleMode}
                      </span>
                    </label>
                    <span className="tabular-nums font-bold text-[#d48b28] shrink-0">
                      {Math.round(((hud.flow - MIN_FLOW) / (MAX_FLOW - MIN_FLOW)) * 100)}%
                    </span>
                  </div>
                  <input
                    id="water-flow-slider"
                    data-testid="flow-slider"
                    type="range"
                    min={MIN_FLOW}
                    max={MAX_FLOW}
                    step={0.05}
                    value={hud.flow}
                    aria-label="水流大小"
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      engineRef.current?.setFlow(val);
                    }}
                    className="flow-slider"
                  />
                </div>
              </div>

              <div className="hidden sm:flex ml-auto flex-col items-end pb-1">
                <p
                  className="inline-block text-xs font-bold text-[#5c4028] bg-[#fff8ec]/92 border border-[#f0dfc2] px-3 py-1.5 rounded-full shadow-[0_3px_10px_rgba(92,62,38,0.14)] whitespace-nowrap"
                  data-testid="scene-hint"
                >
                  {hud.hintText.startsWith('已冲净') || hud.hintText.startsWith('快冲完')
                    ? hud.hintText
                    : suggestHighlight && !hud.highlightDirt
                      ? '可点右上高亮残留污渍'
                      : hud.tool === 'foam'
                        ? hud.foamPercent >= 25
                          ? '已铺泡沫 · 切高压冲更爽快'
                          : '喷涂泡沫泡软重污区域'
                        : '1遍淡 · 2遍泥点 · 3遍净'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2 sm:gap-3">
              <div className="pointer-events-auto relative w-[154px] sm:w-[228px] h-[56px] rounded-2xl px-2.5 sm:px-3.5 pt-[10px] sm:pt-[12px] bg-[#fff8ec]/94 border-2 border-[#f2dfc1] shadow-[0_5px_14px_rgba(68,45,26,0.20)] flex items-end shrink-0">
                <div className="pointer-events-none absolute top-[5px] sm:top-[6px] left-2.5 right-2.5 sm:left-3.5 sm:right-3.5 flex items-center justify-between text-[11px] sm:text-xs leading-none gap-1">
                  <label
                    htmlFor="water-flow-slider"
                    className="flex items-center gap-1 font-bold text-[#563d28] whitespace-nowrap"
                  >
                    <Droplets className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#5aa8c9] shrink-0" />
                    <span>水流</span>
                    <span className="hidden sm:inline text-[#9e8062]" aria-hidden="true">·</span>
                    <span className="hidden sm:inline text-[#4a9387] font-semibold" data-testid="nozzle-mode">
                      {hud.nozzleMode}
                    </span>
                  </label>
                  <span className="tabular-nums font-bold text-[#d48b28] shrink-0">
                    {Math.round(((hud.flow - MIN_FLOW) / (MAX_FLOW - MIN_FLOW)) * 100)}%
                  </span>
                </div>
                <input
                  id="water-flow-slider"
                  data-testid="flow-slider"
                  type="range"
                  min={MIN_FLOW}
                  max={MAX_FLOW}
                  step={0.05}
                  value={hud.flow}
                  aria-label="水流大小"
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    engineRef.current?.setFlow(val);
                  }}
                  className="flow-slider"
                />
              </div>

              <div className="ml-auto flex flex-col items-end gap-1.5 pb-0.5">
                {showEnterDetail && hud.phase === 'playing' ? (
                  <button
                    type="button"
                    data-testid="enter-detail-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.enterDetailMode();
                    }}
                    className="pointer-events-auto min-w-[138px] sm:min-w-[168px] min-h-[48px] px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl font-bold text-[14px] sm:text-[15px] text-[#4c331c] bg-gradient-to-b from-[#ffe292] to-[#f4b342] border-2 border-[#fffaf0] shadow-[0_6px_18px_rgba(72,48,26,0.32)] hover:brightness-105 active:scale-95 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#fffaf0]"
                  >
                    <span>进入详情页</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                ) : hud.scene === 'feed' ? (
                  <p
                    className="inline-block text-xs font-bold text-[#5c4028] bg-[#fff8ec]/92 border border-[#f0dfc2] px-2.5 py-1 rounded-full shadow-[0_3px_10px_rgba(92,62,38,0.14)] whitespace-nowrap"
                    data-testid="feed-hint"
                  >
                    点按试喷 · {Math.min(hud.feedTaps, FEED_TAPS_TO_UNLOCK)}/{FEED_TAPS_TO_UNLOCK}
                  </p>
                ) : null}
              </div>
            </div>
          )}

          {/* Subtle non-wrapping mobile hint tucked neatly below controls without overlapping the carpet */}
          {hud.scene === 'detail' && hud.phase === 'playing' && (
            <div className="sm:hidden flex justify-center h-0 overflow-visible">
              <p
                className="mt-1.5 inline-block h-fit text-[10px] leading-none font-bold text-[#5c4028]/90 bg-[#fff8ec]/82 border border-[#f0dfc2] px-2.5 py-1 rounded-full shadow-[0_2px_6px_rgba(92,62,38,0.10)] whitespace-nowrap"
                data-testid="scene-hint-mobile"
              >
                {hud.hintText.startsWith('已冲净') || hud.hintText.startsWith('快冲完')
                  ? hud.hintText
                  : suggestHighlight && !hud.highlightDirt
                    ? '可点右上高亮残留污渍'
                    : hud.tool === 'foam'
                      ? hud.foamPercent >= 25
                        ? '已铺泡沫 · 切高压冲更爽快'
                        : '喷涂泡沫泡软重污区域'
                      : '1遍淡 · 2遍泥点 · 3遍净'}
              </p>
            </div>
          )}
        </div>
      </footer>

      {/* Settlement Modal (Detail mode only) after reaching 99% (auto-completes cleanly to 100%) */}
      {hud.scene === 'detail' && hud.phase === 'victory' && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center pl-5 pr-[58px] sm:px-5 bg-[#473323]/46"
          role="dialog"
          aria-modal="true"
          aria-labelledby="victory-title"
          data-testid="victory-modal"
        >
          <div className="w-full max-w-[320px] sm:max-w-[336px] rounded-3xl p-6 text-center bg-[#fff8ec] border-4 border-[#f2dfc1] shadow-[0_20px_50px_rgba(68,45,26,0.34)]">
            <p className="text-xs font-bold text-[#c2812e] tracking-wider">
              {hud.presetName} · {hud.isNewRecord ? '刷新最佳纪录' : '焕然一新'}
            </p>
            <h2
              id="victory-title"
              className="mt-1 text-2xl font-extrabold text-[#4c331c]"
            >
              冲洗完成
            </h2>

            {/* 3-Star Rating */}
            <div
              className="mt-4 flex items-center justify-center gap-2"
              aria-label={`获得 ${hud.stars} 颗星`}
            >
              {[1, 2, 3].map((n) => (
                <StarIcon key={n} filled={n <= hud.stars} />
              ))}
            </div>

            {/* Stats Row */}
            <div className="mt-5 grid grid-cols-3 gap-2 py-3 border-y-2 border-[#efe0c4]">
              <div>
                <div className="text-[11px] font-medium text-[#8f6e50]">本次用时</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-[#4c331c]">
                  {formatElapsedTime(hud.elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#8f6e50]">最佳用时</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-[#488f83]">
                  {hud.bestSeconds !== null ? formatElapsedTime(hud.bestSeconds) : '--:--'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#8f6e50]">清洁度</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-[#d68924]">
                  {cleanInt}%
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="play-again-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.resetCarpet(true);
              }}
              className="mt-5 w-full min-h-[48px] py-3 rounded-2xl font-bold text-[15px] text-[#4c331c] bg-gradient-to-b from-[#ffe292] to-[#f4b342] border-2 border-[#fffaf0] shadow-[0_6px_16px_rgba(78,52,32,0.22)] hover:brightness-105 active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-[#f5b94c]"
            >
              再来一块
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
