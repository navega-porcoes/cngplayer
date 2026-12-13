const WORKER_URL = 'https://cng-player.leandrinho-017.workers.dev';
// Armazenamento seguro: usa localStorage quando permitido, com fallback em memória
const memoryStorage = {};

function safeGetItem(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (err) {
    return Object.prototype.hasOwnProperty.call(memoryStorage, key)
      ? memoryStorage[key]
      : null;
  }
}

function safeSetItem(key, value) {
  const strValue = String(value);
  memoryStorage[key] = strValue;
  try {
    window.localStorage.setItem(key, strValue);
  } catch (err) {
    // Ignora bloqueio de SecurityError em ambientes restritos
  }
}

function safeRemoveItem(key) {
  delete memoryStorage[key];
  try {
    window.localStorage.removeItem(key);
  } catch (err) {
    // Ignora bloqueio de SecurityError em ambientes restritos
  }
}

// Progresso de reprodução por mídia (tempo assistido / concluído)
function loadWatchProgressMap() {
  const raw = safeGetItem('cng_watch_progress');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveWatchProgressMap(mapObj) {
  safeSetItem('cng_watch_progress', JSON.stringify(mapObj));
}

let watchProgressMap = loadWatchProgressMap();

function getItemTitle(item) {
  return typeof item === 'string' ? item : item.title;
}

function getItemProgressKey(item) {
  const title = getItemTitle(item);
  const url = typeof item === 'object' && item.url ? item.url.trim() : '';
  return `${currentSectionKey}|${title.toLowerCase()}|${url}`;
}

function getItemProgressPercent(item) {
  if (currentSectionKey === 'live') return 0;
  const entry = watchProgressMap[getItemProgressKey(item)];
  if (!entry) return 0;
  if (entry.completed) return 100;
  if (Number.isFinite(entry.duration) && entry.duration > 0 && Number.isFinite(entry.currentTime)) {
    const pct = Math.round((entry.currentTime / entry.duration) * 100);
    return Math.max(0, Math.min(100, pct));
  }
  return 0;
}

function recordPlaybackProgress(item, currentTime, duration, markCompleted = false) {
  if (!item || playerSectionMode === 'live') return;
  const key = `${playerSectionMode}|${getItemTitle(item).toLowerCase()}|${
    typeof item === 'object' && item.url ? item.url.trim() : ''
  }`;

  const cur = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const dur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const isNearEnd = dur > 0 && cur >= dur - 15;
  const completed = Boolean(markCompleted || isNearEnd);

  if (cur <= 1 && !completed) return;

  watchProgressMap[key] = {
    currentTime: completed ? dur : cur,
    duration: dur,
    completed,
    updatedAt: Date.now()
  };

  // Mantém no máximo 500 registros recentes para não inflar o armazenamento
  const keys = Object.keys(watchProgressMap);
  if (keys.length > 500) {
    keys
      .sort((a, b) => (watchProgressMap[a].updatedAt || 0) - (watchProgressMap[b].updatedAt || 0))
      .slice(0, keys.length - 500)
      .forEach((oldKey) => delete watchProgressMap[oldKey]);
  }

  saveWatchProgressMap(watchProgressMap);
}

// 1. Identidade do dispositivo (MAC e Chave persistentes)
function initDeviceIdentity() {
  let savedMac = safeGetItem('cng_device_mac');
  let savedKey = safeGetItem('cng_device_key');

  if (!savedMac || !savedKey) {
    const hexChars = '0123456789ABCDEF';
    const macParts = [];
    for (let i = 0; i < 6; i++) {
      const pair =
        hexChars[Math.floor(Math.random() * 16)] +
        hexChars[Math.floor(Math.random() * 16)];
      macParts.push(pair);
    }
    savedMac = macParts.join(':');
    savedKey = Math.floor(100000 + Math.random() * 900000).toString();

    safeSetItem('cng_device_mac', savedMac);
    safeSetItem('cng_device_key', savedKey);
  }

  const macEl = document.getElementById('device-mac');
  const keyEl = document.getElementById('device-key');
  if (macEl) macEl.textContent = savedMac;
  if (keyEl) keyEl.textContent = savedKey;
}

// 2. Configurações salvas (PIN padrão 0000, fontes de mídia e datas)
function getDefaultSettings() {
  const now = new Date();
  const exp = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const fmt = (d) => d.toLocaleDateString('pt-BR');

  return {
    status: 'Ativo / Teste',
    registeredAt: fmt(now),
    expiresAt: fmt(exp),
    pin: '0000',
    adultLocked: true,
    playlists: []
  };
}

function loadSettings() {
  const raw = safeGetItem('cng_settings');
  if (!raw) {
    const def = getDefaultSettings();
    saveSettings(def);
    return def;
  }
  try {
    return { ...getDefaultSettings(), ...JSON.parse(raw) };
  } catch (err) {
    return getDefaultSettings();
  }
}

function saveSettings(settings) {
  safeSetItem('cng_settings', JSON.stringify(settings));
}

let appSettings = loadSettings();
let unlockedAdultSession = false;

// 3. Desenha raios elétricos fixos e realistas no fundo (com proteção contra largura/altura 0)
let cachedLightningCanvas = null;

function createLightningPoints(x1, y1, x2, y2, displace, detail) {
  if (displace < detail) {
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 }
    ];
  }
  const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * displace;
  const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * displace;
  const left = createLightningPoints(x1, y1, midX, midY, displace / 1.85, detail);
  const right = createLightningPoints(midX, midY, x2, y2, displace / 1.85, detail);
  return left.slice(0, -1).concat(right);
}

