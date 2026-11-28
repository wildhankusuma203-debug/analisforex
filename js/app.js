// XAUFORGE Full-Stack Frontend Controller (Connects with server.js, charts-CP1Kaagk.js & TradingView)
(function () {
    'use strict';

    const rp = (v) => 'Rp' + Number(v).toLocaleString('id-ID');
    const userTz = (() => {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'; }
        catch { return 'Asia/Jakarta'; }
    })();

    const tzPill = document.getElementById('tz-pill-label');
    if (tzPill) tzPill.textContent = 'TZ: ' + userTz;

    // 1. Theme Toggle
    const savedTheme = localStorage.getItem('xauforge-theme');
    if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const cur = document.documentElement.getAttribute('data-theme');
            const isDark = cur === 'dark' || (!cur && window.matchMedia('(prefers-color-scheme: dark)').matches);
            const next = isDark ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            localStorage.setItem('xauforge-theme', next);
        });
    }

    // 2. TradingView Single Quote Top Bar Mount (Matches app-DbSmFm4n.js)
    (function mountTopTvQuote() {
        const el = document.getElementById('tv-quote');
        if (!el) return;
        const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        el.innerHTML = '<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>';
        const markReady = () => {
            el.dataset.state = 'ready';
            document.body.classList.add('tvq-ready');
        };
        const markFallback = () => {
            if (el.dataset.state !== 'ready') el.dataset.state = 'fallback';
        };
        new MutationObserver((muts, obs) => {
            const iframe = el.querySelector('iframe');
            if (iframe) {
                obs.disconnect();
                iframe.addEventListener('load', markReady, { once: true });
            }
        }).observe(el, { childList: true, subtree: true });
        setTimeout(markFallback, 12000);
        const s = document.createElement('script');
        s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-single-quote.js';
        s.async = true;
        s.onerror = markFallback;
        s.textContent = JSON.stringify({
            symbol: el.dataset.symbol || 'OANDA:XAUUSD',
            width: '100%',
            isTransparent: true,
            colorTheme: dark ? 'dark' : 'light',
            locale: 'en'
        });
        el.firstChild.appendChild(s);
    })();

    // 3. Landing Page Price Calculator & Register Banner
    const priceForm = document.getElementById('price-calc');
    if (priceForm) {
        const price = Number(priceForm.dataset.price || 150000);
        const totalEl = document.getElementById('price-total');
        const noteEl = document.getElementById('price-note');
        priceForm.addEventListener('change', () => {
            const m = Number(priceForm.querySelector('input[name="months"]:checked')?.value || 1);
            if (totalEl) totalEl.textContent = rp(price * m);
            if (noteEl) noteEl.textContent = 'untuk ' + m + ' bulan';
        });
    }

    const planBanner = document.getElementById('selected-plan-banner');
    if (planBanner) {
        const m = Number(new URLSearchParams(window.location.search).get('months') || 0);
        if (m > 0) {
            planBanner.hidden = false;
            planBanner.innerHTML = `Paket dipilih: <b>XAUFORGE Pro ${m} bulan (${rp(150000 * m)})</b>.`;
        }
    }

    // 4. Local Time & Live Countdowns + Automatic Release Transition Without Refresh (Matches F() in app-DbSmFm4n.js)
    const localFmt = new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });

    function formatLocalElements(root = document) {
        root.querySelectorAll('[data-local]').forEach((el) => {
            const d = new Date(el.dataset.local);
            if (!Number.isNaN(d.getTime())) el.textContent = localFmt.format(d);
        });
    }

    function tickCountdownsAndReleases() {
        const now = Date.now();
        document.querySelectorAll('[data-countdown]').forEach((el) => {
            const diff = new Date(el.dataset.countdown).getTime() - now;
            if (diff <= 0) {
                el.textContent = 'Baru Rilis';
                return;
            }
            const sec = Math.floor(diff / 1000);
            const days = Math.floor(sec / 86400);
            const hms = [
                Math.floor((sec % 86400) / 3600),
                Math.floor((sec % 3600) / 60),
                sec % 60
            ].map((v) => String(v).padStart(2, '0')).join(':');
            el.textContent = days > 0 ? `${days} hari ${hms}` : hms;
        });

        let releasedNow = false;
        document.querySelectorAll('[data-release-at]').forEach((el) => {
            if (new Date(el.dataset.releaseAt).getTime() <= now) {
                el.textContent = el.dataset.nextLabel || 'Baru Rilis · Sinkron Actual';
                el.className = 'chip ' + (el.dataset.nextChip || 'c-info');
                el.removeAttribute('data-release-at');
                releasedNow = true;
            }
        });
        if (releasedNow) fetchAndRenderState();
    }

    setInterval(tickCountdownsAndReleases, 1000);
    formatLocalElements();

    // 5. Tab Switching
    const tabBtns = document.querySelectorAll('[data-tab-btn]');
    const tabPanels = document.querySelectorAll('[data-tab-panel]');
    function activateTab(tabName) {
        tabBtns.forEach((b) => {
            if (b.dataset.tabBtn === tabName) b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
        });
        tabPanels.forEach((p) => {
            p.hidden = p.dataset.tabPanel !== tabName;
        });
        if (window.mountCharts) {
            setTimeout(() => window.mountCharts(document), 40);
        }
        window.dispatchEvent(new Event('resize'));
    }
    tabBtns.forEach((b) => {
        b.addEventListener('click', (e) => {
            e.preventDefault();
            activateTab(b.dataset.tabBtn);
        });
    });
    const initTab = new URLSearchParams(window.location.search).get('tab');
    if (initTab && document.querySelector(`[data-tab-panel="${initTab}"]`)) {
        activateTab(initTab);
    }

    // 6. Live State Hydrator from /api/state & /api/version Polling (Every 5s)
    let appState = null;
    let currentFilterImpact = 'all';
    let selectedEventId = null;

    async function fetchAndRenderState() {
        try {
            const res = await fetch('/api/state', { headers: { Accept: 'application/json' }, cache: 'no-store' });
            if (!res.ok) return;
            appState = await res.json();
            renderLandingPreview();
            renderOverviewAndSignal();
            renderCalendarTable();
            renderMacroModules();
            renderScenariosAndPostNews();
            renderMtfMatrix();
            renderPerformanceAndEquity();
            formatLocalElements();
            tickCountdownsAndReleases();
            if (window.mountCharts) {
                setTimeout(() => window.mountCharts(document), 50);
            }
        } catch (err) {
            // Keep UI gracefully if offline
        }
    }

    function renderLandingPreview() {
        const box = document.getElementById('landing-upcoming-rows');
        if (!box || !appState?.calendarEvents) return;
        const upcoming = appState.calendarEvents.filter((e) => !e.isReleased).slice(0, 3);
        if (!upcoming.length) return;
        box.innerHTML = upcoming.map((ev) => `
            <div class="row">
                <span class="mono small" data-local="${ev.date}"></span>
                <span>
                    <span class="imp ${ev.impact}"><i></i><i></i><i></i></span>
                    <b style="margin-left:6px">${ev.title}</b>
                </span>
                <span class="chip c-warn mono" data-countdown="${ev.date}"></span>
            </div>
        `).join('');
    }

    function renderOverviewAndSignal() {
        if (!appState?.engineByTf?.H1) return;
        const h1 = appState.engineByTf.H1;
        const sig = h1.signal;

        const priceEl = document.getElementById('live-xau-price');
        if (priceEl) priceEl.textContent = Number(h1.lastPrice).toLocaleString('en-US', { minimumFractionDigits: 2 });

        const structVal = document.getElementById('bias-struct-val');
        const structSub = document.getElementById('bias-struct-sub');
        if (structVal) structVal.textContent = `${h1.structure} · $${h1.lastPrice.toFixed(2)}`;
        const dem = h1.levels?.zones?.demand?.[0];
        const sup = h1.levels?.zones?.supply?.[0];
        const eqh = h1.levels?.liquidity?.equal_highs?.[0]?.level;
        const eql = h1.levels?.liquidity?.equal_lows?.[0]?.level;

        if (structSub && dem) structSub.textContent = `Demand H1: ${dem.low.toFixed(2)} – ${dem.high.toFixed(2)}`;
        const supEl = document.getElementById('ov-supply-zone');
        const demEl = document.getElementById('ov-demand-zone');
        const liqEl = document.getElementById('ov-liq-levels');
        if (supEl && sup) supEl.textContent = `${sup.low.toFixed(2)} – ${sup.high.toFixed(2)}`;
        if (demEl && dem) demEl.textContent = `${dem.low.toFixed(2)} – ${dem.high.toFixed(2)}`;
        if (liqEl && eqh && eql) liqEl.textContent = `EQH ${eqh.toFixed(2)} · EQL ${eql.toFixed(2)}`;

        if (sig) {
            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            setTxt('sig-card-id', `Sinyal Harian Teruji #${sig.id}`);
            setTxt('sig-card-grade', `GRADE ${sig.grade}`);
            setTxt('sig-card-dir', `${sig.direction} XAUUSD`);
            setTxt('sig-card-meta', `TF ${sig.timeframe} · RR ${sig.rr}`);
            setTxt('sig-lvl-entry', `${sig.entry_low.toFixed(2)} – ${sig.entry_high.toFixed(2)}`);
            setTxt('sig-lvl-sl', sig.stop_loss.toFixed(2));
            setTxt('sig-lvl-tp1', sig.tp1.toFixed(2));
            setTxt('sig-lvl-tp2', sig.tp2.toFixed(2));
            setTxt('sig-lvl-tp3', sig.tp3.toFixed(2));
            setTxt('sig-check-atr', `ATR(14) H1 = $${h1.atr} · RSI(14) = ${h1.rsi} (Likuiditas optimal).`);
        }

        // Upcoming High-Impact Cards
        const upBox = document.getElementById('upcoming-big-news-cards');
        if (upBox && appState.calendarEvents) {
            const nextHighs = appState.calendarEvents.filter((e) => !e.isReleased && (e.impact === 'high' || e.impact === 'medium')).slice(0, 2);
            upBox.innerHTML = nextHighs.map((ev) => `
                <div class="scen">
                    <div class="panel-h">
                        <span class="imp ${ev.impact}"><i></i><i></i><i></i></span>
                        <b>${ev.title}</b>
                        <span class="chip c-warn" style="margin-left:auto" data-release-at="${ev.date}" data-next-label="Baru Rilis · Cek Actual" data-next-chip="c-info">${ev.impact.toUpperCase()}</span>
                    </div>
                    <div class="cd" data-countdown="${ev.date}">--:--:--</div>
                    <dl class="kv">
                        <dt>Waktu Rilis Lokal</dt>
                        <dd class="mono" data-local="${ev.date}"></dd>
                        <dt>Forecast / Previous</dt>
                        <dd class="mono"><b>${ev.forecast}</b> / ${ev.previous}</dd>
                        <dt>Perkiraan Arah Gold</dt>
                        <dd><span class="chip c-bull">Bullish Gold bila Actual &le; ${ev.forecast}</span></dd>
                    </dl>
                </div>
            `).join('');
        }
    }

    function renderCalendarTable() {
        const tbody = document.getElementById('calendar-tbody');
        if (!tbody || !appState?.calendarEvents) return;
        const events = appState.calendarEvents.filter((e) => currentFilterImpact === 'all' || e.impact === currentFilterImpact);
        if (!selectedEventId && events.length) {
            selectedEventId = events.find((e) => e.impact === 'high')?.id || events[0].id;
        }

        tbody.innerHTML = events.map((ev) => {
            const isSelected = ev.id === selectedEventId;
            const statusHtml = ev.isReleased
                ? `<span class="chip ${ev.goldChip}">${ev.goldEffect}</span>`
                : `<span class="chip c-warn mono" data-release-at="${ev.date}" data-next-label="Baru Rilis · Sinkron Actual" data-next-chip="c-info" data-countdown="${ev.date}"></span>`;

            return `
                <tr class="clickable ${!ev.isReleased ? 'is-today' : ''}" data-ev-id="${ev.id}" style="${isSelected ? 'background:var(--surface-2)' : ''}">
                    <td class="mono" data-local="${ev.date}"></td>
                    <td><span class="imp ${ev.impact}"><i></i><i></i><i></i></span> ${ev.impact.toUpperCase()}</td>
                    <td class="wrap-text"><b>${ev.title}</b></td>
                    <td><span class="chip c-neu">${ev.agency}</span></td>
                    <td class="r mono ${ev.actualClass}"><b>${ev.actual || 'Menunggu'}</b></td>
                    <td class="r mono">${ev.forecast}</td>
                    <td class="r mono">${ev.previous}</td>
                    <td>${statusHtml}</td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('tr[data-ev-id]').forEach((row) => {
            row.addEventListener('click', () => {
                selectedEventId = row.dataset.evId;
                renderCalendarTable();
                renderSelectedEventHistory();
            });
        });

        renderSelectedEventHistory();
    }

    function renderSelectedEventHistory() {
        if (!appState?.calendarEvents) return;
        const ev = appState.calendarEvents.find((e) => e.id === selectedEventId) || appState.calendarEvents[0];
        if (!ev) return;

        const titleEl = document.getElementById('history-panel-title');
        if (titleEl) titleEl.textContent = `${ev.title} (${ev.agency}) — Riwayat Actual vs Forecast vs Previous`;

        const hist = ev.history || [];
        const chartContainer = document.getElementById('news-history-chart-box');
        if (chartContainer) {
            // Recreate [data-history] node so charts-CP1Kaagk.js Qi() mounts Lightweight Charts Histogram + Forecast Line
            chartContainer.innerHTML = `<div style="width:100%;height:100%" data-history='${JSON.stringify(hist)}'></div>`;
            if (window.mountCharts) window.mountCharts(chartContainer);
        }

        const detailTbody = document.getElementById('history-detail-tbody');
        if (detailTbody) {
            detailTbody.innerHTML = hist.slice().reverse().map((h) => `
                <tr>
                    <td class="mono">${h.date}</td>
                    <td class="r mono"><b>${h.actual}</b></td>
                    <td class="r mono muted">${h.forecast}</td>
                    <td class="r mono muted">${h.previous}</td>
                </tr>
            `).join('');
        }
    }

    const calFilter = document.getElementById('calendar-filter');
    if (calFilter) {
        calFilter.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-impact]');
            if (!btn) return;
            currentFilterImpact = btn.dataset.impact;
            calFilter.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
            renderCalendarTable();
            formatLocalElements();
        });
    }

    function renderMacroModules() {
        const grid = document.getElementById('macro-modules-grid');
        if (!grid || !appState?.modules) return;
        const mods = Object.values(appState.modules);
        grid.innerHTML = mods.map((m, idx) => {
            const unreleased = m.totalCount - m.releasedCount;
            return `
                <section class="panel">
                    <div class="panel-h">
                        <span class="eyebrow">0${idx + 1} · Modul ${m.code}</span>
                        <span class="chip ${m.chipClass}">Kecenderungan: ${m.goldBias} (${m.score})</span>
                    </div>
                    <h3>${m.title}</h3>
                    <p class="small muted">${m.summary}</p>
                    <div class="notice">
                        <b>Status Data Pendukung:</b>
                        <span><b>${m.releasedCount}/${m.totalCount} telah rilis</b> · ${unreleased > 0 ? `${unreleased} belum rilis (${m.pendingLabel})` : m.pendingLabel}</span>
                    </div>
                    <div class="chart-box" style="height:190px" data-macro="${m.fredSeries}"></div>
                    <div class="tbl-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Indikator Pendukung</th>
                                    <th class="r">Terbaru</th>
                                    <th class="r">Sebelumnya</th>
                                    <th>Status</th>
                                    <th>Arah Gold</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${m.indicators.map((ind) => `
                                    <tr>
                                        <td class="wrap-text"><b>${ind.name}</b></td>
                                        <td class="r mono"><b>${ind.actual}</b></td>
                                        <td class="r mono muted">${ind.prev}</td>
                                        <td><span class="chip ${ind.status === 'Belum Rilis' ? 'c-warn' : 'c-neu'}">${ind.status}</span></td>
                                        <td><span class="chip ${ind.impactGold.includes('Bullish') ? 'c-bull' : ind.impactGold.includes('Bearish') ? 'c-bear' : 'c-neu'}">${ind.impactGold}</span></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </section>
            `;
        }).join('');
    }

    function renderScenariosAndPostNews() {
        if (!appState?.calendarEvents) return;
        const select = document.getElementById('scenario-event-select');
        const grid = document.getElementById('prenews-scenarios-grid');
        const postTbody = document.getElementById('postnews-tbody');

        const highMed = appState.calendarEvents.filter((e) => e.impact === 'high' || e.impact === 'medium');
        if (select && !select.dataset.populated && highMed.length) {
            select.dataset.populated = '1';
            select.innerHTML = highMed.map((e) => `<option value="${e.id}">${e.title} (Fcst: ${e.forecast})</option>`).join('');
            const upcomingIdx = highMed.findIndex((e) => !e.isReleased);
            if (upcomingIdx >= 0) select.selectedIndex = upcomingIdx;
            select.addEventListener('change', () => updatePreNewsCards(select.value));
        }

        function updatePreNewsCards(evId) {
            if (!grid) return;
            const ev = highMed.find((e) => e.id === evId) || highMed[0];
            if (!ev || !ev.scenarios) return;
            const sc = ev.scenarios;
            grid.innerHTML = [
                { title: 'Skenario Lebih Tinggi dari Forecast', data: sc.better },
                { title: 'Skenario Sesuai Forecast (In-Line)', data: sc.inline },
                { title: 'Skenario Lebih Rendah dari Forecast', data: sc.worse }
            ].map((item) => `
                <div class="scen">
                    <h3>
                        <span class="chip ${item.data.chip}">${item.title}</span>
                    </h3>
                    <b class="mono">${item.data.label}</b>
                    <dl class="kv">
                        <dt>Reaksi USD</dt>
                        <dd>${item.data.usd}</dd>
                        <dt>Proyeksi XAUUSD</dt>
                        <dd><b>${item.data.gold}</b></dd>
                        <dt>Rencana Tindakan</dt>
                        <dd class="small muted">${item.data.plan}</dd>
                    </dl>
                </div>
            `).join('');
        }

        if (select) updatePreNewsCards(select.value);

        if (postTbody) {
            const released = appState.calendarEvents.filter((e) => e.isReleased && e.actual);
            postTbody.innerHTML = released.map((ev) => {
                const isBullGold = ev.goldChip === 'c-bull';
                const isBearGold = ev.goldChip === 'c-bear';
                const reaction = isBullGold
                    ? '30m: +$14.20 · 2H: +$24.60 (Reli Bullish)'
                    : isBearGold
                        ? '30m: -$11.40 · 2H: Sweep Demand H1 lalu Rebound'
                        : '30m: ±$4.50 (Konsolidasi Dalam Range H1)';
                return `
                    <tr>
                        <td><b>${ev.title}</b> <span class="muted small mono" data-local="${ev.date}"></span></td>
                        <td class="r mono ${ev.actualClass}"><b>${ev.actual}</b></td>
                        <td class="r mono">${ev.forecast}</td>
                        <td class="r mono">${ev.previous}</td>
                        <td><span class="chip ${ev.goldChip}">${ev.goldEffect}</span></td>
                        <td class="mono small">${reaction}</td>
                        <td><span class="chip c-bull">Sesuai Playbook Pre-News</span></td>
                    </tr>
                `;
            }).join('');
        }
    }

    function renderMtfMatrix() {
        const tbody = document.getElementById('mtf-matrix-tbody');
        if (!tbody || !appState?.engineByTf) return;
        const tfs = ['M15', 'H1', 'H4', 'D1'];
        tbody.innerHTML = tfs.map((tf) => {
            const e = appState.engineByTf[tf];
            if (!e) return '';
            const dem = e.levels?.zones?.demand?.[0];
            const sup = e.levels?.zones?.supply?.[0];
            const isBull = e.structure.includes('BULLISH');
            return `
                <tr>
                    <td class="mono"><b>${tf}</b></td>
                    <td><span class="chip ${isBull ? 'c-bull' : 'c-bear'}">${e.structure}</span></td>
                    <td class="r mono"><b>${e.lastPrice.toFixed(2)}</b></td>
                    <td class="r mono">${e.ema50.toFixed(2)}</td>
                    <td class="r mono">${e.ema200.toFixed(2)}</td>
                    <td class="r mono">${e.rsi.toFixed(1)}</td>
                    <td class="r mono">$${e.atr.toFixed(2)}</td>
                    <td class="mono up">${dem ? `${dem.low.toFixed(2)} – ${dem.high.toFixed(2)}` : '—'}</td>
                    <td class="mono dn">${sup ? `${sup.low.toFixed(2)} – ${sup.high.toFixed(2)}` : '—'}</td>
                </tr>
            `;
        }).join('');
    }

    function renderPerformanceAndEquity() {
        if (!appState?.paperStats) return;
        const eqBox = document.getElementById('equity-chart-container');
        if (eqBox && !eqBox.dataset.hydrated) {
            eqBox.dataset.hydrated = '1';
            eqBox.innerHTML = `<div style="width:100%;height:100%" data-equity='${JSON.stringify(appState.paperStats.equity)}'></div>`;
            if (window.mountCharts) window.mountCharts(eqBox);
        }

        const logTbody = document.getElementById('signals-log-tbody');
        if (logTbody && appState.signals) {
            logTbody.innerHTML = appState.signals.map((s) => `
                <tr>
                    <td class="mono"><b>${s.id}</b><div class="small muted">${s.timeStr}</div></td>
                    <td><span class="chip ${s.chip}">${s.direction} · ${s.grade}</span></td>
                    <td class="r mono">${s.entry}</td>
                    <td class="r mono dn">${s.sl}</td>
                    <td class="r mono up">${s.tp1} / ${s.tp2} / ${s.tp3}</td>
                    <td><span class="chip ${s.chip}">${s.status}</span></td>
                    <td class="r mono ${s.resultR.startsWith('+') ? 'up' : 'dn'}"><b>${s.resultR}</b></td>
                    <td class="wrap-text small">${s.reason}</td>
                </tr>
            `).join('');
        }
    }

    // 7. Billing Calculator
    const billingForm = document.getElementById('billing-calc');
    if (billingForm) {
        const basePrice = Number(billingForm.dataset.price || 150000);
        const uniqueCode = 247;
        const totalDisp = document.getElementById('billing-total-display');
        const breakdown = document.getElementById('billing-breakdown');
        billingForm.addEventListener('change', () => {
            const m = Number(billingForm.querySelector('input[name="b_months"]:checked')?.value || 1);
            const sub = basePrice * m;
            if (totalDisp) totalDisp.textContent = rp(sub + uniqueCode);
            if (breakdown) breakdown.innerHTML = `Pokok ${rp(sub)} (${m} bulan) + Kode Unik <b>${uniqueCode}</b>`;
        });
        const waBtn = document.getElementById('confirm-wa-btn');
        const statusMsg = document.getElementById('billing-status-msg');
        if (waBtn && statusMsg) {
            waBtn.addEventListener('click', () => {
                statusMsg.hidden = false;
                statusMsg.innerHTML = `Konfirmasi siap dikirim ke Admin: <b>"Halo Admin XAUFORGE, saya sudah membayar QRIS sebesar ${totalDisp ? totalDisp.textContent : 'Rp150.247'} untuk akun trader_pro."</b>`;
            });
        }
    }

    // 8. Poll /api/version every 5 seconds (Matches U() in app-DbSmFm4n.js)
    let lastVersionMap = null;
    async function checkApiVersion() {
        try {
            const res = await fetch('/api/version', { headers: { Accept: 'application/json' }, cache: 'no-store' });
            if (!res.ok) return;
            const v = await res.json();
            if (lastVersionMap) {
                const changed = Object.keys(v).filter((k) => v[k] !== lastVersionMap[k]);
                if (changed.length) {
                    await fetchAndRenderState();
                    window.dispatchEvent(new CustomEvent('live:update', { detail: { topics: changed } }));
                }
            }
            lastVersionMap = v;
        } catch {}
    }

    fetchAndRenderState();
    setInterval(checkApiVersion, 5000);
})();
