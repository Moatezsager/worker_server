// Dashboard stylesheet, extracted verbatim from dashboard.html.ts.
// No template interpolation: the generated page is byte-identical.
export const DASHBOARD_CSS = `    /* ─── DESIGN TOKENS & STANDALONE TERMINAL CSS ─── */
    :root {
      color-scheme: dark;
      --bg-canvas: #070b14;
      --bg-surface: #0f172a;
      --bg-elevated: #162033;
      --border: #1e293b;
      --border-strong: #334155;
      --accent-emerald: #10b981;
      --accent-gold: #f59e0b;
      --accent-sky: #38bdf8;
      --accent-danger: #f43f5e;
      --text-primary: #f8fafc;
      --text-secondary: #cbd5e1;
      --text-muted: #94a3b8;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-tap-highlight-color: transparent;
    }

    :focus-visible {
      outline: 2px solid var(--accent-sky);
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }

    .skip-link {
      position: absolute;
      top: -48px;
      right: 12px;
      background: var(--accent-sky);
      color: #020617;
      font-weight: 800;
      font-size: 13px;
      padding: 10px 14px;
      border-radius: 8px;
      z-index: 2000;
      text-decoration: none;
    }
    .skip-link:focus {
      top: 10px;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Cairo", sans-serif;
      background-color: var(--bg-canvas);
      color: var(--text-primary);
      font-size: 14px;
      line-height: 1.55;
      padding-bottom: 48px;
      overflow-x: hidden;
    }

    .font-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-variant-numeric: tabular-nums;
      direction: ltr;
      unicode-bidi: isolate;
      display: inline-block;
    }

    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 14px 16px;
    }

    /* ─── FROSTED HEADER BAR ─── */
    .header {
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border-strong);
      padding: 11px 16px;
      position: sticky;
      top: 0;
      z-index: 100;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
    }
    .header-content {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 800;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 8px;
      letter-spacing: -0.2px;
    }
    .brand-mark {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: var(--accent-emerald);
    }
    .status-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 9999px;
      background: rgba(16, 185, 129, 0.14);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.32);
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      display: inline-block;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    /* ─── BUTTONS ─── */
    button, .btn {
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid transparent;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.12s ease;
      touch-action: manipulation;
    }
    button:active, .btn:active {
      transform: scale(0.98);
    }
    .btn-primary {
      background: #059669;
      color: #ffffff;
      border-color: #10b981;
    }
    .btn-primary:hover:not(:disabled) {
      background: #047857;
    }
    .btn-secondary {
      background: var(--bg-elevated);
      color: var(--text-primary);
      border-color: var(--border-strong);
    }
    .btn-secondary:hover:not(:disabled) {
      background: #1e293b;
      border-color: #475569;
    }
    .btn-danger {
      background: #be123c;
      color: #ffffff;
      border-color: #e11d48;
    }
    .btn-danger:hover:not(:disabled) {
      background: #9f1239;
    }
    .btn-action {
      background: var(--bg-surface);
      color: var(--text-secondary);
      border: 1px solid var(--border-strong);
      padding: 10px 12px;
      font-size: 13px;
      width: 100%;
      text-align: center;
      border-radius: 9px;
      min-height: 42px;
    }
    .btn-action:hover:not(:disabled) {
      background: var(--bg-elevated);
      border-color: var(--accent-sky);
      color: var(--text-primary);
    }
    .btn-sm {
      padding: 6px 10px;
      font-size: 12px;
    }

    /* ─── QUICK STATUS KPI CARDS ─── */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .kpi-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .kpi-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-top: 2px solid var(--border-strong);
      border-radius: 10px;
      padding: 11px 13px;
      min-width: 0;
    }
    .kpi-card--emerald { border-top-color: var(--accent-emerald); }
    .kpi-card--sky { border-top-color: var(--accent-sky); }
    .kpi-card--gold { border-top-color: var(--accent-gold); }
    .kpi-title {
      font-size: 11px;
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: 5px;
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .kpi-val {
      font-size: 17px;
      font-weight: 800;
      color: var(--text-primary);
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .kpi-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
    }

    /* ─── TABS NAVIGATION ─── */
    .tabs-nav {
      display: flex;
      overflow-x: auto;
      gap: 6px;
      padding-bottom: 8px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border-strong);
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .tabs-nav::-webkit-scrollbar {
      display: none;
    }
    .tab-item {
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      white-space: nowrap;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .tab-item:hover {
      color: var(--text-primary);
      background: var(--bg-elevated);
      border-color: #475569;
    }
    .tab-item.active {
      background: #059669;
      color: #ffffff;
      border-color: #10b981;
    }
    .tab-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      line-height: 1;
    }
    .tab-badge-warn {
      background: #e11d48;
      color: #ffffff;
    }
    .tab-badge-info {
      background: #0284c7;
      color: #ffffff;
    }
    @media (max-width: 639px) {
      .btn-sm {
        min-height: 38px;
        padding: 7px 11px;
      }
      .tab-item {
        min-height: 40px;
      }
    }


    /* ─── VISITORS SUB-NAVIGATION (grouped sections) ─── */
    .vis-subnav {
      display: flex; gap: 6px; overflow-x: auto; padding: 8px 2px;
      position: sticky; top: 54px; z-index: 40;
      background: var(--bg-canvas); scrollbar-width: none;
    }
    .vis-subnav::-webkit-scrollbar { display: none; }
    .vis-subnav button {
      flex: 0 0 auto; min-height: 44px; padding: 8px 16px; border-radius: 999px;
      font-size: 13px; font-weight: 700; color: var(--text-muted);
      background: var(--bg-surface); border: 1px solid var(--border-strong);
    }
    .vis-subnav button.active { background: #0284c7; color: #fff; border-color: #38bdf8; }
    .vis-card {
      background: var(--bg-surface); border: 1px solid var(--border-strong);
      border-radius: 12px; padding: 14px; margin-bottom: 14px; min-width: 0;
    }
    .vis-card > .section-kicker { font-size: 14px; margin-bottom: 10px; }
    .vis-card table { display: block; overflow-x: auto; max-width: 100%; }
    .vis-card pre { overflow-x: auto; max-width: 100%; }
    .vis-card img, .vis-card canvas { max-width: 100%; height: auto; }
    .harvest-preview { background:#fff; border-radius:14px; overflow:hidden; border:1px solid #1e293b; }
    .harvest-preview img { display:block; width:100%; height:auto; }
    .harvest-edit-row { display:grid; grid-template-columns: minmax(110px,1.4fr) repeat(4, minmax(64px,1fr)); gap:6px; align-items:end; padding:7px 0; border-bottom:1px solid #1e293b; }
    .harvest-edit-row label { color:#94a3b8; font-size:11px; display:block; }
    .harvest-edit-row input[type=number] { width:100%; min-height:44px; }
    .harvest-edit-name { color:#e2e8f0; font-size:12.5px; display:flex; gap:6px; align-items:center; min-height:44px; }
    .harvest-edit-name input { width:20px; height:20px; flex:none; }
    @media (max-width: 560px) { .harvest-edit-row { grid-template-columns: 1fr 1fr; } .harvest-edit-name { grid-column: 1 / -1; } }


    /* ─── VISITOR ANALYTICS (live KPIs, trend, breakdowns, visitor cards) ─── */
    .vis-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; margin-bottom: 12px; }
    @media (min-width: 720px) { .vis-kpi-grid { grid-template-columns: repeat(3, minmax(0,1fr)); } }
    .vis-kpi { border: 1px solid var(--border-strong); border-radius: 12px; padding: 12px; min-width: 0;
      background: linear-gradient(160deg, rgba(56,189,248,.08), rgba(15,23,42,0) 55%); }
    .vis-kpi-label { color: var(--text-muted); font-size: 12px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
    .vis-kpi-value { color: #f1f5f9; font-size: 30px; font-weight: 800; line-height: 1.15; font-variant-numeric: tabular-nums; }
    .vis-kpi-sub { color: #94a3b8; font-size: 11.5px; margin-top: 2px; }
    .vis-kpi-sub .up { color: #6ee7b7; font-weight: 700; }
    .vis-kpi-sub .down { color: #fda4af; font-weight: 700; }
    .vis-live-dot { width: 9px; height: 9px; border-radius: 999px; background: #34d399; flex: 0 0 auto;
      box-shadow: 0 0 0 0 rgba(52,211,153,.55); animation: vis-pulse 2s infinite; }
    @keyframes vis-pulse { 70% { box-shadow: 0 0 0 7px rgba(52,211,153,0); } 100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); } }
    @media (prefers-reduced-motion: reduce) { .vis-live-dot { animation: none; } }
    .vis-period { display: inline-flex; gap: 4px; background: rgba(15,23,42,.6); border: 1px solid var(--border-strong);
      border-radius: 999px; padding: 4px; }
    .vis-period button { min-height: 40px; padding: 6px 14px; border-radius: 999px; border: 0; cursor: pointer;
      background: transparent; color: var(--text-muted); font-size: 12.5px; font-weight: 700; touch-action: manipulation; }
    .vis-period button.active { background: #0284c7; color: #fff; }
    .vis-period button:focus-visible, .vis-subnav button:focus-visible { outline: 2px solid #38bdf8; outline-offset: 2px; }
    .vis-trend-wrap { overflow-x: auto; padding-bottom: 4px; }
    .vis-trend { display: flex; align-items: flex-end; justify-content: center; gap: 6px; height: 132px; min-width: 100%; padding-top: 18px; }
    .vis-trend-day { flex: 1 0 26px; max-width: 84px; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; justify-content: flex-end; }
    .vis-trend-bars { display: flex; align-items: flex-end; gap: 2px; height: 96px; }
    .vis-trend-bar { width: 9px; border-radius: 4px 4px 0 0; min-height: 2px; }
    .vis-trend-bar.views { background: #38bdf8; }
    .vis-trend-bar.visitors { background: #f59e0b; }
    .vis-trend-label { color: #94a3b8; font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .vis-legend { display: flex; gap: 14px; flex-wrap: wrap; color: #94a3b8; font-size: 11.5px; margin: 6px 0 2px; }
    .vis-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-inline-end: 5px; }
    .vis-break-grid { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 14px; }
    @media (min-width: 720px) { .vis-break-grid { grid-template-columns: 1fr 1fr; } }
    .vis-break h4 { color: #e2e8f0; font-size: 13px; margin: 0 0 8px; }
    .vis-break-row { margin-bottom: 8px; }
    .vis-break-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; color: #cbd5e1; }
    .vis-break-head span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vis-break-head strong { font-variant-numeric: tabular-nums; color: #f1f5f9; flex: 0 0 auto; }
    .vis-break-track { height: 7px; border-radius: 999px; background: rgba(148,163,184,.16); margin-top: 4px; overflow: hidden; }
    .vis-break-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #0284c7, #38bdf8); }
    /* Expanded tracking: most-viewed, items/interactions, peak charts,
       entry pages, session cards, definitions. */
    .vis-expanded { display: grid; gap: 16px; margin-top: 14px; }
    .vis-expanded:empty { display: none; }
    .vis-expanded .vis-break-grid { margin-top: 0; }
    .vis-expanded-title { color: #e2e8f0; font-size: 13px; margin: 0 0 8px; }
    .vis-hours { display: flex; align-items: flex-end; gap: 2px; height: 124px; padding-top: 10px; }
    .vis-hour { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center;
      gap: 4px; height: 100%; justify-content: flex-end; }
    .vis-hour-bars { display: flex; align-items: flex-end; gap: 1px; height: 96px; }
    .vis-hour-bar { width: 4px; border-radius: 3px 3px 0 0; }
    .vis-hour-bar.views { background: #38bdf8; }
    .vis-hour-bar.visitors { background: #f59e0b; }
    .vis-hour.peak .vis-hour-bar.views { background: #34d399; }
    .vis-hour-label { color: #94a3b8; font-size: 9.5px; font-variant-numeric: tabular-nums;
      white-space: nowrap; min-height: 12px; }
    .vis-hour.peak .vis-hour-label { color: #6ee7b7; font-weight: 800; }
    .vis-week .vis-hour-bar { width: 13px; }
    .vis-week .vis-hour-label { font-size: 11px; }
    @media (min-width: 720px) { .vis-hour-bar { width: 7px; } .vis-week .vis-hour-bar { width: 16px; } }
    .vis-defs { border: 1px solid var(--border-strong); border-radius: 12px; padding: 10px 12px; }
    .vis-defs summary { cursor: pointer; color: #38bdf8; font-size: 13px; font-weight: 700;
      min-height: 32px; display: flex; align-items: center; }
    .vis-defs summary:focus-visible { outline: 2px solid #38bdf8; outline-offset: 2px; }
    .vis-defs dl { display: grid; gap: 8px 16px; margin: 8px 0 2px; font-size: 12px; }
    @media (min-width: 720px) { .vis-defs dl { grid-template-columns: 1fr 1fr; } }
    .vis-defs dt { color: #e2e8f0; font-weight: 700; }
    .vis-defs dd { color: #94a3b8; margin: 1px 0 0; line-height: 1.7; }
    .vis-warn { color: #fbbf24; font-size: 12px; margin-top: 8px; }
    .vis-sys-strip { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
    .vis-sys-strip span { border: 1px solid var(--border-strong); border-radius: 999px; padding: 4px 10px;
      font-size: 11.5px; color: #cbd5e1; font-variant-numeric: tabular-nums; }
    .vis-controls { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .vis-controls .form-input { flex: 1 1 150px; min-width: 0; }
    .vis-visitor { border: 1px solid var(--border-strong); border-radius: 12px; padding: 11px 12px; margin-bottom: 8px; }
    .vis-visitor-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .vis-visitor-name { color: #f1f5f9; font-weight: 800; font-size: 14px; overflow-wrap: anywhere; }
    .vis-visitor-meta { color: #94a3b8; font-size: 12px; margin-top: 3px; line-height: 1.7; overflow-wrap: anywhere; }
    .vis-status { flex: 0 0 auto; font-size: 11px; font-weight: 800; border-radius: 999px; padding: 4px 10px; }
    .vis-status.on { background: rgba(52,211,153,.14); color: #6ee7b7; border: 1px solid rgba(52,211,153,.4); }
    .vis-status.off { background: rgba(148,163,184,.1); color: #94a3b8; border: 1px solid var(--border-strong); }
    .vis-visitor details { margin-top: 8px; }
    .vis-visitor summary { cursor: pointer; color: #38bdf8; font-size: 12.5px; font-weight: 700; min-height: 32px; }
    .vis-visitor dl { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; margin: 8px 0 0; font-size: 12px; }
    .vis-visitor dt { color: #94a3b8; } .vis-visitor dd { color: #e2e8f0; margin: 0; overflow-wrap: anywhere; }
    .vis-empty { color: #64748b; font-size: 12.5px; padding: 10px 2px; }

    /* ─── MOBILE (phones 360-430px) ─── */
    @media (max-width: 639px) {
      .container { padding: 10px 10px 24px; }
      .header { padding: 9px 10px; }
      .brand-title { font-size: 13.5px; }
      .tabs-nav { position: sticky; top: 0; z-index: 50; background: var(--bg-canvas); padding-top: 6px; margin: 0 -2px 10px; }
      .tab-item { min-height: 44px; padding: 9px 14px; font-size: 13px; flex: 0 0 auto; }
      button, .btn, .btn-sm, .btn-action { min-height: 44px; }
      .btn-sm { padding: 9px 14px; font-size: 13px; }
      input, select, textarea, .form-input { font-size: 16px !important; min-height: 44px; }
      textarea.form-input { min-height: 88px; }
      .form-group { margin-bottom: 12px; }
      .section-card, .vis-card { padding: 12px 10px; border-radius: 12px; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .pipeline-strip { grid-template-columns: 1fr 1fr; }
      table { max-width: 100%; }
      .manual-table-wrapper, .table-wrapper { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      img, canvas, video { max-width: 100%; height: auto; }
      pre { overflow-x: auto; max-width: 100%; }
      .vis-subnav { top: 50px; }
      .vis-card select.form-input, .vis-card input.form-input { max-width: 100% !important; flex: 1 1 140px; }
    }

    .pipeline-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      padding: 14px;
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .pipeline-strip dt { font-size: 12px; font-weight: 600; color: var(--text-muted); margin-bottom: 4px; }
    .pipeline-strip dd { margin: 0; color: var(--text-secondary); font-size: 12.5px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .rejected-row { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:12px 0; border-bottom:1px solid var(--border-strong); }
    .rejected-row button { min-height:44px; }
    .rejected-row > div { min-width:0; flex:1 1 200px; overflow-wrap:anywhere; }

    /* ─── DEDICATED MANUAL EDITABLE TABLE ─── */
    .manual-table-wrapper {
      width: 100%;
      overflow-x: auto;
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      background: var(--bg-surface);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
    }
    .manual-table {
      width: 100%;
      border-collapse: collapse;
      text-align: right;
      font-size: 13px;
    }
    .manual-table th {
      background: var(--bg-elevated);
      color: var(--text-muted);
      font-weight: 700;
      font-size: 12px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border-strong);
      white-space: nowrap;
    }
    .manual-table td {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }
    .manual-table tr:hover {
      background: rgba(30, 41, 59, 0.45);
    }
    .manual-table tr.manual-row-selected {
      background: rgba(16, 185, 129, 0.06);
    }
    .manual-table-input {
      background: var(--bg-canvas);
      border: 1px solid var(--accent-sky);
      border-radius: 6px;
      color: #ffffff;
      font-weight: 700;
      font-size: 15px;
      padding: 7px 12px;
      width: 136px;
      max-width: 100%;
      text-align: center;
      transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
    }
    .manual-table-input:focus {
      outline: none;
      border-color: var(--accent-emerald);
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.25);
      background: var(--bg-surface);
    }

    /* ─── RATES CARDS ─── */
    .rates-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 9px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .rates-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .rate-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-right: 3px solid var(--accent-emerald);
      border-radius: 10px;
      padding: 11px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
      position: relative;
      min-width: 0;
    }
    .rate-card.gold { border-right-color: var(--accent-gold); }
    .rate-card.cbl { border-right-color: var(--accent-sky); }
    .rate-card:active {
      border-color: var(--accent-emerald);
    }
    .rate-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .rate-name {
      font-size: 12px;
      font-weight: 700;
      color: var(--text-primary);
      overflow-wrap: anywhere;
    }
    .rate-code {
      font-size: 10px;
      color: var(--text-muted);
      font-family: ui-monospace, monospace;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .rate-price {
      font-size: 18px;
      font-weight: 800;
      color: #34d399;
    }
    .rate-unit {
      font-size: 11px;
      font-weight: 500;
      color: var(--text-muted);
    }
    .rate-card.gold .rate-price {
      color: #fbbf24;
    }
    .rate-btn-edit {
      font-size: 11.5px;
      padding: 6px 8px;
      background: var(--bg-elevated);
      color: var(--text-secondary);
      border-radius: 7px;
      border: 1px solid var(--border-strong);
      width: 100%;
      text-align: center;
      margin-top: 2px;
      cursor: pointer;
    }
    .rate-btn-edit:hover {
      background: #1e293b;
      color: var(--text-primary);
      border-color: #475569;
    }

    /* ─── ACCOUNTS & TOGGLES CARDS ─── */
    .section-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      padding: 15px;
      margin-bottom: 14px;
    }
    .paste-extract-card { border: 1px solid rgba(56,189,248,.45); background: linear-gradient(160deg, rgba(2,132,199,.14), var(--bg-surface) 55%); }
    .paste-extract-text { width: 100%; min-height: 168px; font-size: 16px; line-height: 1.9; resize: vertical; }
    .paste-extract-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .paste-extract-actions .btn { min-height: 44px; font-size: 14px; font-weight: 700; padding: 10px 18px; }
    .paste-row { display: grid; grid-template-columns: minmax(130px,1.4fr) 1fr 1fr auto; gap: 10px; align-items: center; padding: 10px 4px; border-bottom: 1px solid #1e293b; }
    .paste-row label { display: flex; align-items: center; gap: 8px; color: #f1f5f9; font-size: 14px; font-weight: 700; min-height: 44px; cursor: pointer; }
    .paste-row input[type="checkbox"] { width: 20px; height: 20px; accent-color: #10b981; flex: none; }
    .paste-current { color: #94a3b8; font-size: 13px; text-align: center; }
    .paste-current strong { display: block; color: #cbd5e1; font-size: 15px; }
    .paste-row input[type="number"] { font-size: 16px; min-height: 44px; text-align: center; width: 100%; }
    .paste-diff { font-size: 12.5px; font-weight: 700; min-width: 74px; text-align: center; padding: 6px 8px; border-radius: 999px; background: #1e293b; color: #94a3b8; }
    .paste-diff.up { color: #6ee7b7; background: rgba(16,185,129,.14); }
    .paste-diff.down { color: #fda4af; background: rgba(244,63,94,.13); }
    .paste-note { border-radius: 10px; padding: 10px 12px; font-size: 13px; line-height: 1.7; margin-top: 10px; }
    .paste-note.warn { color: #fcd34d; background: rgba(245,158,11,.12); border: 1px solid rgba(245,158,11,.35); }
    .paste-note.err { color: #fda4af; background: rgba(244,63,94,.1); border: 1px solid rgba(244,63,94,.35); }
    .paste-note.ok { color: #6ee7b7; background: rgba(16,185,129,.12); border: 1px solid rgba(16,185,129,.35); }
    @media (max-width: 560px) {
      .paste-row { grid-template-columns: 1fr 1fr; }
      .paste-row label { grid-column: 1 / -1; min-height: 32px; }
      .paste-extract-actions .btn { flex: 1 1 140px; justify-content: center; }
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      gap: 8px;
      flex-wrap: wrap;
    }
    .section-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .form-group {
      margin-bottom: 10px;
    }
    .form-label {
      display: block;
      font-size: 11.5px;
      color: var(--text-muted);
      margin-bottom: 4px;
    }
    .form-input {
      width: 100%;
      background: var(--bg-canvas);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      color: var(--text-primary);
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
      transition: border-color 0.15s ease;
    }
    select.form-input {
      background-color: var(--bg-canvas);
      color: var(--text-primary);
    }
    .form-input:focus {
      outline: none;
      border-color: var(--accent-emerald);
    }

    /* Toggle Switch */
    .toggle-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 0;
      border-bottom: 1px solid rgba(51, 65, 85, 0.45);
      gap: 12px;
    }
    .toggle-row:last-child {
      border-bottom: none;
    }
    .toggle-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
    }
    .toggle-desc {
      font-size: 11px;
      color: var(--text-muted);
    }
    .switch {
      position: relative;
      display: inline-block;
      width: 44px;
      height: 24px;
      flex-shrink: 0;
    }
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: #334155;
      transition: background-color 0.2s ease;
      border-radius: 24px;
    }
    .slider:before {
      position: absolute;
      content: "";
      height: 18px;
      width: 18px;
      left: 3px;
      bottom: 3px;
      background-color: #ffffff;
      transition: transform 0.2s ease;
      border-radius: 50%;
    }
    input:checked + .slider {
      background-color: var(--accent-emerald);
    }
    input:checked + .slider:before {
      transform: translateX(20px);
    }

    /* ─── INGESTED FEED & LOGS PERF ─── */
    .feed-item {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      padding: 11px 13px;
      margin-bottom: 8px;
      content-visibility: auto;
      contain-intrinsic-size: 0 96px;
    }
    #logs-feed article {
      content-visibility: auto;
      contain-intrinsic-size: 0 72px;
    }
    .extracted-pill {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(16, 185, 129, 0.16);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }

    /* ─── MODAL & TOAST ─── */
    .modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(4, 7, 15, 0.8);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      overscroll-behavior: contain;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 999;
    }
    .modal-box {
      background: var(--bg-surface);
      border: 1px solid #475569;
      border-radius: 12px;
      max-width: 380px;
      width: 100%;
      padding: 16px;
      box-shadow: 0 24px 36px -8px rgba(0,0,0,0.65);
    }
    .modal-input {
      width: 100%;
      background: var(--bg-canvas);
      border: 1px solid #475569;
      border-radius: 8px;
      color: #34d399;
      font-size: 20px;
      font-weight: 700;
      padding: 8px 12px;
      font-family: ui-monospace, monospace;
      margin: 8px 0 14px 0;
    }
    .toast-box {
      position: fixed;
      bottom: 16px;
      left: 16px;
      right: 16px;
      max-width: 380px;
      margin: 0 auto;
      background: var(--bg-surface);
      border: 1px solid var(--accent-emerald);
      color: var(--text-primary);
      padding: 11px 14px;
      border-radius: 10px;
      box-shadow: 0 12px 24px -4px rgba(0,0,0,0.6);
      font-size: 12.5px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 1000;
    }

    /* ─── TERMS & CURRENCY SETTINGS ─── */
    .terms-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .terms-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (min-width: 1024px) {
      .terms-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .term-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      transition: border-color 0.2s ease;
    }
    .term-card:hover {
      border-color: var(--accent-sky);
    }
    .term-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .term-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .term-badge {
      font-size: 10px;
      font-family: ui-monospace, monospace;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--bg-canvas);
      color: var(--accent-sky);
      border: 1px solid var(--border-strong);
    }
    .term-range-badge {
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #34d399;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .term-regex-box {
      font-family: ui-monospace, monospace;
      font-size: 10px;
      color: var(--text-muted);
      background: var(--bg-canvas);
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid var(--border-strong);
      max-height: 48px;
      overflow-y: auto;
      word-break: break-all;
      direction: ltr;
      text-align: left;
    }
    .modal-box-large {
      max-width: 520px !important;
    }

    .quick-actions-3 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
      gap: 8px;
      margin-bottom: 8px;
    }
    .quick-actions-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
      gap: 8px;
      margin-bottom: 16px;
    }
    .section-kicker {
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .hidden { display: none !important; }`;