function strokeBolt(ctx, points, glowColor, coreColor, width, glowBlur, alpha) {
  if (points.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.globalAlpha = alpha * 0.5;
  ctx.strokeStyle = glowColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = glowBlur;
  ctx.lineWidth = width * 2.5;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();

  ctx.globalAlpha = alpha;
  ctx.strokeStyle = coreColor;
  ctx.shadowBlur = glowBlur * 0.6;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  ctx.restore();
}

function buildLightningCache(w, h) {
  if (!w || !h || w <= 0 || h <= 0) return null;

  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  const blueGlow = ctx.createRadialGradient(w * 0.16, h * 0.45, 10, w * 0.16, h * 0.45, w * 0.34);
  blueGlow.addColorStop(0, 'rgba(0, 155, 235, 0.18)');
  blueGlow.addColorStop(1, 'rgba(0, 155, 235, 0)');
  ctx.fillStyle = blueGlow;
  ctx.fillRect(0, 0, w, h);

  const purpleGlow = ctx.createRadialGradient(w * 0.84, h * 0.45, 10, w * 0.84, h * 0.45, w * 0.34);
  purpleGlow.addColorStop(0, 'rgba(155, 30, 235, 0.19)');
  purpleGlow.addColorStop(1, 'rgba(155, 30, 235, 0)');
  ctx.fillStyle = purpleGlow;
  ctx.fillRect(0, 0, w, h);

  const blueBolts = [
    { x1: -20, y1: h * 0.36, x2: w * 0.48, y2: h * 0.31, disp: 95, width: 1.65, alpha: 0.88 },
    { x1: -10, y1: h * 0.52, x2: w * 0.42, y2: h * 0.47, disp: 80, width: 1.25, alpha: 0.72 },
    { x1: w * 0.05, y1: h * 0.24, x2: w * 0.36, y2: h * 0.22, disp: 65, width: 0.95, alpha: 0.52 }
  ];

  blueBolts.forEach((b) => {
    const pts = createLightningPoints(b.x1, b.y1, b.x2, b.y2, b.disp, 5);
    strokeBolt(ctx, pts, '#00b7ff', '#dff8ff', b.width, 20, b.alpha);

    for (let r = 0; r < 3; r++) {
      const idx = Math.floor(pts.length * (0.25 + r * 0.22));
      if (pts[idx]) {
        const branchEndX = pts[idx].x + w * (0.08 + Math.random() * 0.08);
        const branchEndY = pts[idx].y + (Math.random() - 0.5) * h * 0.22;
        const branchPts = createLightningPoints(pts[idx].x, pts[idx].y, branchEndX, branchEndY, 45, 5);
        strokeBolt(ctx, branchPts, '#009dff', '#bceeff', b.width * 0.55, 13, b.alpha * 0.65);
      }
    }
  });

  const purpleBolts = [
    { x1: w + 20, y1: h * 0.34, x2: w * 0.51, y2: h * 0.32, disp: 95, width: 1.65, alpha: 0.88 },
    { x1: w + 10, y1: h * 0.51, x2: w * 0.56, y2: h * 0.46, disp: 80, width: 1.25, alpha: 0.72 },
    { x1: w * 0.95, y1: h * 0.22, x2: w * 0.62, y2: h * 0.21, disp: 65, width: 0.95, alpha: 0.52 }
  ];

  purpleBolts.forEach((b) => {
    const pts = createLightningPoints(b.x1, b.y1, b.x2, b.y2, b.disp, 5);
    strokeBolt(ctx, pts, '#b429ff', '#f7dcff', b.width, 20, b.alpha);

    for (let r = 0; r < 3; r++) {
      const idx = Math.floor(pts.length * (0.25 + r * 0.22));
      if (pts[idx]) {
        const branchEndX = pts[idx].x - w * (0.08 + Math.random() * 0.08);
        const branchEndY = pts[idx].y + (Math.random() - 0.5) * h * 0.22;
        const branchPts = createLightningPoints(pts[idx].x, pts[idx].y, branchEndX, branchEndY, 45, 5);
        strokeBolt(ctx, branchPts, '#9d1aff', '#ecc2ff', b.width * 0.55, 13, b.alpha * 0.65);
      }
    }
  });

  return offscreen;
}

function renderLightning(forceRebuild = false) {
  const canvas = document.getElementById('lightning-canvas');
  if (!canvas) return;

  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h || w <= 0 || h <= 0) return;

  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (!cachedLightningCanvas || forceRebuild || cachedLightningCanvas.width !== w || cachedLightningCanvas.height !== h) {
    cachedLightningCanvas = buildLightningCache(w, h);
  }

  if (!cachedLightningCanvas || cachedLightningCanvas.width <= 0 || cachedLightningCanvas.height <= 0) return;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(cachedLightningCanvas, 0, 0);
}

// 4. Catálogo padrão (usado quando ainda não há fonte carregada)
const defaultCatalogData = {
  live: {
    badge: 'TV ao vivo',
    categories: [
      { name: 'FAVORITOS', items: [] },
      { name: 'CANAIS | ABERTOS', items: ['Globo HD', 'SBT HD', 'Record TV', 'Band HD', 'RedeTV!', 'TV Cultura', 'CNN Brasil', 'Jovem Pan News'] },
      { name: 'CANAIS | ESPORTES', items: ['SporTV 1', 'SporTV 2', 'ESPN 1', 'ESPN 2', 'Premiere Clubes', 'Combate', 'BandSports', 'TNT Sports'] },
      { name: 'CANAIS | FILMES E SÉRIES', items: ['Telecine Premium', 'Telecine Action', 'HBO HD', 'HBO Plus', 'Warner Channel', 'TNT HD', 'Megapix', 'Space'] },
      { name: 'CANAIS | INFANTIL', items: ['Cartoon Network', 'Nickelodeon', 'Discovery Kids', 'Gloob', 'Disney Channel', 'Tooncast'] }
    ]
  },
  movies: {
    badge: 'Filmes',
    categories: [
      { name: 'FAVORITOS', items: [] },
      { name: 'FILMES | LANÇAMENTOS', items: ['Resgate Implacável', 'Horizonte Perdido', 'Velocidade Máxima', 'Código Sombrio', 'O Último Alvo', 'Ameaça Profunda', 'Missão Ártica', 'Fogo Cruzado'] },
      { name: 'FILMES | AÇÃO', items: ['Operação Dumbo', 'MIB - Homens de Preto', 'Sr. & Sra. Smith', 'Alpinistas', 'O Centenário que Fugiu', 'Rebelião', 'Tapped Out', 'Recrutas da Pesada'] },
      { name: 'FILMES | ANIMAÇÃO', items: ['Aventura no Reino', 'Os Guardiões', 'Planeta Azul', 'O Pequeno Herói', 'Corrida Maluca', 'Ilha dos Sonhos'] },
      { name: 'FILMES | COMÉDIA', items: ['Férias em Dobro', 'Vizinhos em Apuros', 'Um Dia de Louco', 'Segurança de Shopping', 'O Casamento do Ano', 'Sem Limites'] },
      { name: 'FILMES | ADULTOS (+18)', adult: true, items: ['Conteúdo Restrito 01', 'Conteúdo Restrito 02', 'Conteúdo Restrito 03', 'Conteúdo Restrito 04'] }
    ]
  },
  series: {
    badge: 'Séries',
    categories: [
      { name: 'FAVORITOS', items: [] },
      { name: 'SÉRIES | EM ALTA', items: ['A Fronteira', 'Cidade Oculta', 'O Império', 'Sinal Vermelho', 'Caminhos Cruzados', 'Zona de Risco', 'Arquivo Secreto', 'Horizonte'] },
      { name: 'SÉRIES | AÇÃO E SUSPENSE', items: ['Agente Duplo', 'Operação Noturna', 'Caçada', 'A Lista', 'Código Zero', 'Alvo Móvel'] },
      { name: 'SÉRIES | DRAMA', items: ['Laços de Família', 'O Tribunal', 'Hospital Central', 'Vidas Paralelas', 'A Herança'] }
    ]
  }
};

let activeCatalogData = null;
let lastLoadStats = { live: 0, movies: 0, series: 0, sourceName: '' };
let isLoadingPlaylist = false;

function getCurrentCatalog() {
  return activeCatalogData || defaultCatalogData;
}

function isAdultCategory(category) {
  if (!category) return false;
  if (category.adult) return true;
  const upper = String(category.name || '').toUpperCase();
  return upper.includes('ADULT') || upper.includes('+18') || upper.includes('XXX');
}

// Leitor de fonte de mídia (#EXTINF + URL) e separação automática em TV ao vivo / Filmes / Séries
function detectSectionForEntry(groupName, title, url) {
  const combined = `${groupName} ${title} ${url}`.toLowerCase();
  if (
    combined.includes('/series/') ||
    combined.includes('série') ||
    combined.includes('serie') ||
    combined.includes('temporada') ||
    /s\d{1,2}\s*e\d{1,2}/i.test(title)
  ) {
    return 'series';
  }
  if (
    combined.includes('/movie/') ||
    combined.includes('/movies/') ||
    combined.includes('filme') ||
    combined.includes('cinema') ||
    combined.includes('lançamento')
  ) {
    return 'movies';
  }
  return 'live';
}

