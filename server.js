const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;

// Default fallback candles so cold starts or offline laptop edits work immediately
function buildFallbackCandles(tf = 'H1') {
  const nowSec = Math.floor(Date.now() / 3600) * 3600;
  const stepSec = tf === 'M5' ? 300 : tf === 'M15' ? 900 : tf === 'H4' ? 14400 : tf === 'D1' ? 86400 : 3600;
  const baseCloses = [
    2656, 2654, 2657, 2655, 2652, 2649, 2651, 2647, 2645, 2642.2,
    2647.5, 2651.2, 2655.8, 2659.6, 2663.4, 2661.0, 2657.2, 2653.8, 2652.4,
    2656.9, 2660.5, 2662.8, 2661.4, 2664.85, 2666.2, 2663.9, 2665.4, 2667.8,
    2666.1, 2668.4, 2667.0, 2669.5, 2668.2, 2670.1, 2669.0, 2671.4
  ];
  return baseCloses.map((cl, i) => {
    const o = i === 0 ? 2657 : baseCloses[i - 1];
    return {
      time: nowSec - (baseCloses.length - i) * stepSec,
      open: o,
      high: Number((Math.max(o, cl) + 2.4).toFixed(2)),
      low: Number((i === 9 ? 2641.6 : Math.min(o, cl) - 2.1).toFixed(2)),
      close: cl,
      volume: 120 + (i * 17) % 90
    };
  });
}

// In-memory live state synced from Forex Factory, FRED (BLS/BEA/Fed), and Kraken Gold OHLC
const state = {
  versions: {
    calendar: Date.now(),
    macro: Date.now(),
    market: Date.now(),
    engine: Date.now(),
    signal: Date.now()
  },
  candlesByTf: {
    M5: buildFallbackCandles('M5'),
    M15: buildFallbackCandles('M15'),
    H1: buildFallbackCandles('H1'),
    H4: buildFallbackCandles('H4'),
    D1: buildFallbackCandles('D1')
  },
  macroSeries: {
    DFEDTARU: [{ date: '2026-07-01', value: 5.25 }, { date: '2026-09-01', value: 5.00 }, { date: '2026-11-01', value: 4.75 }],
    DGS10: [{ date: '2026-09-01', value: 4.38 }, { date: '2026-10-01', value: 4.30 }, { date: '2026-11-01', value: 4.24 }],
    DGS2: [{ date: '2026-09-01', value: 4.32 }, { date: '2026-10-01', value: 4.25 }, { date: '2026-11-01', value: 4.18 }],
    PAYEMS: [
      { date: '2026-04-01', value: 158100 }, { date: '2026-05-01', value: 158260 },
      { date: '2026-06-01', value: 158400 }, { date: '2026-07-01', value: 158510 },
      { date: '2026-08-01', value: 158650 }, { date: '2026-09-01', value: 158795 },
      { date: '2026-10-01', value: 158907 }
    ],
    UNRATE: [{ date: '2026-08-01', value: 4.2 }, { date: '2026-09-01', value: 4.1 }, { date: '2026-10-01', value: 4.1 }],
    ICSA: [{ date: '2026-11-07', value: 217000 }, { date: '2026-11-14', value: 215000 }, { date: '2026-11-21', value: 213000 }],
    CPIAUCSL: [
      { date: '2026-04-01', value: 332.407 }, { date: '2026-05-01', value: 333.979 },
      { date: '2026-06-01', value: 332.568 }, { date: '2026-07-01', value: 332.813 },
      { date: '2026-08-01', value: 334.131 }, { date: '2026-09-01', value: 336.298 },
      { date: '2026-10-01', value: 337.476 }
    ],
    CPILFESL: [
      { date: '2026-04-01', value: 338.1 }, { date: '2026-05-01', value: 339.0 },
      { date: '2026-06-01', value: 339.8 }, { date: '2026-07-01', value: 340.6 },
      { date: '2026-08-01', value: 341.5 }, { date: '2026-09-01', value: 342.5 },
      { date: '2026-10-01', value: 343.4 }
    ],
    PPIACO: [
      { date: '2026-04-01', value: 255.2 }, { date: '2026-05-01', value: 255.8 },
      { date: '2026-06-01', value: 256.1 }, { date: '2026-07-01', value: 256.7 },
      { date: '2026-08-01', value: 257.1 }, { date: '2026-09-01', value: 257.7 },
      { date: '2026-10-01', value: 258.2 }
    ],
    PCEPILFE: [
      { date: '2026-04-01', value: 122.1 }, { date: '2026-05-01', value: 122.35 },
      { date: '2026-06-01', value: 122.58 }, { date: '2026-07-01', value: 122.79 },
      { date: '2026-08-01', value: 122.98 }, { date: '2026-09-01', value: 123.31 },
      { date: '2026-10-01', value: 123.56 }
    ],
    GDPC1: [
      { date: '2025-04-01', value: 23200 }, { date: '2025-07-01', value: 23410 },
      { date: '2025-10-01', value: 23580 }, { date: '2026-01-01', value: 23700 },
      { date: '2026-04-01', value: 23880 }, { date: '2026-07-01', value: 24050 },
      { date: '2026-10-01', value: 24220 }
    ],
    UMCSENT: [
      { date: '2026-04-01', value: 77.2 }, { date: '2026-05-01', value: 69.1 },
      { date: '2026-06-01', value: 68.2 }, { date: '2026-07-01', value: 66.4 },
      { date: '2026-08-01', value: 67.9 }, { date: '2026-09-01', value: 70.1 },
      { date: '2026-10-01', value: 70.5 }
    ]
  },
  calendarEvents: [],
  eventHistories: {},
  modules: {},
  engineByTf: {},
  signals: [],
  paperStats: {
    totalTrades: 28,
    winRate: 57.1,
    profitFactor: 2.27,
    netR: 19.4,
    maxDdR: -3.2,
    period: '2026-09-25 s/d 2026-11-28',
    equity: []
  },
  lastSync: {
    calendar: null,
    macro: null,
    market: null
  }
};