function yieldToUI() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function parseM3UContentAsync(m3uText, onProgress, options = {}) {
  const lines = String(m3uText || '').split(/\r?\n/);
  const maxItems = Number.isFinite(options.maxItems) && options.maxItems > 0 ? options.maxItems : Infinity;

  const sections = {
    live: new Map(),
    movies: new Map(),
    series: new Map()
  };

  let pendingMeta = null;
  let counts = { live: 0, movies: 0, series: 0 };
  const CHUNK_SIZE = 1500;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line) {
      if (line.startsWith('#EXTINF:')) {
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
        const commaIdx = line.indexOf(',');
        const title = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Sem título';
        const group = (groupMatch && groupMatch[1] ? groupMatch[1].trim() : '') || 'GERAL';
        const logo = logoMatch && logoMatch[1] ? logoMatch[1].trim() : '';

        pendingMeta = { title, group, logo };
      } else if (!line.startsWith('#') && pendingMeta) {
        const url = line;
        const secKey = detectSectionForEntry(pendingMeta.group, pendingMeta.title, url);
        const groupUpper = pendingMeta.group.toUpperCase();

        if (!sections[secKey].has(groupUpper)) {
          sections[secKey].set(groupUpper, {
            name: groupUpper,
            adult: isAdultCategory({ name: groupUpper }),
            items: []
          });
        }

        sections[secKey].get(groupUpper).items.push({
          title: pendingMeta.title,
          logo: pendingMeta.logo,
          url
        });

        counts[secKey] += 1;
        pendingMeta = null;

        if (counts.live + counts.movies + counts.series >= maxItems) {
          break;
        }
      }
    }

    if (i > 0 && i % CHUNK_SIZE === 0) {
      if (typeof onProgress === 'function') {
        const pct = Math.min(99, Math.round((i / lines.length) * 100));
        onProgress(pct, counts);
      }
      await yieldToUI();
    }
  }

  const totalItems = counts.live + counts.movies + counts.series;
  if (totalItems === 0) return null;

  const buildSection = (badge, mapObj) => ({
    badge,
    categories: [{ name: 'FAVORITOS', items: [] }, ...Array.from(mapObj.values())]
  });

  return {
    catalog: {
      live: buildSection('TV ao vivo', sections.live),
      movies: buildSection('Filmes', sections.movies),
      series: buildSection('Séries', sections.series)
    },
    counts
  };
}

function getCapacitorHttpPlugin() {
  try {
    const cap = window.Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      if (cap.Plugins && cap.Plugins.CapacitorHttp) {
        return cap.Plugins.CapacitorHttp;
      }
    }
  } catch (err) {
    // Ignora caso não esteja no ambiente nativo
  }
  return null;
}

async function fetchNativeCapacitorHttp(requestUrl, timeoutMs = 45000) {
  const capHttp = getCapacitorHttpPlugin();
  if (!capHttp || typeof capHttp.get !== 'function') {
    return null;
  }

  const response = await capHttp.get({
    url: requestUrl,
    headers: {
      'User-Agent': 'IPTVSmartersPlayer',
      'Accept': '*/*'
    },
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs
  });

  if (response && typeof response.status === 'number' && (response.status < 200 || response.status >= 300)) {
    throw new Error(`HTTP ${response.status}`);
  }

  if (response && typeof response.data === 'string') {
    return response.data;
  }
  if (response && response.data != null) {
    return String(response.data);
  }
  return '';
}

async function fetchWithSignalTimeout(requestUrl, timeoutMs = 45000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const resp = await fetch(requestUrl, controller ? { signal: controller.signal } : undefined);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchM3UByUrlWithTimeout(url, timeoutMs = 45000) {
  // 1. Se estiver no APK Android com CapacitorHttp, faz requisição nativa direto pelo aparelho
  const capHttp = getCapacitorHttpPlugin();
  if (capHttp) {
    return await fetchNativeCapacitorHttp(url, timeoutMs);
  }

  // 2. Fora do APK, tenta direto primeiro e depois fallback pelo Worker
  let directError = null;
  try {
    const directText = await fetchWithSignalTimeout(url, timeoutMs);
    if (directText && directText.trim()) {
      return directText;
    }
  } catch (err) {
    directError = err;
  }

  if (WORKER_URL && /^https?:\/\//i.test(WORKER_URL)) {
    try {
      const proxiedUrl = `${WORKER_URL}?url=${encodeURIComponent(url)}`;
      return await fetchWithSignalTimeout(proxiedUrl, timeoutMs);
    } catch (proxyErr) {
      const proxyMsg = proxyErr && proxyErr.message ? proxyErr.message : 'falha no proxy';
      const directMsg = directError && directError.message ? directError.message : 'bloqueio no ambiente';
      throw new Error(`Direto: ${directMsg} | Proxy: ${proxyMsg}`);
    }
  }

  throw directError || new Error('Leitura direta bloqueada neste ambiente.');
}

const INITIAL_FAST_LIMIT = 300;

async function loadPlaylistIntoCatalog(playlistObj, onProgress) {
  if (!playlistObj || !playlistObj.url) {
    activeCatalogData = null;
    lastLoadStats = { live: 0, movies: 0, series: 0, sourceName: '' };
    return { ok: false, message: 'Nenhuma fonte configurada.' };
  }

  if (isLoadingPlaylist) {
    return { ok: false, message: 'Carregamento em andamento...' };
  }

  isLoadingPlaylist = true;
  try {
    const rawText = await fetchM3UByUrlWithTimeout(playlistObj.url, 45000);

    // 1. "Abre a torneira": monta os primeiros 300 itens rápido para liberar o catálogo
    const initialParsed = await parseM3UContentAsync(rawText, onProgress, { maxItems: INITIAL_FAST_LIMIT });
    if (!initialParsed) {
      return {
        ok: false,
        message: 'Nenhuma mídia encontrada.'
      };
    }

    activeCatalogData = initialParsed.catalog;
    lastLoadStats = {
      ...initialParsed.counts,
      sourceName: playlistObj.name
    };

    if (typeof onProgress === 'function') {
      onProgress(40, initialParsed.counts);
    }
    await yieldToUI();

    // 2. Carrega o restante da lista em seguida sem travar a interface
    const fullParsed = await parseM3UContentAsync(rawText, (pct, counts) => {
      if (typeof onProgress === 'function') {
        const mappedPct = Math.min(99, 40 + Math.round((pct / 100) * 59));
        onProgress(mappedPct, counts);
      }
    });

    if (fullParsed) {
      activeCatalogData = fullParsed.catalog;
      lastLoadStats = {
        ...fullParsed.counts,
        sourceName: playlistObj.name
      };
    }

    return {
      ok: true,
      counts: lastLoadStats,
      message: `"${playlistObj.name}" carregado: ${lastLoadStats.live} TV, ${lastLoadStats.movies} filmes e ${lastLoadStats.series} séries.`
    };
  } finally {
    isLoadingPlaylist = false;
  }
}

async function autoLoadPrimaryPlaylist() {
  const primary = appSettings.playlists[0];
  if (!primary || !primary.url) {
    activeCatalogData = null;
    lastLoadStats = { live: 0, movies: 0, series: 0, sourceName: '' };
    return false;
  }
  try {
    const res = await loadPlaylistIntoCatalog(primary);
    return Boolean(res && res.ok);
  } catch (err) {
    return false;
  }
}

// 5. Modal de Confirmação / PIN de 4 dígitos
const modalOverlay = document.getElementById('modal-overlay');
const modalBox = document.getElementById('modal-box');

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalBox.innerHTML = '';
}

function openConfirmModal(title, message, onConfirm) {
  modalBox.innerHTML = `
    <h3>${title}</h3>
    <p>${message}</p>
    <div class="modal-actions">
      <button id="modal-cancel" class="back-btn">Cancelar</button>
      <button id="modal-ok" class="btn-danger">Confirmar</button>
    </div>
  `;
  modalOverlay.classList.remove('hidden');

  document.getElementById('modal-cancel')?.addEventListener('click', closeModal);
  document.getElementById('modal-ok')?.addEventListener('click', () => {
    closeModal();
    onConfirm();
  });
}

function openPinModal(title, message, onSuccess) {
  modalBox.innerHTML = `
    <h3>${title}</h3>
    <p>${message}</p>
    <input id="pin-input" class="input-dark" type="password" maxlength="4" inputmode="numeric" placeholder="••••" style="width:100%; letter-spacing:8px; text-align:center;" />
    <p id="pin-error" style="color:#ff8a9b; font-size:0.82rem; margin-top:8px; margin-bottom:0;"></p>
    <div class="modal-actions">
      <button id="modal-cancel" class="back-btn">Cancelar</button>
      <button id="modal-ok" class="btn-primary">Entrar</button>
    </div>
  `;
  modalOverlay.classList.remove('hidden');

  const input = document.getElementById('pin-input');
  const errEl = document.getElementById('pin-error');
  input.focus();

  const submitPin = () => {
    if (input.value === appSettings.pin) {
      closeModal();
      onSuccess();
    } else {
      errEl.textContent = 'PIN incorreto. Tente novamente (padrão: 0000).';
      input.value = '';
      input.focus();
    }
  };

  document.getElementById('modal-cancel')?.addEventListener('click', closeModal);
  document.getElementById('modal-ok')?.addEventListener('click', submitPin);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitPin();
  });
}

// 6. Reprodutor de Vídeo (Filmes, Séries e TV ao vivo)
const playerScreen = document.getElementById('player-screen');
const videoPlayerEl = document.getElementById('video-player');
const playerOverlayEl = document.getElementById('player-overlay');
const playerMessageEl = document.getElementById('player-message');
const playerTitleEl = document.getElementById('player-title');
const playerTypeBadgeEl = document.getElementById('player-type-badge');
const playerSeekRowEl = document.getElementById('player-seek-row');
const playerCurrentTimeEl = document.getElementById('player-current-time');
const playerDurationEl = document.getElementById('player-duration');
const playerProgressEl = document.getElementById('player-progress');

const btnPlayerBackEl = document.getElementById('btn-player-back');
const btnPlayerPrevEl = document.getElementById('btn-player-prev');
const btnPlayerRewindEl = document.getElementById('btn-player-rewind');
const btnPlayerPlayPauseEl = document.getElementById('btn-player-playpause');
const btnPlayerForwardEl = document.getElementById('btn-player-forward');
const btnPlayerNextEl = document.getElementById('btn-player-next');

let playerQueue = [];
let playerQueueIndex = 0;
let playerSectionMode = 'movies';
let playerControlsTimer = null;
let resumeTargetSeconds = 0;
let lastProgressSaveTs = 0;
let hlsInstance = null;

function destroyHlsInstance() {
  if (hlsInstance) {
    try {
      hlsInstance.destroy();
    } catch (err) {
      // Ignora erro ao destruir instância HLS
    }
    hlsInstance = null;
  }
}

function attachMediaSource(url) {
  destroyHlsInstance();
  videoPlayerEl.pause();
  videoPlayerEl.removeAttribute('src');
  videoPlayerEl.load();

  const isHlsUrl = /\.m3u8(\?.*)?$/i.test(url);
  if (
    isHlsUrl &&
    window.Hls &&
    typeof window.Hls.isSupported === 'function' &&
    window.Hls.isSupported() &&
    !videoPlayerEl.canPlayType('application/vnd.apple.mpegurl')
  ) {
    hlsInstance = new window.Hls({ enableWorker: true });
    hlsInstance.loadSource(url);
    hlsInstance.attachMedia(videoPlayerEl);
    hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
      videoPlayerEl.play().catch(() => {
        playerMessageEl.textContent = 'Não foi possível iniciar a reprodução neste ambiente.';
        playerMessageEl.classList.remove('hidden');
        updatePlayPauseButton();
      });
    });
    hlsInstance.on(window.Hls.Events.ERROR, (_ev, data) => {
      if (data && data.fatal) {
        playerMessageEl.textContent = 'Nenhuma mídia encontrada para reprodução.';
        playerMessageEl.classList.remove('hidden');
        updatePlayPauseButton();
      }
    });
    return;
  }

  videoPlayerEl.src = url;
  const playPromise = videoPlayerEl.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => {
      playerMessageEl.textContent = 'Não foi possível iniciar a reprodução neste ambiente.';
      playerMessageEl.classList.remove('hidden');
      updatePlayPauseButton();
    });
  }
}