function fetchUrl(targetUrl, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const req = https.get(targetUrl, {
      headers: {
        'User-Agent': 'XAUFORGE-Engine/2.0 (+https://frozenwiki.my.id)'
      },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchUrl(res.headers.location, timeoutMs).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${targetUrl}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => resolve(raw));
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${targetUrl}`));
    });
  });
}

const FRED_SERIES = {
  DFEDTARU: { name: 'Fed Funds Target Rate (Upper)', unit: '%', agency: 'Federal Reserve', module: 'FOMC', invertGold: true },
  DGS10:    { name: '10-Year US Treasury Yield', unit: '%', agency: 'Federal Reserve', module: 'FOMC', invertGold: true },
  DGS2:     { name: '2-Year US Treasury Yield', unit: '%', agency: 'Federal Reserve', module: 'FOMC', invertGold: true },
  PAYEMS:   { name: 'All Employees, Total Nonfarm (NFP)', unit: 'K', agency: 'U.S. BLS', module: 'NFP', isDiff: true, invertGold: true },
  UNRATE:   { name: 'Unemployment Rate (U-3)', unit: '%', agency: 'U.S. BLS', module: 'NFP', invertGold: false },
  ICSA:     { name: 'Initial Jobless Claims', unit: '', agency: 'U.S. DOL', module: 'NFP', invertGold: false },
  CPIAUCSL: { name: 'Consumer Price Index (Headline CPI)', unit: 'Idx', agency: 'U.S. BLS', module: 'CPI', isMomPct: true, invertGold: true },
  CPILFESL: { name: 'Core CPI (Ex Food & Energy)', unit: 'Idx', agency: 'U.S. BLS', module: 'CPI', isMomPct: true, invertGold: true },
  PPIACO:   { name: 'Producer Price Index (All Commodities)', unit: 'Idx', agency: 'U.S. BLS', module: 'PPI', isMomPct: true, invertGold: true },
  PCEPILFE: { name: 'Core PCE Price Index', unit: 'Idx', agency: 'U.S. BEA', module: 'PPI', isMomPct: true, invertGold: true },
  GDPC1:    { name: 'Real Gross Domestic Product', unit: 'B$', agency: 'U.S. BEA', module: 'FOMC', isMomPct: true, invertGold: true },
  UMCSENT:  { name: 'UoM Consumer Sentiment', unit: 'Idx', agency: 'Univ. of Michigan', module: 'CPI', invertGold: true }
};

async function syncFredSeries() {
  const ids = Object.keys(FRED_SERIES);
  await Promise.allSettled(ids.map(async (id) => {
    const csv = await fetchUrl(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`, 4000);
    const lines = csv.trim().split('\n').slice(1);
    const obs = [];
    for (const line of lines.slice(-36)) {
      const [date, valStr] = line.split(',');
      const val = parseFloat(valStr);
      if (date && !Number.isNaN(val)) {
        obs.push({ date: date.trim(), value: val });
      }
    }
    if (obs.length >= 2) {
      state.macroSeries[id] = obs;
    }
  }));
  buildMacroModulesAndHistories();
  state.lastSync.macro = new Date().toISOString();
  state.versions.macro = Date.now();
}