function normalizeSeriesName(title) {
  return String(title || '')
    .replace(/[\[\(].*?[\]\)]/g, ' ')
    .replace(/\bs\d{1,2}\s*e\d{1,3}\b.*$/i, '')
    .replace(/\b\d{1,2}\s*x\s*\d{1,3}\b.*$/i, '')
    .replace(/\b(temporada|season|temp)\s*\d{1,2}.*$/i, '')
    .replace(/\b(ep\.?|epis[oó]dio)\s*\d{1,3}.*$/i, '')
    .replace(/[-–—:|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function buildSameSeriesQueue(targetItem, listContext) {
  if (!Array.isArray(listContext) || listContext.length === 0) {
    return [targetItem];
  }

  const targetTitle = getItemTitle(targetItem);
  const targetBase = normalizeSeriesName(targetTitle);
  if (!targetBase) {
    return [targetItem];
  }

  const sameSeries = listContext.filter(
    (entry) => normalizeSeriesName(getItemTitle(entry)) === targetBase
  );

  return sameSeries.length > 0 ? sameSeries : [targetItem];
}

function getSavedResumeTime(item) {
  if (playerSectionMode === 'live') return 0;
  const key = `${playerSectionMode}|${getItemTitle(item).toLowerCase()}|${
    typeof item === 'object' && item.url ? item.url.trim() : ''
  }`;
  const entry = watchProgressMap[key];
  if (!entry || entry.completed) return 0;
  if (Number.isFinite(entry.currentTime) && entry.currentTime > 3) {
    if (!Number.isFinite(entry.duration) || entry.duration <= 0 || entry.currentTime < entry.duration - 15) {
      return entry.currentTime;
    }
  }
  return 0;
}

function formatPlayerTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function hidePlayerControlsNow() {
  if (playerControlsTimer) {
    clearTimeout(playerControlsTimer);
    playerControlsTimer = null;
  }
  playerOverlayEl.classList.add('controls-hidden');
}

function showPlayerControlsTemporarily() {
  playerOverlayEl.classList.remove('controls-hidden');
  if (playerControlsTimer) clearTimeout(playerControlsTimer);
  playerControlsTimer = setTimeout(() => {
    if (!videoPlayerEl.paused && !videoPlayerEl.ended) {
      playerOverlayEl.classList.add('controls-hidden');
    }
  }, 3500);
}

function updatePlayPauseButton() {
  btnPlayerPlayPauseEl.innerHTML = videoPlayerEl.paused ? '&#9654;' : '&#10074;&#10074;';
}

function updatePlayerModeControls() {
  const isSeries = playerSectionMode === 'series';
  const isLive = playerSectionMode === 'live';

  playerTypeBadgeEl.textContent = isSeries ? 'Série' : isLive ? 'TV ao vivo' : 'Filme';

  if (isSeries || isLive) {
    btnPlayerPrevEl.classList.remove('hidden');
    btnPlayerNextEl.classList.remove('hidden');
    btnPlayerPrevEl.innerHTML = isSeries ? '&#9198; Episódio Anterior' : '&#9198; Canal Anterior';
    btnPlayerNextEl.innerHTML = isSeries ? 'Próximo Episódio &#9197;' : 'Próximo Canal &#9197;';
    btnPlayerPrevEl.disabled = playerQueueIndex <= 0;
    btnPlayerNextEl.disabled = playerQueueIndex >= playerQueue.length - 1;
    btnPlayerPrevEl.style.opacity = btnPlayerPrevEl.disabled ? '0.45' : '1';
    btnPlayerNextEl.style.opacity = btnPlayerNextEl.disabled ? '0.45' : '1';
  } else {
    btnPlayerPrevEl.classList.add('hidden');
    btnPlayerNextEl.classList.add('hidden');
  }

  if (isLive) {
    playerSeekRowEl.classList.add('hidden');
    btnPlayerRewindEl.classList.add('hidden');
    btnPlayerForwardEl.classList.add('hidden');
  } else {
    playerSeekRowEl.classList.remove('hidden');
    btnPlayerRewindEl.classList.remove('hidden');
    btnPlayerForwardEl.classList.remove('hidden');
  }
}

function loadItemIntoPlayer(index) {
  if (!playerQueue[index]) return;
  playerQueueIndex = index;

  const item = playerQueue[index];
  const title = getItemTitle(item);
  const url = typeof item === 'object' && item.url ? item.url.trim() : '';

  resumeTargetSeconds = getSavedResumeTime(item);
  lastProgressSaveTs = 0;

  playerTitleEl.textContent = title;
  playerMessageEl.classList.add('hidden');
  playerMessageEl.textContent = '';
  playerProgressEl.value = 0;
  playerCurrentTimeEl.textContent = formatPlayerTime(resumeTargetSeconds);
  playerDurationEl.textContent = '00:00';

  updatePlayerModeControls();
  showPlayerControlsTemporarily();

  if (!url) {
    destroyHlsInstance();
    videoPlayerEl.pause();
    videoPlayerEl.removeAttribute('src');
    videoPlayerEl.load();
    playerMessageEl.textContent = 'Nenhuma mídia encontrada para reprodução.';
    playerMessageEl.classList.remove('hidden');
    updatePlayPauseButton();
    return;
  }

  attachMediaSource(url);
}

function openPlayerWithItem(item, listContext) {
  playerSectionMode = currentSectionKey;

  let queue = Array.isArray(listContext) && listContext.length > 0 ? listContext : [item];
  if (playerSectionMode === 'series') {
    queue = buildSameSeriesQueue(item, queue);
  }

  const foundIdx = queue.indexOf(item);
  playerQueue = queue;
  activeScreen = 'player';

  playerScreen.classList.remove('hidden');
  loadItemIntoPlayer(foundIdx >= 0 ? foundIdx : 0);
}

function closePlayer() {
  const activeItem = playerQueue[playerQueueIndex];
  if (activeItem && playerSectionMode !== 'live') {
    recordPlaybackProgress(activeItem, videoPlayerEl.currentTime, videoPlayerEl.duration, false);
  }

  if (playerControlsTimer) clearTimeout(playerControlsTimer);
  destroyHlsInstance();
  videoPlayerEl.pause();
  videoPlayerEl.removeAttribute('src');
  videoPlayerEl.load();
  playerMessageEl.classList.add('hidden');
  playerScreen.classList.add('hidden');
  activeScreen = 'catalog';

  renderCategoryItems(false);
}

btnPlayerBackEl?.addEventListener('click', closePlayer);

btnPlayerPlayPauseEl?.addEventListener('click', () => {
  if (!videoPlayerEl.src && !hlsInstance) return;
  if (videoPlayerEl.paused) {
    videoPlayerEl.play().catch(() => {});
  } else {
    videoPlayerEl.pause();
  }
  updatePlayPauseButton();
});

btnPlayerRewindEl?.addEventListener('click', () => {
  if (Number.isFinite(videoPlayerEl.currentTime)) {
    videoPlayerEl.currentTime = Math.max(0, videoPlayerEl.currentTime - 10);
  }
  showPlayerControlsTemporarily();
});

btnPlayerForwardEl?.addEventListener('click', () => {
  if (Number.isFinite(videoPlayerEl.currentTime)) {
    const maxTime = Number.isFinite(videoPlayerEl.duration)
      ? videoPlayerEl.duration
      : videoPlayerEl.currentTime + 10;
    videoPlayerEl.currentTime = Math.min(maxTime, videoPlayerEl.currentTime + 10);
  }
  showPlayerControlsTemporarily();
});

btnPlayerPrevEl?.addEventListener('click', () => {
  if (playerQueueIndex > 0) {
    loadItemIntoPlayer(playerQueueIndex - 1);
  }
});

btnPlayerNextEl?.addEventListener('click', () => {
  if (playerQueueIndex < playerQueue.length - 1) {
    loadItemIntoPlayer(playerQueueIndex + 1);
  }
});

playerProgressEl?.addEventListener('input', () => {
  if (Number.isFinite(videoPlayerEl.duration) && videoPlayerEl.duration > 0) {
    videoPlayerEl.currentTime = (Number(playerProgressEl.value) / 100) * videoPlayerEl.duration;
  }
  showPlayerControlsTemporarily();
});

videoPlayerEl?.addEventListener('loadedmetadata', () => {
  if (
    resumeTargetSeconds > 0 &&
    Number.isFinite(videoPlayerEl.duration) &&
    videoPlayerEl.duration > resumeTargetSeconds + 2
  ) {
    videoPlayerEl.currentTime = resumeTargetSeconds;
    resumeTargetSeconds = 0;
  }
});

videoPlayerEl?.addEventListener('playing', () => {
  playerMessageEl.classList.add('hidden');
  updatePlayPauseButton();
  hidePlayerControlsNow();
});

videoPlayerEl?.addEventListener('play', () => {
  updatePlayPauseButton();
  showPlayerControlsTemporarily();
});

videoPlayerEl?.addEventListener('pause', () => {
  updatePlayPauseButton();
  playerOverlayEl.classList.remove('controls-hidden');
  if (playerControlsTimer) clearTimeout(playerControlsTimer);

  const activeItem = playerQueue[playerQueueIndex];
  if (activeItem && playerSectionMode !== 'live') {
    recordPlaybackProgress(activeItem, videoPlayerEl.currentTime, videoPlayerEl.duration, false);
  }
});

videoPlayerEl?.addEventListener('timeupdate', () => {
  playerCurrentTimeEl.textContent = formatPlayerTime(videoPlayerEl.currentTime);
  if (Number.isFinite(videoPlayerEl.duration) && videoPlayerEl.duration > 0) {
    playerDurationEl.textContent = formatPlayerTime(videoPlayerEl.duration);
    playerProgressEl.value = (videoPlayerEl.currentTime / videoPlayerEl.duration) * 100;
  }

  const nowTs = Date.now();
  const activeItem = playerQueue[playerQueueIndex];
  if (activeItem && playerSectionMode !== 'live' && nowTs - lastProgressSaveTs >= 4000) {
    lastProgressSaveTs = nowTs;
    recordPlaybackProgress(activeItem, videoPlayerEl.currentTime, videoPlayerEl.duration, false);
  }
});

videoPlayerEl?.addEventListener('ended', () => {
  const activeItem = playerQueue[playerQueueIndex];
  if (activeItem && playerSectionMode !== 'live') {
    recordPlaybackProgress(
      activeItem,
      videoPlayerEl.duration || videoPlayerEl.currentTime,
      videoPlayerEl.duration || videoPlayerEl.currentTime,
      true
    );
  }

  if (playerSectionMode === 'series' && playerQueueIndex < playerQueue.length - 1) {
    loadItemIntoPlayer(playerQueueIndex + 1);
  } else {
    updatePlayPauseButton();
    playerOverlayEl.classList.remove('controls-hidden');
  }
});

videoPlayerEl?.addEventListener('error', () => {
  if (!videoPlayerEl.src && !hlsInstance) return;
  playerMessageEl.textContent = 'Nenhuma mídia encontrada para reprodução.';
  playerMessageEl.classList.remove('hidden');
  updatePlayPauseButton();
});

playerScreen?.addEventListener('click', (e) => {
  if (e.target === videoPlayerEl || e.target === playerOverlayEl) {
    if (playerOverlayEl.classList.contains('controls-hidden')) {
      showPlayerControlsTemporarily();
    } else if (!videoPlayerEl.paused) {
      hidePlayerControlsNow();
    }
  }
});

// 7. Telas: Início, Catálogo e Configurações
const ITEMS_BATCH_SIZE = 30;

let activeScreen = 'home';
let currentSectionKey = 'movies';
let selectedCategoryIndex = 1;
let currentSearchTerm = '';
let currentSettingsTab = 'general';
let visibleItemsCount = ITEMS_BATCH_SIZE;
let currentMatchedItems = [];
let isAppendingBatch = false;

const homeScreen = document.getElementById('home-screen');
const catalogScreen = document.getElementById('catalog-screen');
const settingsScreen = document.getElementById('settings-screen');

const categoryListEl = document.getElementById('category-list');
const contentAreaEl = document.querySelector('.content-area');
const contentGridEl = document.getElementById('content-grid');
const categoryTitleEl = document.getElementById('current-category-title');
const sectionBadgeEl = document.getElementById('section-badge');
const searchInputEl = document.getElementById('search-input');
const btnBackEl = document.getElementById('btn-back');

const btnSettingsBackEl = document.getElementById('btn-settings-back');
const settingsTabs = document.querySelectorAll('.settings-tab');
const settingsPanelEl = document.getElementById('settings-panel');

// Busca apenas dentro da seção ativa (live, movies ou series), sem misturar seções
function getSectionSearchItems(section, queryLower) {
  const seen = new Set();
  const results = [];

  section.categories.forEach((cat) => {
    if (cat.name === 'FAVORITOS') return;
    if (isAdultCategory(cat) && appSettings.adultLocked && !unlockedAdultSession) return;

    cat.items.forEach((item) => {
      const title = getItemTitle(item);
      if (title.toLowerCase().includes(queryLower)) {
        const urlKey = typeof item === 'string' ? title : (item.url || title);
        const uniqueKey = `${title.toLowerCase()}|${urlKey}`;
        if (!seen.has(uniqueKey)) {
          seen.add(uniqueKey);
          results.push(item);
        }
      }
    });
  });

  return results;
}

function createMediaCardElement(item) {
  const title = getItemTitle(item);
  const logo = typeof item === 'object' && item.logo ? item.logo : '';
  const pct = getItemProgressPercent(item);

  const card = document.createElement('div');
  card.className = 'media-card';

  const poster = document.createElement('div');
  poster.className = 'media-poster';
  poster.textContent = title;

  if (logo) {
    const img = document.createElement('img');
    img.src = logo;
    img.alt = title;
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    poster.appendChild(img);
  }

  if (pct > 0) {
    const progressWrap = document.createElement('div');
    progressWrap.className = 'media-progress-wrap';

    const progressBar = document.createElement('div');
    progressBar.className = 'media-progress-bar';
    progressBar.style.width = `${pct}%`;

    progressWrap.appendChild(progressBar);
    poster.appendChild(progressWrap);
  }

  const titleDiv = document.createElement('div');
  titleDiv.className = 'media-title';
  titleDiv.textContent = title;

  card.appendChild(poster);
  card.appendChild(titleDiv);

  card?.addEventListener('click', () => {
    document.querySelectorAll('.media-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    openPlayerWithItem(item, currentMatchedItems);
  });

  return card;
}

function updateBottomLoaderStatus() {
  const existingFooter = document.getElementById('batch-footer-status');
  if (existingFooter) existingFooter.remove();

  if (currentMatchedItems.length <= visibleItemsCount) return;

  const remaining = currentMatchedItems.length - visibleItemsCount;
  const footer = document.createElement('div');
  footer.id = 'batch-footer-status';
  footer.style.gridColumn = '1 / -1';
  footer.style.textAlign = 'center';
  footer.style.padding = '14px 8px 6px';
  footer.style.fontSize = '0.84rem';
  footer.style.opacity = '0.8';
  footer.textContent = `Exibindo ${visibleItemsCount} de ${currentMatchedItems.length} itens • Role até o final para carregar mais ${Math.min(ITEMS_BATCH_SIZE, remaining)}...`;
  contentGridEl.appendChild(footer);
}

function appendNextBatchItems() {
  if (isAppendingBatch || activeScreen !== 'catalog') return;
  if (visibleItemsCount >= currentMatchedItems.length) return;

  isAppendingBatch = true;
  const nextSlice = currentMatchedItems.slice(visibleItemsCount, visibleItemsCount + ITEMS_BATCH_SIZE);
  const existingFooter = document.getElementById('batch-footer-status');
  if (existingFooter) existingFooter.remove();

  const fragment = document.createDocumentFragment();
  nextSlice.forEach((item) => {
    fragment.appendChild(createMediaCardElement(item));
  });
  contentGridEl.appendChild(fragment);

  visibleItemsCount += nextSlice.length;
  updateBottomLoaderStatus();
  isAppendingBatch = false;
}

function renderCategoryItems(resetScroll = false) {
  const catalog = getCurrentCatalog();
  const section = catalog[currentSectionKey];
  const category = section.categories[selectedCategoryIndex] || section.categories[0];
  const trimmedSearch = currentSearchTerm.trim().toLowerCase();

  sectionBadgeEl.textContent = section.badge;
  contentGridEl.innerHTML = '';

  if (resetScroll && contentAreaEl) {
    contentAreaEl.scrollTop = 0;
  }

  // Se há texto digitado na busca, pesquisa em TODA a seção atual (nunca mistura com outras seções)
  if (trimmedSearch.length > 0) {
    categoryTitleEl.textContent = `BUSCA EM ${section.badge.toUpperCase()}: "${currentSearchTerm.trim()}"`;
    currentMatchedItems = getSectionSearchItems(section, trimmedSearch);

    if (currentMatchedItems.length === 0) {
      contentGridEl.innerHTML =
        `<p style="grid-column: 1 / -1; opacity: 0.75; padding-top: 20px;">Nenhum resultado encontrado em ${section.badge}.</p>`;
      return;
    }

    const initialSlice = currentMatchedItems.slice(0, visibleItemsCount);
    const fragment = document.createDocumentFragment();
    initialSlice.forEach((item) => fragment.appendChild(createMediaCardElement(item)));
    contentGridEl.appendChild(fragment);
    updateBottomLoaderStatus();
    return;
  }

  // Modo normal da pasta selecionada
  categoryTitleEl.textContent = category.name;

  if (isAdultCategory(category) && appSettings.adultLocked && !unlockedAdultSession) {
    currentMatchedItems = [];
    contentGridEl.innerHTML = `
      <div class="info-card" style="grid-column: 1 / -1;">
        <h3>Pasta Adulta Protegida</h3>
        <p style="margin-bottom:12px; color:#dce7ff;">Esta categoria está bloqueada por padrão com PIN de 4 dígitos (inicial: <strong>0000</strong>).</p>
        <button id="btn-unlock-adult" class="btn-primary">Desbloquear com PIN</button>
      </div>
    `;
    document.getElementById('btn-unlock-adult')?.addEventListener('click', () => {
      openPinModal('Desbloquear Conteúdo Adulto', 'Digite o PIN de 4 dígitos para acessar esta pasta:', () => {
        unlockedAdultSession = true;
        visibleItemsCount = ITEMS_BATCH_SIZE;
        renderCategories();
        renderCategoryItems(true);
      });
    });
    return;
  }

  currentMatchedItems = category.items;

  if (currentMatchedItems.length === 0) {
    contentGridEl.innerHTML =
      '<p style="grid-column: 1 / -1; opacity: 0.7; padding-top: 20px;">Nenhum item nesta categoria no momento.</p>';
    return;
  }

  const initialSlice = currentMatchedItems.slice(0, visibleItemsCount);
  const fragment = document.createDocumentFragment();
  initialSlice.forEach((item) => fragment.appendChild(createMediaCardElement(item)));
  contentGridEl.appendChild(fragment);
  updateBottomLoaderStatus();
}

if (contentAreaEl) {
  contentAreaEl?.addEventListener('scroll', () => {
    if (activeScreen !== 'catalog') return;
    if (visibleItemsCount >= currentMatchedItems.length) return;

    const distanceToBottom =
      contentAreaEl.scrollHeight - contentAreaEl.scrollTop - contentAreaEl.clientHeight;
    if (distanceToBottom <= 140) {
      appendNextBatchItems();
    }
  });
}

function renderCategories() {
  const catalog = getCurrentCatalog();
  const section = catalog[currentSectionKey];
  categoryListEl.innerHTML = '';

  section.categories.forEach((cat, idx) => {
    const li = document.createElement('li');
    const lockedLabel = isAdultCategory(cat) && appSettings.adultLocked && !unlockedAdultSession ? ' 🔒' : '';
    li.className = 'category-item' + (idx === selectedCategoryIndex ? ' selected' : '');
    li.innerHTML = `
      <span>${cat.name}${lockedLabel}</span>
      <span class="category-count">${cat.items.length}</span>
    `;
    li?.addEventListener('click', () => {
      const selectCat = () => {
        selectedCategoryIndex = idx;
        currentSearchTerm = '';
        searchInputEl.value = '';
        visibleItemsCount = ITEMS_BATCH_SIZE;
        renderCategories();
        renderCategoryItems(true);
      };

      if (isAdultCategory(cat) && appSettings.adultLocked && !unlockedAdultSession) {
        openPinModal('Pasta Bloqueada', 'Digite o PIN de 4 dígitos (padrão 0000) para abrir esta pasta:', () => {
          unlockedAdultSession = true;
          selectCat();
        });
        return;
      }

      selectCat();
    });
    categoryListEl.appendChild(li);
  });
}

function openCatalog(sectionKey) {
  currentSectionKey = sectionKey;
  const catalog = getCurrentCatalog();
  selectedCategoryIndex = catalog[sectionKey].categories.length > 1 ? 1 : 0;
  currentSearchTerm = '';
  searchInputEl.value = '';
  visibleItemsCount = ITEMS_BATCH_SIZE;
  activeScreen = 'catalog';

  homeScreen.classList.add('hidden');
  settingsScreen.classList.add('hidden');
  catalogScreen.classList.remove('hidden');

  renderCategories();
  renderCategoryItems(true);
}

function renderSettingsPanel() {
  const mac = safeGetItem('cng_device_mac') || '--:--:--:--:--:--';
  const key = safeGetItem('cng_device_key') || '------';

  if (currentSettingsTab === 'general') {
    const activeList = appSettings.playlists[0];
    const loadedSummary = activeCatalogData
      ? `${lastLoadStats.live} TV / ${lastLoadStats.movies} Filmes / ${lastLoadStats.series} Séries`
      : 'Catálogo padrão';

    settingsPanelEl.innerHTML = `
      <h2 class="panel-heading">Informação Geral</h2>
      <div class="info-card">
        <h3>Informações da Conta</h3>
        <div class="info-row"><span>Status</span><strong>${appSettings.status}</strong></div>
        <div class="info-row"><span>Fonte ativa</span><strong>${activeList ? activeList.name : 'Nenhuma fonte adicionada'}</strong></div>
        <div class="info-row"><span>Conteúdo carregado</span><strong>${loadedSummary}</strong></div>
        <div class="info-row"><span>Data de registro</span><strong>${appSettings.registeredAt}</strong></div>
        <div class="info-row"><span>Expira em</span><strong>${appSettings.expiresAt}</strong></div>
      </div>
      <div class="info-card">
        <h3>Informação do Dispositivo</h3>
        <div class="info-row"><span>Endereço MAC</span><strong>${mac}</strong></div>
        <div class="info-row"><span>Chave do dispositivo</span><strong>${key}</strong></div>
        <div class="info-row"><span>Versão do aplicativo</span><strong>1.0.0</strong></div>
      </div>
    `;
    return;
  }

  if (currentSettingsTab === 'playlists') {
    const listHtml = appSettings.playlists.length
      ? appSettings.playlists
          .map(
            (pl, index) => `
          <div class="playlist-item">
            <div class="playlist-meta">
              <span class="playlist-name">${pl.name} ${index === 0 ? '<span class="badge-active">Principal</span>' : ''}</span>
              <span class="playlist-url">${pl.url}</span>
            </div>
            <div class="playlist-actions">
              <button class="btn-danger" data-delete-index="${index}" title="Apagar">🗑 Apagar</button>
            </div>
          </div>
        `
          )
          .join('')
      : '<p style="opacity:0.75; font-size:0.92rem;">Nenhuma fonte adicionada ainda.</p>';

    settingsPanelEl.innerHTML = `
      <h2 class="panel-heading">Fontes / Acesso</h2>
      <div class="info-card">
        <h3>Adicionar e Carregar Fonte</h3>
        <div class="form-grid">
          <input id="pl-name" class="input-dark" type="text" placeholder="Nome (ex: CineGold)" />
          <input id="pl-url" class="input-dark" type="text" placeholder="URL da fonte (http://... ou https://...)" />
          <button id="btn-add-pl" class="btn-primary">Salvar e Carregar</button>
        </div>
        <p id="pl-feedback" style="font-size:0.84rem; color:#8ee0ff;"></p>
      </div>
      <div class="info-card">
        <h3>Fontes Adicionadas</h3>
        ${listHtml}
      </div>
    `;

    document.getElementById('btn-add-pl')?.addEventListener('click', async () => {
      const nameInput = document.getElementById('pl-name');
      const urlInput = document.getElementById('pl-url');
      const fb = document.getElementById('pl-feedback');

      const name = nameInput.value.trim();
      const url = urlInput.value.trim();

      if (!name || !url) {
        fb.style.color = '#ff8a9b';
        fb.textContent = 'Preencha o nome e a URL.';
        return;
      }

      if (!/^https?:\/\//i.test(url)) {
        fb.style.color = '#ff8a9b';
        fb.textContent = 'Informe uma URL válida começando com http:// ou https://.';
        return;
      }

      const newPlaylist = { name, url };
      appSettings.playlists.unshift(newPlaylist);
      saveSettings(appSettings);

      fb.style.color = '#8ee0ff';
      fb.textContent = 'Carregando conteúdo...';

      try {
        const res = await loadPlaylistIntoCatalog(newPlaylist, (pct, counts) => {
          const liveFb = document.getElementById('pl-feedback');
          if (liveFb) {
            liveFb.style.color = '#8ee0ff';
            liveFb.textContent = `Carregando (${pct}%) • ${counts.live} TV, ${counts.movies} filmes, ${counts.series} séries...`;
          }
        });

        nameInput.value = '';
        urlInput.value = '';
        renderSettingsPanel();
        const updatedFb = document.getElementById('pl-feedback');
        if (updatedFb) {
          updatedFb.style.color = res.ok ? '#8ee0ff' : '#ffd180';
          updatedFb.textContent = res.message;
        }
      } catch (err) {
        renderSettingsPanel();
        const updatedFb = document.getElementById('pl-feedback');
        if (updatedFb) {
          updatedFb.style.color = '#ffd180';
          const detail = err && err.message ? err.message : 'Leitura bloqueada neste ambiente.';
          updatedFb.textContent = `Salvo! (${detail})`;
        }
      }
    });

    settingsPanelEl.querySelectorAll('[data-delete-index]').forEach((btn) => {
      btn?.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-delete-index'));
        const target = appSettings.playlists[idx];
        openConfirmModal(
          'Apagar fonte?',
          `Tem certeza que deseja excluir "<strong>${target.name}</strong>"?`,
          async () => {
            appSettings.playlists.splice(idx, 1);
            saveSettings(appSettings);
            await autoLoadPrimaryPlaylist();
            renderSettingsPanel();
          }
        );
      });
    });
    return;
  }

  if (currentSettingsTab === 'adult') {
    settingsPanelEl.innerHTML = `
      <h2 class="panel-heading">Bloqueio Adulto (PIN)</h2>
      <div class="info-card">
        <h3>Proteção de Pasta Adulta</h3>
        <div class="info-row"><span>Bloqueio de pastas adultas</span><strong>${appSettings.adultLocked ? 'Ativado' : 'Desativado'}</strong></div>
        <div class="info-row"><span>PIN atual</span><strong>${appSettings.pin}</strong></div>
        <div style="margin-top:12px;">
          <button id="btn-toggle-adult" class="btn-primary">${appSettings.adultLocked ? 'Desbloquear / Alterar Estado' : 'Ativar Bloqueio'}</button>
        </div>
      </div>
      <div class="info-card">
        <h3>Alterar PIN de 4 Dígitos</h3>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <input id="new-pin-input" class="input-dark" type="password" maxlength="4" inputmode="numeric" placeholder="Novo PIN (4 dígitos)" style="max-width:210px;" />
          <button id="btn-save-pin" class="btn-primary">Salvar Novo PIN</button>
        </div>
        <p id="pin-msg" style="font-size:0.84rem; color:#8ee0ff; margin-top:8px;"></p>
      </div>
    `;

    document.getElementById('btn-toggle-adult')?.addEventListener('click', () => {
      if (appSettings.adultLocked) {
        openPinModal('Confirmar PIN', 'Digite o PIN atual para alterar o bloqueio adulto:', () => {
          appSettings.adultLocked = false;
          unlockedAdultSession = true;
          saveSettings(appSettings);
          renderSettingsPanel();
        });
      } else {
        appSettings.adultLocked = true;
        unlockedAdultSession = false;
        saveSettings(appSettings);
        renderSettingsPanel();
      }
    });

    document.getElementById('btn-save-pin')?.addEventListener('click', () => {
      const val = document.getElementById('new-pin-input').value.trim();
      const msg = document.getElementById('pin-msg');
      if (!/^\d{4}$/.test(val)) {
        msg.style.color = '#ff8a9b';
        msg.textContent = 'O PIN deve conter exatamente 4 números (ex: 0000 ou 1234).';
        return;
      }
      appSettings.pin = val;
      saveSettings(appSettings);
      msg.style.color = '#8ee0ff';
      msg.textContent = 'Novo PIN salvo com sucesso!';
    });
    return;
  }

  if (currentSettingsTab === 'storage') {
    settingsPanelEl.innerHTML = `
      <h2 class="panel-heading">Limpar Armazenamento</h2>
      <div class="info-card">
        <h3>Resetar Dados Salvos</h3>
        <p style="font-size:0.9rem; color:#dce7ff; margin-bottom:14px;">
          Remove fontes adicionadas manualmente e restaura o PIN padrão <strong>0000</strong>. O MAC e a Chave do dispositivo são mantidos.
        </p>
        <button id="btn-clear-storage" class="btn-danger">🗑 Limpar Dados Salvos</button>
      </div>
    `;

    document.getElementById('btn-clear-storage')?.addEventListener('click', () => {
      openConfirmModal(
        'Limpar armazenamento?',
        'Isso vai apagar os dados salvos e voltar o PIN para <strong>0000</strong>. Deseja continuar?',
        () => {
          safeRemoveItem('cng_settings');
          safeRemoveItem('cng_watch_progress');
          watchProgressMap = {};
          appSettings = loadSettings();
          activeCatalogData = null;
          lastLoadStats = { live: 0, movies: 0, series: 0, sourceName: '' };
          unlockedAdultSession = false;
          renderSettingsPanel();
        }
      );
    });
  }
}

function openSettings() {
  activeScreen = 'settings';
  currentSettingsTab = 'general';

  homeScreen.classList.add('hidden');
  catalogScreen.classList.add('hidden');
  settingsScreen.classList.remove('hidden');

  settingsTabs.forEach((t, i) => t.classList.toggle('selected', i === 0));
  renderSettingsPanel();
}

function goHome() {
  activeScreen = 'home';
  catalogScreen.classList.add('hidden');
  settingsScreen.classList.add('hidden');
  homeScreen.classList.remove('hidden');
  requestAnimationFrame(() => renderLightning(false));
}

settingsTabs.forEach((tab) => {
  tab?.addEventListener('click', () => {
    settingsTabs.forEach((t) => t.classList.remove('selected'));
    tab.classList.add('selected');
    currentSettingsTab = tab.getAttribute('data-tab');
    renderSettingsPanel();
  });
});

btnBackEl?.addEventListener('click', goHome);
btnSettingsBackEl?.addEventListener('click', goHome);

searchInputEl?.addEventListener('input', (e) => {
  currentSearchTerm = e.target.value;
  visibleItemsCount = ITEMS_BATCH_SIZE;
  renderCategoryItems(true);
});

// 8. Controle de navegação da Tela Inicial e Atalhos de Teclado/Controle Remoto
let currentIndex = 0;
const focusables = document.querySelectorAll('.focusable');

function updateFocus(newIndex) {
  if (!focusables || focusables.length === 0) return;
  const safeIndex = Math.max(0, Math.min(newIndex, focusables.length - 1));
  focusables.forEach((el) => el.classList.remove('active'));
  currentIndex = safeIndex;
  focusables[currentIndex].classList.add('active');
}

async function handleAction(action) {
  if (action === 'reload') {
    const status = document.getElementById('status-text');
    if (status) status.textContent = 'Carregando...';
    renderLightning(false);
    const loaded = await autoLoadPrimaryPlaylist();
    setTimeout(() => {
      if (status) {
        status.textContent = loaded && activeCatalogData
          ? `Ativo: ${lastLoadStats.sourceName}`
          : 'Período de teste encerrado';
      }
    }, 600);
  } else if (action === 'live' || action === 'movies' || action === 'series') {
    openCatalog(action);
  } else if (action === 'settings') {
    openSettings();
  }
}

function isBackKeyEvent(e) {
  return e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 10009 || e.keyCode === 461;
}

document?.addEventListener('keydown', (e) => {
  if (!modalOverlay.classList.contains('hidden')) {
    if (isBackKeyEvent(e)) closeModal();
    return;
  }

  if (activeScreen === 'player') {
    if (isBackKeyEvent(e)) {
      closePlayer();
    } else if (e.key === ' ' || e.key === 'Enter') {
      btnPlayerPlayPauseEl.click();
    } else if (e.key === 'ArrowLeft' && playerSectionMode !== 'live') {
      btnPlayerRewindEl.click();
    } else if (e.key === 'ArrowRight' && playerSectionMode !== 'live') {
      btnPlayerForwardEl.click();
    }
    return;
  }

  if (activeScreen === 'catalog') {
    if (isBackKeyEvent(e)) {
      const isTyping = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
      if (!isTyping) goHome();
    }
    return;
  }

  if (activeScreen === 'settings') {
    if (isBackKeyEvent(e)) {
      const isTyping = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
      if (!isTyping) goHome();
    }
    return;
  }

  if (e.key === 'ArrowRight') {
    if (currentIndex < 3) updateFocus(currentIndex + 1);
  } else if (e.key === 'ArrowLeft') {
    if (currentIndex > 0 && currentIndex <= 3) updateFocus(currentIndex - 1);
  } else if (e.key === 'ArrowDown') {
    updateFocus(4);
  } else if (e.key === 'ArrowUp') {
    if (currentIndex === 4) updateFocus(0);
  } else if (e.key === 'Enter') {
    const targetEl = focusables[currentIndex];
    const action = targetEl?.getAttribute('data-action');
    if (action) handleAction(action);
  }
});

focusables.forEach((el, idx) => {
  el?.addEventListener('click', () => {
    updateFocus(idx);
    handleAction(el.getAttribute('data-action'));
  });
});

window?.addEventListener('resize', () => requestAnimationFrame(() => renderLightning(true)));

initDeviceIdentity();
autoLoadPrimaryPlaylist();
requestAnimationFrame(() => renderLightning(true));