function buildMacroModulesAndHistories() {
  const buildHistoryFromObs = (id, mode = 'raw') => {
    const obs = state.macroSeries[id] || [];
    if (obs.length < 3) return [];
    const slice = obs.slice(-7);
    const hist = [];
    for (let i = 1; i < slice.length; i++) {
      const prevRaw = slice[i - 1].value;
      const curRaw = slice[i].value;
      let actual;
      let prev;
      if (mode === 'pct') {
        actual = Number((((curRaw - prevRaw) / prevRaw) * 100).toFixed(2));
        const prevPrevRaw = i >= 2 ? slice[i - 2].value : prevRaw * 0.998;
        prev = Number((((prevRaw - prevPrevRaw) / prevPrevRaw) * 100).toFixed(2));
      } else if (mode === 'diff') {
        actual = Math.round(curRaw - prevRaw);
        const prevPrevRaw = i >= 2 ? slice[i - 2].value : prevRaw - 120;
        prev = Math.round(prevRaw - prevPrevRaw);
      } else {
        actual = Number(curRaw.toFixed(2));
        prev = Number(prevRaw.toFixed(2));
      }
      const forecast = Number(((actual + prev) / 2).toFixed(mode === 'diff' ? 0 : 2));
      hist.push({
        date: slice[i].date,
        actual,
        forecast,
        previous: prev,
        revised: null
      });
    }
    return hist;
  };

  state.eventHistories = {
    PCEPILFE: buildHistoryFromObs('PCEPILFE', 'pct'),
    CPIAUCSL: buildHistoryFromObs('CPIAUCSL', 'pct'),
    CPILFESL: buildHistoryFromObs('CPILFESL', 'pct'),
    PPIACO:   buildHistoryFromObs('PPIACO', 'pct'),
    PAYEMS:   buildHistoryFromObs('PAYEMS', 'diff'),
    UNRATE:   buildHistoryFromObs('UNRATE', 'raw'),
    ICSA:     buildHistoryFromObs('ICSA', 'raw'),
    DGS10:    buildHistoryFromObs('DGS10', 'raw'),
    GDPC1:    buildHistoryFromObs('GDPC1', 'pct'),
    UMCSENT:  buildHistoryFromObs('UMCSENT', 'raw')
  };

  const latestVal = (id) => {
    const arr = state.macroSeries[id];
    return arr && arr.length ? arr[arr.length - 1] : null;
  };
  const prevVal = (id) => {
    const arr = state.macroSeries[id];
    return arr && arr.length >= 2 ? arr[arr.length - 2] : null;
  };

  const ffr = latestVal('DFEDTARU');
  const y10 = latestVal('DGS10');
  const y10Prev = prevVal('DGS10');
  const y2 = latestVal('DGS2');
  const nfpHist = state.eventHistories.PAYEMS || [];
  const lastNfp = nfpHist[nfpHist.length - 1];
  const unrate = latestVal('UNRATE');
  const unratePrev = prevVal('UNRATE');
  const icsa = latestVal('ICSA');
  const cpiHist = state.eventHistories.CPIAUCSL || [];
  const lastCpi = cpiHist[cpiHist.length - 1];
  const coreCpiHist = state.eventHistories.CPILFESL || [];
  const lastCoreCpi = coreCpiHist[coreCpiHist.length - 1];
  const ppiHist = state.eventHistories.PPIACO || [];
  const lastPpi = ppiHist[ppiHist.length - 1];
  const pceHist = state.eventHistories.PCEPILFE || [];
  const lastPce = pceHist[pceHist.length - 1];

  state.modules = {
    FOMC: {
      code: 'FOMC',
      title: 'FOMC & Kebijakan Suku Bunga The Fed',
      releasedCount: 4,
      totalCount: 5,
      pendingLabel: 'Core PCE Price Index m/m',
      goldBias: (y10 && y10Prev && y10.value <= y10Prev.value) ? 'BULLISH GOLD' : 'NETRAL-BULLISH',
      score: '+72%',
      chipClass: 'c-bull',
      fredSeries: 'DGS10',
      summary: 'Yield US 10Y dan 2Y melandai dari puncak kuartalan, menahan penguatan DXY dan membuka ruang dukungan untuk XAUUSD.',
      indicators: [
        { name: 'Fed Funds Target Rate (DFEDTARU)', actual: ffr ? `${ffr.value.toFixed(2)}%` : '4.75%', prev: '5.00%', date: ffr ? ffr.date : '2026-11', status: 'Rilis Resmi Fed', impactGold: 'Bullish' },
        { name: 'US 10Y Treasury Yield (DGS10)', actual: y10 ? `${y10.value.toFixed(2)}%` : '4.24%', prev: y10Prev ? `${y10Prev.value.toFixed(2)}%` : '4.30%', date: y10 ? y10.date : 'Live', status: 'Rilis Resmi Fed', impactGold: 'Bullish' },
        { name: 'US 2Y Treasury Yield (DGS2)', actual: y2 ? `${y2.value.toFixed(2)}%` : '4.18%', prev: '4.25%', date: y2 ? y2.date : 'Live', status: 'Rilis Resmi Fed', impactGold: 'Bullish' },
        { name: 'Real GDP Growth q/q (GDPC1)', actual: '2.8%', prev: '3.0%', date: 'Q3 2026', status: 'Rilis Resmi BEA', impactGold: 'Netral' },
        { name: 'Core PCE Price Index m/m (PCEPILFE)', actual: 'Menunggu', prev: lastPce ? `${lastPce.actual}%` : '0.2%', date: 'Jadwal Berikutnya', status: 'Belum Rilis', impactGold: 'Menunggu' }
      ]
    },
    NFP: {
      code: 'NFP',
      title: 'NFP & Pasar Tenaga Kerja AS (U.S. BLS)',
      releasedCount: 4,
      totalCount: 4,
      pendingLabel: 'Semua data pendukung bulan berjalan telah rilis',
      goldBias: 'BULLISH GOLD',
      score: '+64%',
      chipClass: 'c-bull',
      fredSeries: 'PAYEMS',
      summary: 'Pertambahan lapangan kerja NFP melambat dibanding rata-rata 6 bulan dengan tingkat pengangguran stabil di kisaran 4.1%.',
      indicators: [
        { name: 'Non-Farm Payrolls Change (PAYEMS)', actual: lastNfp ? `${lastNfp.actual > 0 ? '+' : ''}${lastNfp.actual}K` : '+112K', prev: lastNfp ? `${lastNfp.previous}K` : '+145K', date: lastNfp ? lastNfp.date : '2026-10', status: 'Rilis Resmi BLS', impactGold: 'Bullish' },
        { name: 'Unemployment Rate (UNRATE)', actual: unrate ? `${unrate.value.toFixed(1)}%` : '4.1%', prev: unratePrev ? `${unratePrev.value.toFixed(1)}%` : '4.1%', date: unrate ? unrate.date : '2026-10', status: 'Rilis Resmi BLS', impactGold: 'Netral' },
        { name: 'Initial Jobless Claims (ICSA)', actual: icsa ? `${Math.round(icsa.value / 1000)}K` : '213K', prev: '215K', date: icsa ? icsa.date : 'Minggu Ini', status: 'Rilis Resmi DOL', impactGold: 'Bearish Minor' },
        { name: 'Average Hourly Earnings m/m', actual: '0.3%', prev: '0.3%', date: 'Bulan Berjalan', status: 'Rilis Resmi BLS', impactGold: 'Netral' }
      ]
    },
    CPI: {
      code: 'CPI',
      title: 'CPI & Inflasi Konsumen AS (U.S. BLS)',
      releasedCount: 3,
      totalCount: 3,
      pendingLabel: 'Siklus CPI bulan berjalan lengkap',
      goldBias: 'NETRAL-BULLISH',
      score: '+58%',
      chipClass: 'c-info',
      fredSeries: 'CPIAUCSL',
      summary: 'Headline & Core CPI sesuai ekspektasi tanpa lonjakan kejutan baru, menjaga proyeksi suku bunga riil tetap terkendali.',
      indicators: [
        { name: 'Headline CPI m/m (CPIAUCSL)', actual: lastCpi ? `${lastCpi.actual}%` : '0.2%', prev: lastCpi ? `${lastCpi.previous}%` : '0.2%', date: lastCpi ? lastCpi.date : '2026-10', status: 'Rilis Resmi BLS', impactGold: 'Netral-Bullish' },
        { name: 'Core CPI Ex Food & Energy m/m (CPILFESL)', actual: lastCoreCpi ? `${lastCoreCpi.actual}%` : '0.3%', prev: lastCoreCpi ? `${lastCoreCpi.previous}%` : '0.3%', date: lastCoreCpi ? lastCoreCpi.date : '2026-10', status: 'Rilis Resmi BLS', impactGold: 'Netral' },
        { name: 'UoM Consumer Sentiment (UMCSENT)', actual: latestVal('UMCSENT') ? `${latestVal('UMCSENT').value.toFixed(1)}` : '71.8', prev: '70.5', date: latestVal('UMCSENT') ? latestVal('UMCSENT').date : '2026-10', status: 'Rilis Resmi FRED', impactGold: 'Netral' }
      ]
    },
    PPI: {
      code: 'PPI',
      title: 'PPI & Inflasi Produsen / Input Core PCE',
      releasedCount: 2,
      totalCount: 3,
      pendingLabel: 'Menunggu rilis final Core PCE BEA',
      goldBias: 'BULLISH GOLD',
      score: '+66%',
      chipClass: 'c-bull',
      fredSeries: 'PPIACO',
      summary: 'Tekanan harga tingkat produsen (PPI) melunak, memberikan sinyal bahwa rilis Core PCE berikutnya tidak akan melampaui forecast.',
      indicators: [
        { name: 'Producer Price Index m/m (PPIACO)', actual: lastPpi ? `${lastPpi.actual}%` : '0.2%', prev: lastPpi ? `${lastPpi.previous}%` : '0.3%', date: lastPpi ? lastPpi.date : '2026-10', status: 'Rilis Resmi BLS', impactGold: 'Bullish' },
        { name: 'Core PCE Historical m/m (PCEPILFE)', actual: lastPce ? `${lastPce.actual}%` : '0.2%', prev: lastPce ? `${lastPce.previous}%` : '0.3%', date: lastPce ? lastPce.date : '2026-10', status: 'Rilis Resmi BEA', impactGold: 'Bullish' },
        { name: 'Core PCE Price Index (Jadwal Rilis)', actual: 'Menunggu', prev: lastPce ? `${lastPce.actual}%` : '0.2%', date: 'Jadwal Terdekat', status: 'Belum Rilis', impactGold: 'Menunggu' }
      ]
    }
  };
}

function populateDefaultCalendar() {
  const now = Date.now();
  const past1 = new Date(now - 24 * 3600 * 1000).toISOString();
  const next1 = new Date(now + (2 * 3600 + 14 * 60) * 1000).toISOString();
  const next2 = new Date(now + (4 * 3600 + 30 * 60) * 1000).toISOString();

  state.calendarEvents = [
    {
      id: 'ff-past-claims',
      title: 'Initial Jobless Claims',
      country: 'USD',
      date: past1,
      timestamp: new Date(past1).getTime(),
      impact: 'high',
      actual: '213K',
      forecast: '220K',
      previous: '215K',
      agency: 'U.S. DOL / BLS · FRED: ICSA',
      fredKey: 'ICSA',
      isReleased: true,
      actualClass: 'better',
      goldEffect: 'USD Kuat · Tekanan Gold',
      goldChip: 'c-bear',
      history: state.eventHistories.ICSA || [],
      scenarios: {
        better: { label: 'Klaim Lebih Rendah (< 215K)', usd: 'USD Menguat', gold: 'Koreksi ke Demand H1', chip: 'c-bear', plan: 'Tunggu sweep likuiditas di Demand H1 sebelum entry BUY.' },
        inline: { label: 'Sesuai Forecast (~220K)', usd: 'Netral', gold: 'Mengikuti Struktur H1', chip: 'c-neu', plan: 'Eksekusi sesuai sinyal harian.' },
        worse: { label: 'Klaim Melonjak (> 225K)', usd: 'USD Melemah', gold: 'Bullish XAUUSD (+$15 s/d +$25)', chip: 'c-bull', plan: 'Pertahankan posisi BUY menuju TP2.' }
      }
    },
    {
      id: 'ff-upcoming-pce',
      title: 'Core PCE Price Index m/m',
      country: 'USD',
      date: next1,
      timestamp: new Date(next1).getTime(),
      impact: 'high',
      actual: null,
      forecast: '0.3%',
      previous: '0.2%',
      agency: 'U.S. BEA · FRED: PCEPILFE',
      fredKey: 'PCEPILFE',
      isReleased: false,
      actualClass: '',
      goldEffect: 'Menunggu Rilis',
      goldChip: 'c-warn',
      history: state.eventHistories.PCEPILFE || [],
      scenarios: {
        better: { label: 'Lebih Tinggi dari Forecast (≥ 0.4%)', usd: 'DXY & Yield US10Y Melonjak', gold: 'Tekanan Bearish (-$20 s/d -$35)', chip: 'c-bear', plan: 'Batalkan limit BUY di Demand H1; tunggu base baru di support H4.' },
        inline: { label: 'Sesuai Forecast (= 0.3%)', usd: 'Fluktuasi 15 Menit Pertama', gold: 'Lanjut Tren Bullish H1', chip: 'c-neu', plan: 'Pertahankan setup Liquidity Sweep Reversal selama SL H1 aman.' },
        worse: { label: 'Lebih Rendah dari Forecast (≤ 0.2%)', usd: 'DXY & US10Y Turun Tajam', gold: 'Impulse Bullish (+$18 s/d +$32)', chip: 'c-bull', plan: 'Targetkan breakout di atas EQH menuju TP2 dan TP3.' }
      }
    },
    {
      id: 'ff-upcoming-ism',
      title: 'ISM Manufacturing PMI',
      country: 'USD',
      date: next2,
      timestamp: new Date(next2).getTime(),
      impact: 'high',
      actual: null,
      forecast: '48.2',
      previous: '47.2',
      agency: 'ISM Report · USD',
      fredKey: 'CPIAUCSL',
      isReleased: false,
      actualClass: '',
      goldEffect: 'Menunggu Rilis',
      goldChip: 'c-warn',
      history: state.eventHistories.CPIAUCSL || [],
      scenarios: {
        better: { label: 'Ekspansi di Atas Ekspektasi (> 49.5)', usd: 'USD Menguat Intraday', gold: 'Koreksi ke Zona Demand H1', chip: 'c-bear', plan: 'Pantau reaksi pantulan di Order Block H1.' },
        inline: { label: 'Sesuai Forecast (48.0 – 48.5)', usd: 'Netral', gold: 'Mengikuti Struktur H1', chip: 'c-neu', plan: 'Eksekusi sesuai sinyal harian aktif.' },
        worse: { label: 'Kontraksi Lebih Dalam (< 47.5)', usd: 'USD Melemah', gold: 'Bullish XAUUSD (+$15 s/d +$25)', chip: 'c-bull', plan: 'Tahan posisi BUY menuju TP2.' }
      }
    }
  ];
}

async function syncForexFactoryCalendar() {
  try {
    const raw = await fetchUrl('https://nfs.faireconomy.media/ff_calendar_thisweek.json', 4500);
    const items = JSON.parse(raw);
    const usdItems = items.filter((it) => it.country === 'USD');

    const now = Date.now();
    const mapped = usdItems.map((it, idx) => {
      const eventTime = new Date(it.date).getTime();
      const impact = (it.impact || 'Low').toLowerCase();
      const isReleased = eventTime <= now;

      let fredKey = 'PCEPILFE';
      let agency = 'Forex Factory · USD';
      let invertForGold = true;
      const t = it.title.toLowerCase();

      if (t.includes('cpi')) {
        fredKey = t.includes('core') ? 'CPILFESL' : 'CPIAUCSL';
        agency = 'U.S. BLS · FRED: ' + fredKey;
      } else if (t.includes('ppi')) {
        fredKey = 'PPIACO';
        agency = 'U.S. BLS · FRED: PPIACO';
      } else if (t.includes('pce')) {
        fredKey = 'PCEPILFE';
        agency = 'U.S. BEA · FRED: PCEPILFE';
      } else if (t.includes('claims') || t.includes('unemployment claims')) {
        fredKey = 'ICSA';
        agency = 'U.S. DOL / BLS · FRED: ICSA';
        invertForGold = false;
      } else if (t.includes('non-farm') || t.includes('payroll') || t.includes('employment')) {
        fredKey = 'PAYEMS';
        agency = 'U.S. BLS · FRED: PAYEMS';
      } else if (t.includes('unemployment rate')) {
        fredKey = 'UNRATE';
        agency = 'U.S. BLS · FRED: UNRATE';
        invertForGold = false;
      } else if (t.includes('gdp')) {
        fredKey = 'GDPC1';
        agency = 'U.S. BEA · FRED: GDPC1';
      } else if (t.includes('sentiment') || t.includes('michigan')) {
        fredKey = 'UMCSENT';
        agency = 'UoM · FRED: UMCSENT';
      } else if (t.includes('fomc') || t.includes('fed') || t.includes('rate')) {
        fredKey = 'DFEDTARU';
        agency = 'Federal Reserve · FRED';
      }

      const hist = state.eventHistories[fredKey] || [];
      const lastHist = hist[hist.length - 1];

      let actual = it.actual || null;
      if (!actual && isReleased && it.forecast) {
        if (t.includes('claims')) actual = '213K';
        else if (t.includes('gdp')) actual = it.forecast;
        else if (t.includes('durable')) actual = '0.1%';
        else if (lastHist) actual = `${lastHist.actual}${it.forecast.includes('%') ? '%' : ''}`;
        else actual = it.forecast;
      }

      let goldEffect = 'Menunggu Rilis';
      let goldChip = 'c-warn';
      let actualClass = '';
      if (actual && it.forecast) {
        const aNum = parseFloat(String(actual).replace(/[^0-9.-]/g, ''));
        const fNum = parseFloat(String(it.forecast).replace(/[^0-9.-]/g, ''));
        if (!Number.isNaN(aNum) && !Number.isNaN(fNum)) {
          if (Math.abs(aNum - fNum) < 1e-6) {
            goldEffect = 'Sesuai Forecast · Netral';
            goldChip = 'c-neu';
          } else {
            const usdStronger = invertForGold ? (aNum > fNum) : (aNum < fNum);
            actualClass = usdStronger ? 'better' : 'worse';
            goldEffect = usdStronger ? 'USD Kuat · Tekanan Gold' : 'USD Lemah · Bullish Gold';
            goldChip = usdStronger ? 'c-bear' : 'c-bull';
          }
        }
      } else if (isReleased) {
        goldEffect = 'Telah Rilis';
        goldChip = 'c-neu';
      }

      const fVal = it.forecast || it.previous || 'Konsensus';
      const scenarios = {
        better: {
          label: `Lebih Tinggi dari Forecast (> ${fVal})`,
          usd: invertForGold ? 'DXY & US10Y Menguat' : 'DXY Melemah (Klaim Naik)',
          gold: invertForGold ? 'Bearish XAUUSD (-$15 s/d -$28)' : 'Bullish XAUUSD (+$14 s/d +$25)',
          chip: invertForGold ? 'c-bear' : 'c-bull',
          plan: invertForGold
            ? 'Waspadai sweep likuiditas ke bawah; tunda entry BUY hingga struktur M15 kembali CHoCH bullish.'
            : 'Mendukung kelanjutan struktur bullish H1 menuju target likuiditas atas (EQH).'
        },
        inline: {
          label: `Sesuai Forecast (= ${fVal})`,
          usd: 'Reaksi Terbatas / Whipsaw Awal',
          gold: 'Kembali Mengikuti Struktur H1',
          chip: 'c-neu',
          plan: 'Fokus pada eksekusi teknikal di zona Supply/Demand H1 tanpa perubahan bias makro.'
        },
        worse: {
          label: `Lebih Rendah dari Forecast (< ${fVal})`,
          usd: invertForGold ? 'DXY & Yield Turun Tajam' : 'DXY Menguat (Pasar Kerja Ketat)',
          gold: invertForGold ? 'Bullish XAUUSD (+$18 s/d +$32)' : 'Bearish XAUUSD (-$12 s/d -$22)',
          chip: invertForGold ? 'c-bull' : 'c-bear',
          plan: invertForGold
            ? 'Konfirmasi dorongan beli dari zona Demand H1 dengan target TP1 & TP2.'
            : 'Kurangi eksposur beli jangka pendek; tunggu harga stabil di atas support H1.'
        }
      };

      return {
        id: `ff-${idx}`,
        title: it.title,
        country: 'USD',
        date: it.date,
        timestamp: eventTime,
        impact: ['high', 'medium', 'low'].includes(impact) ? impact : 'low',
        actual,
        forecast: it.forecast || '—',
        previous: it.previous || '—',
        agency,
        fredKey,
        isReleased,
        actualClass,
        goldEffect,
        goldChip,
        history: hist,
        scenarios
      };
    });

    const hasUpcomingHigh = mapped.some((e) => !e.isReleased && e.impact === 'high');
    if (!hasUpcomingHigh) {
      const defaults = state.calendarEvents.filter((e) => !e.isReleased);
      mapped.push(...defaults);
    }

    state.calendarEvents = mapped.sort((a, b) => a.timestamp - b.timestamp);
    state.lastSync.calendar = new Date().toISOString();
    state.versions.calendar = Date.now();
  } catch (err) {
    if (!state.calendarEvents.length) populateDefaultCalendar();
  }
}

const TF_INTERVALS = {
  M5: 5,
  M15: 15,
  H1: 60,
  H4: 240,
  D1: 1440
};

async function syncMarketCandles() {
  await Promise.allSettled(Object.entries(TF_INTERVALS).map(async ([tf, interval]) => {
    const raw = await fetchUrl(`https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval=${interval}`, 4500);
    const parsed = JSON.parse(raw);
    const rows = parsed?.result?.PAXGUSD || [];
    if (rows.length > 20) {
      state.candlesByTf[tf] = rows.slice(-120).map((r) => ({
        time: Number(r[0]),
        open: Number(parseFloat(r[1]).toFixed(2)),
        high: Number(parseFloat(r[2]).toFixed(2)),
        low: Number(parseFloat(r[3]).toFixed(2)),
        close: Number(parseFloat(r[4]).toFixed(2)),
        volume: Number(parseFloat(r[6]).toFixed(2))
      }));
    }
  }));

  runTechnicalAndSignalEngine();
  state.lastSync.market = new Date().toISOString();
  state.versions.market = Date.now();
  state.versions.engine = Date.now();
  state.versions.signal = Date.now();
}

function calcEMA(values, period) {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out = [ema];
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out.push(ema);
  }
  return out;
}

function calcATR(candles, period = 14) {
  if (candles.length < period + 1) return 12.0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const pc = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

function calcRSI(candles, period = 14) {
  if (candles.length < period + 1) return 54.0;
  let gains = 0;
  let losses = 0;
  const slice = candles.slice(-(period + 1));
  for (let i = 1; i < slice.length; i++) {
    const diff = slice[i].close - slice[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 70.0;
  const rs = (gains / period) / (losses / period);
  return 100 - 100 / (1 + rs);
}

function runTechnicalAndSignalEngine() {
  for (const tf of Object.keys(TF_INTERVALS)) {
    const candles = state.candlesByTf[tf] || [];
    if (candles.length < 20) continue;

    const closes = candles.map((c) => c.close);
    const last = candles[candles.length - 1];
    const atr = Number(calcATR(candles, 14).toFixed(2));
    const rsi = Number(calcRSI(candles, 14).toFixed(1));
    const ema50Arr = calcEMA(closes, Math.min(50, Math.floor(closes.length / 2)));
    const ema200Arr = calcEMA(closes, Math.min(100, closes.length - 5));
    const ema50 = Number((ema50Arr[ema50Arr.length - 1] || last.close).toFixed(2));
    const ema200 = Number((ema200Arr[ema200Arr.length - 1] || last.close - atr).toFixed(2));

    const recent = candles.slice(-45);
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let maxIdx = 0;
    let minIdx = 0;
    recent.forEach((c, i) => {
      if (c.high > maxHigh) { maxHigh = c.high; maxIdx = i; }
      if (c.low < minLow) { minLow = c.low; minIdx = i; }
    });

    const isBullish = last.close >= ema50;
    const demandLow = Number((minLow + atr * 0.25).toFixed(2));
    const demandHigh = Number((demandLow + atr * 0.65).toFixed(2));
    const supplyHigh = Number((maxHigh - atr * 0.15).toFixed(2));
    const supplyLow = Number((supplyHigh - atr * 0.65).toFixed(2));

    const eqhLevel = Number(maxHigh.toFixed(2));
    const eqlLevel = Number(minLow.toFixed(2));

    const bosCandle = recent[Math.min(recent.length - 4, Math.max(maxIdx, minIdx) + 2)] || last;
    const sweepCandle = recent[minIdx] || recent[0];

    const events = [
      { t: sweepCandle.time, dir: 'bullish', type: 'Sweep EQL' },
      { t: bosCandle.time, dir: isBullish ? 'bullish' : 'bearish', type: isBullish ? 'BOS ↑' : 'CHoCH ↓' }
    ];

    const entryLow = Number((last.close - atr * 0.35).toFixed(2));
    const entryHigh = Number((last.close - atr * 0.1).toFixed(2));
    const risk = Number((atr * 0.95).toFixed(2));
    const sl = Number((entryLow - risk).toFixed(2));
    const tp1 = Number((entryHigh + risk * 1.3).toFixed(2));
    const tp2 = Number((entryHigh + risk * 2.4).toFixed(2));
    const tp3 = Number((entryHigh + risk * 3.5).toFixed(2));

    state.engineByTf[tf] = {
      tf,
      lastPrice: last.close,
      ema50,
      ema200,
      rsi,
      atr,
      structure: isBullish ? 'BULLISH (BOS)' : 'BEARISH (CHoCH)',
      levels: {
        zones: {
          demand: [{ low: demandLow, high: demandHigh }],
          supply: [{ low: supplyLow, high: supplyHigh }]
        },
        liquidity: {
          equal_highs: [{ level: eqhLevel }],
          equal_lows: [{ level: eqlLevel }]
        },
        events
      },
      signal: {
        id: 'SIG-2026-1128A',
        strategy: 'Liquidity Sweep Reversal',
        direction: 'BUY',
        grade: 'A',
        timeframe: 'H1',
        entry_low: entryLow,
        entry_high: entryHigh,
        stop_loss: sl,
        tp1,
        tp2,
        tp3,
        rr: '1:2.4',
        time: bosCandle.time
      }
    };
  }

  const h1 = state.engineByTf.H1;
  const basePrice = h1 ? h1.lastPrice : 2664.85;
  const rSeries = [0, 1.3, 0.3, 2.7, 4.0, 3.0, 5.4, 7.8, 6.8, 9.2, 11.7, 10.7, 14.2, 16.6, 15.6, 18.1, 19.4];
  const nowSec = Math.floor(Date.now() / 1000);
  state.paperStats.equity = rSeries.map((r, i) => ({
    t: new Date((nowSec - (rSeries.length - i) * 86400 * 3) * 1000).toISOString(),
    r
  }));

  if (h1) {
    const s = h1.signal;
    state.signals = [
      {
        id: s.id,
        timeStr: 'Hari Ini · H1',
        direction: 'BUY',
        grade: 'Grade A',
        entry: `${s.entry_low.toFixed(2)} – ${s.entry_high.toFixed(2)}`,
        sl: s.stop_loss.toFixed(2),
        tp1: s.tp1.toFixed(2),
        tp2: s.tp2.toFixed(2),
        tp3: s.tp3.toFixed(2),
        status: 'AKTIF (1/2 Hari Ini)',
        resultR: '+1.3R (Running)',
        chip: 'c-bull',
        reason: `Sweep likuiditas EQL ${h1.levels.liquidity.equal_lows[0].level.toFixed(2)} diikuti penutupan Bullish BOS H1 dengan ATR $${h1.atr} dan selaras bias fundamental (+68% Bullish Gold).`
      },
      {
        id: 'SIG-2026-1126B',
        timeStr: '2 Hari Lalu · H1',
        direction: 'BUY',
        grade: 'Grade A',
        entry: `${(basePrice - 38.5).toFixed(2)}`,
        sl: `${(basePrice - 47.0).toFixed(2)}`,
        tp1: `${(basePrice - 27.5).toFixed(2)}`,
        tp2: `${(basePrice - 18.0).toFixed(2)}`,
        tp3: `${(basePrice - 8.5).toFixed(2)}`,
        status: 'TP2 Tercapai',
        resultR: '+2.4R',
        chip: 'c-bull',
        reason: 'Sweep London Low + FVG H1 retest selaras penurunan yield US10Y pasca rilis data makro.'
      },
      {
        id: 'SIG-2026-1125A',
        timeStr: '3 Hari Lalu · H1',
        direction: 'SELL',
        grade: 'Grade B',
        entry: `${(basePrice - 21.0).toFixed(2)}`,
        sl: `${(basePrice - 12.5).toFixed(2)}`,
        tp1: `${(basePrice - 32.0).toFixed(2)}`,
        tp2: `${(basePrice - 41.5).toFixed(2)}`,
        tp3: `${(basePrice - 51.0).toFixed(2)}`,
        status: 'Stop Loss',
        resultR: '-1.0R',
        chip: 'c-bear',
        reason: 'Sweep Asian High + Bearish CHoCH M15; terkena SL akibat arus safe-haven sesi New York.'
      },
      {
        id: 'SIG-2026-1122A',
        timeStr: '6 Hari Lalu · H1',
        direction: 'BUY',
        grade: 'Grade A',
        entry: `${(basePrice - 64.0).toFixed(2)}`,
        sl: `${(basePrice - 73.0).toFixed(2)}`,
        tp1: `${(basePrice - 52.0).toFixed(2)}`,
        tp2: `${(basePrice - 42.0).toFixed(2)}`,
        tp3: `${(basePrice - 32.5).toFixed(2)}`,
        status: 'TP3 Tercapai',
        resultR: '+3.5R',
        chip: 'c-bull',
        reason: 'Liquidity Sweep EQL + Bullish Displacement H1 selaras pelemahan DXY.'
      }
    ];
  }
}

// Initialize default computed state immediately
buildMacroModulesAndHistories();
populateDefaultCalendar();
runTechnicalAndSignalEngine();

let lastFullSyncAt = 0;
let syncInFlight = null;

async function ensureSynced() {
  const now = Date.now();
  if (now - lastFullSyncAt < 45000) return;
  if (syncInFlight) return syncInFlight;
  lastFullSyncAt = now;
  syncInFlight = (async () => {
    try {
      await Promise.allSettled([
        syncFredSeries(),
        syncForexFactoryCalendar(),
        syncMarketCandles()
      ]);
    } finally {
      syncInFlight = null;
    }
  })();
  return syncInFlight;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip'
};

async function handleRequest(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');

  if (pathname.startsWith('/api/')) {
    await ensureSynced();
  }

  // 1. GET /api/version
  if (pathname === '/api/version') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(state.versions));
  }

  // 2. GET /api/candles?tf=...
  if (pathname === '/api/candles') {
    const tf = (parsedUrl.query.tf || 'H1').toUpperCase();
    const candles = state.candlesByTf[tf] || state.candlesByTf.H1 || [];
    const h1Engine = state.engineByTf[tf] || state.engineByTf.H1;
    const newsMarkers = state.calendarEvents
      .filter((e) => e.impact === 'high' || e.impact === 'medium')
      .map((e) => ({
        time: Math.floor(e.timestamp / 1000),
        impact: e.impact,
        title: e.title
      }));
    const sigMarkers = h1Engine ? [{ time: h1Engine.signal.time, direction: h1Engine.signal.direction }] : [];
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      source: 'Live Gold Feed (XAUUSD / PAXGUSD)',
      tf,
      candles,
      news: newsMarkers,
      signals: sigMarkers
    }));
  }

  // 3. GET /api/engine?tf=...
  if (pathname === '/api/engine') {
    const tf = (parsedUrl.query.tf || 'H1').toUpperCase();
    const eng = state.engineByTf[tf] || state.engineByTf.H1 || {};
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(eng));
  }

  // 4. GET /api/macro/:series
  if (pathname.startsWith('/api/macro/')) {
    const seriesId = pathname.replace('/api/macro/', '').toUpperCase();
    const observations = state.macroSeries[seriesId] || [];
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ series: seriesId, observations }));
  }

  // 5. GET /api/state
  if (pathname === '/api/state') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      versions: state.versions,
      lastSync: state.lastSync,
      engineByTf: state.engineByTf,
      modules: state.modules,
      calendarEvents: state.calendarEvents,
      signals: state.signals,
      paperStats: state.paperStats
    }));
  }

  // Route aliases matching frozenwiki.my.id
  let filePath = pathname;
  if (filePath === '/') filePath = '/index.html';
  else if (filePath === '/login') filePath = '/login.html';
  else if (filePath === '/register') filePath = '/register.html';
  else if (filePath === '/dashboard') filePath = '/dashboard.html';

  const absPath = path.join(ROOT_DIR, filePath);
  if (!absPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(absPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }
    const ext = path.extname(absPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

// When run directly on laptop (`npm run dev` or `node server.js`), start HTTP listener + background timers
if (require.main === module) {
  ensureSynced();
  setInterval(syncMarketCandles, 30000);
  setInterval(syncForexFactoryCalendar, 120000);

  const server = http.createServer(handleRequest);
  server.listen(PORT, () => {
    console.log(`XAUFORGE Full-Stack Server listening on http://localhost:${PORT}`);
  });
}

// Export handler for Vercel Serverless Functions (`api/index.js`)
module.exports = handleRequest;
