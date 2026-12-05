const api = window.appCleanerAPI;

const state = {
  activeTab: 'apps',
  isWindows: true,
  apps: [],
  appFilter: 'thirdParty',
  appSort: 'size-desc',
  appSearch: '',
  selectedAppId: null,
  currentApp: null,
  leftovers: [],
  selectedLeftovers: new Set(),

  trashItems: [],
  trashSearch: '',

  processes: [],
  procFilter: 'apps',
  procSort: 'cpu-desc',
  procSearch: '',
  monitorTimer: null,
  pendingConfirm: null,
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  const dec = i >= 2 ? (val >= 100 ? 0 : 1) : 0;
  return `${val.toFixed(dec)} ${units[i]}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 4200);
}

function openModal(title, desc, onConfirm) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalDesc').textContent = desc;
  state.pendingConfirm = onConfirm;
  document.getElementById('confirmModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('confirmModal').classList.add('hidden');
  state.pendingConfirm = null;
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById(`tab-${tab}`).classList.remove('hidden');

    if (tab === 'monitor') {
      startMonitorPolling();
    } else {
      stopMonitorPolling();
      if (tab === 'trash') loadTrash();
    }
  });
});

// Apps logic
function getFilteredApps() {
  const q = state.appSearch.trim().toLowerCase();
  let list = state.apps.filter((app) => {
    if (state.appFilter === 'thirdParty' && app.isSystem) return false;
    if (state.appFilter === 'large' && (app.isSystem || app.sizeBytes < 500 * 1024 * 1024)) return false;
    if (state.appFilter === 'store' && app.source !== 'Microsoft Store') return false;
    if (q) {
      const hay = `${app.name} ${app.publisher} ${app.installLocation}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list = [...list];
  if (state.appSort === 'size-desc') list.sort((a, b) => b.sizeBytes - a.sizeBytes);
  else if (state.appSort === 'name-asc') list.sort((a, b) => a.name.localeCompare(b.name));
  else if (state.appSort === 'date-desc') list.sort((a, b) => (b.installDate || '').localeCompare(a.installDate || ''));
  return list;
}

function renderApps() {
  const nonSys = state.apps.filter((a) => !a.isSystem);
  const totalBytes = nonSys.reduce((s, a) => s + (a.sizeBytes || 0), 0);
  const largeCount = nonSys.filter((a) => a.sizeBytes >= 500 * 1024 * 1024).length;

  document.getElementById('statThirdParty').textContent = nonSys.length;
  document.getElementById('statTotalApps').textContent = `Tổng: ${state.apps.length}`;
  document.getElementById('statTotalSize').textContent = formatBytes(totalBytes);
  document.getElementById('statLarge').textContent = largeCount;

  const filtered = getFilteredApps();
  document.getElementById('statVisible').textContent = filtered.length;
  document.getElementById('statVisibleSize').textContent = formatBytes(
    filtered.reduce((s, a) => s + (a.sizeBytes || 0), 0)
  );

  const container = document.getElementById('appsList');
  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>Không có ứng dụng nào khớp bộ lọc.</p></div>';
    return;
  }

  container.innerHTML = filtered
    .map((app) => {
      const initials = (app.name || '?').slice(0, 2).toUpperCase();
      const selected = state.selectedAppId === app.id ? 'selected' : '';
      const badge =
        app.source === 'Microsoft Store'
          ? '<span class="badge badge-blue">Store</span>'
          : app.isSystem
          ? '<span class="badge badge-danger">System</span>'
          : '';
      return `
        <div class="row-item ${selected}" data-app-id="${escapeHtml(app.id)}">
          <div class="row-avatar">${escapeHtml(initials)}</div>
          <div class="row-main">
            <div class="row-title">${escapeHtml(app.name)} ${badge}</div>
            <div class="row-sub">${escapeHtml(app.publisher)} • v${escapeHtml(app.version)}</div>
          </div>
          <div class="row-size">${app.sizeBytes > 0 ? formatBytes(app.sizeBytes) : '—'}</div>
        </div>
      `;
    })
    .join('');
}

async function selectApp(appId) {
  const app = state.apps.find((a) => a.id === appId);
  if (!app) return;
  state.selectedAppId = appId;
  state.currentApp = app;
  renderApps();

  document.getElementById('inspEmpty').classList.add('hidden');
  document.getElementById('inspContent').classList.remove('hidden');

  document.getElementById('inspAvatar').textContent = (app.name || '?').slice(0, 2).toUpperCase();
  document.getElementById('inspName').textContent = app.name;
  document.getElementById('inspPublisher').textContent = app.publisher;
  document.getElementById('inspSysBadge').classList.toggle('hidden', !app.protected);
  document.getElementById('inspSize').textContent = app.sizeBytes > 0 ? formatBytes(app.sizeBytes) : '—';
  document.getElementById('inspVersion').textContent = app.version || '—';
  document.getElementById('inspDate').textContent = app.installDate || '—';
  document.getElementById('inspSource').textContent = app.source;
  document.getElementById('inspLocation').textContent = app.installLocation || '(Không có đường dẫn cài đặt)';
  document.getElementById('openFolderBtn').disabled = !app.installLocation;
  document.getElementById('uninstallBtn').disabled = app.protected;
  document.getElementById('protectedNote').classList.toggle('hidden', !app.protected);

  document.getElementById('leftoversSummary').textContent = 'Đang quét AppData...';
  document.getElementById('leftoversList').innerHTML = '';

  const leftovers = await api.getLeftovers(app);
  if (state.selectedAppId !== appId) return;
  state.leftovers = leftovers || [];
  state.selectedLeftovers = new Set(app.protected ? [] : state.leftovers.map((l) => l.path));
  renderLeftovers();
}

function renderLeftovers() {
  const listEl = document.getElementById('leftoversList');
  if (state.leftovers.length === 0) {
    document.getElementById('leftoversSummary').textContent = 'Không tìm thấy file rác liên quan trong AppData.';
    listEl.innerHTML = '';
    document.getElementById('reclaimLeftoverBytes').textContent = '0 B';
    return;
  }

  const total = state.leftovers.reduce((s, l) => s + l.sizeBytes, 0);
  document.getElementById('leftoversSummary').textContent = `${state.leftovers.length} thư mục (${formatBytes(total)})`;

  listEl.innerHTML = state.leftovers
    .map((l) => {
      const checked = state.selectedLeftovers.has(l.path) ? 'checked' : '';
      return `
        <label class="leftover-item">
          <input type="checkbox" data-lpath="${escapeHtml(l.path)}" ${checked} />
          <div class="leftover-info">
            <div class="leftover-cat">${escapeHtml(l.category)} — ${escapeHtml(l.name)}</div>
            <div class="leftover-path mono">${escapeHtml(l.path)}</div>
          </div>
          <strong>${formatBytes(l.sizeBytes)}</strong>
        </label>
      `;
    })
    .join('');

  const selectedBytes = state.leftovers
    .filter((l) => state.selectedLeftovers.has(l.path))
    .reduce((s, l) => s + l.sizeBytes, 0);
  document.getElementById('reclaimLeftoverBytes').textContent = formatBytes(selectedBytes);
}

async function loadApps() {
  const res = await api.scanApps();
  state.apps = res.apps || [];
  renderApps();
}

// Recycle Bin logic
function renderTrash() {
  const badge = document.getElementById('trashBadge');
  badge.textContent = state.trashItems.length;
  badge.classList.toggle('hidden', state.trashItems.length === 0);

  const totalBytes = state.trashItems.reduce((s, i) => s + (i.sizeBytes || 0), 0);
  document.getElementById('trashCount').textContent = state.trashItems.length;
  document.getElementById('trashSize').textContent = formatBytes(totalBytes);

  const q = state.trashSearch.trim().toLowerCase();
  const filtered = q
    ? state.trashItems.filter((i) => `${i.name} ${i.originalLocation}`.toLowerCase().includes(q))
    : state.trashItems;

  const container = document.getElementById('trashList');
  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">🗑️</div><p>Recycle Bin đang trống.</p></div>';
    return;
  }

  container.innerHTML = filtered
    .map(
      (item) => `
      <div class="row-item">
        <div class="row-avatar">📄</div>
        <div class="row-main">
          <div class="row-title">${escapeHtml(item.name)} <span class="badge">${escapeHtml(item.type || 'File')}</span></div>
          <div class="row-sub">Vị trí cũ: ${escapeHtml(item.originalLocation || '—')} • Xoá lúc: ${escapeHtml(item.dateDeleted || '—')}</div>
        </div>
        <div class="row-size">${formatBytes(item.sizeBytes)}</div>
      </div>`
    )
    .join('');
}

async function loadTrash() {
  const res = await api.scanTrash();
  state.trashItems = res.items || [];
  renderTrash();
}

// Activity Monitor logic
function renderMonitor(snap) {
  if (!snap) return;
  const cpu = snap.cpuPercent || 0;
  document.getElementById('monCpuText').textContent = `${cpu.toFixed(1)}%`;
  const cpuBar = document.getElementById('monCpuBar');
  cpuBar.style.width = `${cpu}%`;
  cpuBar.className = `metric-fill ${cpu > 80 ? 'red' : cpu > 45 ? 'orange' : 'green'}`;

  if (snap.memory) {
    const used = formatBytes(snap.memory.usedBytes);
    const total = formatBytes(snap.memory.totalBytes);
    const free = formatBytes(snap.memory.freeBytes);
    const pct = Math.round((snap.memory.usedFraction || 0) * 100);
    document.getElementById('monRamText').textContent = `${used} / ${total}`;
    document.getElementById('monRamBar').style.width = `${pct}%`;
    document.getElementById('monRamSub').textContent = `Còn trống: ${free} (${100 - pct}%)`;
  }

  if (snap.disk) {
    const avail = formatBytes(snap.disk.freeBytes);
    const total = formatBytes(snap.disk.totalBytes);
    const pct = snap.disk.totalBytes > 0 ? Math.round((snap.disk.usedBytes / snap.disk.totalBytes) * 100) : 0;
    document.getElementById('diskLabel').textContent = `Ổ ${snap.disk.drive}`;
    document.getElementById('diskText').textContent = `Trống ${avail} / ${total}`;
    document.getElementById('diskBarFill').style.width = `${pct}%`;

    document.getElementById('monDiskText').textContent = `Trống ${avail}`;
    document.getElementById('monDiskBar').style.width = `${pct}%`;
    document.getElementById('monDiskSub').textContent = `Tổng dung lượng: ${total}`;
  }

  state.processes = snap.processes || [];
  renderProcessList();
}

function renderProcessList() {
  const q = state.procSearch.trim().toLowerCase();
  let list = state.processes.filter((p) => {
    if (state.procFilter === 'apps' && !p.isApp) return false;
    if (q) {
      const hay = `${p.name} ${p.path} ${p.pid}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.procSort === 'cpu-desc') list.sort((a, b) => b.cpuPercent - a.cpuPercent);
  else if (state.procSort === 'ram-desc') list.sort((a, b) => b.memoryBytes - a.memoryBytes);
  else list.sort((a, b) => a.name.localeCompare(b.name));

  const container = document.getElementById('procList');
  container.innerHTML = list
    .slice(0, 150)
    .map(
      (p) => `
      <div class="proc-row">
        <div>
          <div class="row-title">${escapeHtml(p.name)} ${p.isApp ? '<span class="badge badge-blue">App</span>' : ''}</div>
          <div class="row-sub mono">${escapeHtml(p.path)}</div>
        </div>
        <div class="col-right mono muted">${p.pid}</div>
        <div class="col-right" style="color: ${p.cpuPercent > 50 ? '#f87171' : p.cpuPercent > 20 ? '#fbbf24' : '#34d399'}; font-weight: 700;">
          ${p.cpuPercent.toFixed(1)}%
        </div>
        <div class="col-right" style="font-weight: 600;">${formatBytes(p.memoryBytes)}</div>
        <div class="proc-actions">
          <button class="btn btn-secondary btn-sm" data-quit-pid="${p.pid}" data-quit-name="${escapeHtml(p.name)}" type="button">Thoát</button>
          <button class="btn btn-danger btn-sm" data-kill-pid="${p.pid}" data-kill-name="${escapeHtml(p.name)}" type="button">Buộc dừng</button>
        </div>
      </div>`
    )
    .join('');
}

async function refreshMonitorOnce() {
  const snap = await api.getMonitorSnapshot();
  renderMonitor(snap);
}

function startMonitorPolling() {
  stopMonitorPolling();
  refreshMonitorOnce();
  state.monitorTimer = setInterval(() => {
    if (state.activeTab === 'monitor') refreshMonitorOnce();
  }, 2000);
}

function stopMonitorPolling() {
  if (state.monitorTimer) {
    clearInterval(state.monitorTimer);
    state.monitorTimer = null;
  }
}

// Event Listeners
document.getElementById('appSearchInput').addEventListener('input', (e) => {
  state.appSearch = e.target.value;
  renderApps();
});

document.getElementById('appSortSelect').addEventListener('change', (e) => {
  state.appSort = e.target.value;
  renderApps();
});

document.getElementById('appFilterPills').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#appFilterPills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.appFilter = btn.dataset.filter;
  renderApps();
});

document.getElementById('appsList').addEventListener('click', (e) => {
  const row = e.target.closest('[data-app-id]');
  if (row) selectApp(row.dataset.appId);
});

document.getElementById('leftoversList').addEventListener('change', (e) => {
  const cb = e.target.closest('input[data-lpath]');
  if (!cb) return;
  if (cb.checked) state.selectedLeftovers.add(cb.dataset.lpath);
  else state.selectedLeftovers.delete(cb.dataset.lpath);
  renderLeftovers();
});

document.getElementById('toggleLeftoversBtn').addEventListener('click', () => {
  if (state.selectedLeftovers.size === state.leftovers.length) state.selectedLeftovers.clear();
  else state.selectedLeftovers = new Set(state.leftovers.map((l) => l.path));
  renderLeftovers();
});

document.getElementById('openFolderBtn').addEventListener('click', async () => {
  if (!state.currentApp?.installLocation) return;
  const res = await api.openLocation(state.currentApp.installLocation);
  if (!res.ok) showToast(res.error || 'Không mở được thư mục', 'error');
});

document.getElementById('uninstallBtn').addEventListener('click', () => {
  if (!state.currentApp || state.currentApp.protected) return;
  const paths = Array.from(state.selectedLeftovers);
  openModal(
    `Gỡ cài đặt "${state.currentApp.name}"?`,
    `Sẽ chạy trình gỡ cài đặt của ứng dụng và chuyển ${paths.length} thư mục rác đã chọn vào Recycle Bin.`,
    async () => {
      const res = await api.uninstallApp({ targetApp: state.currentApp, leftoverPaths: paths });
      if (res.ok) {
        showToast(`Đã gỡ ${state.currentApp.name} và dọn ${res.trashedCount} mục rác.`);
        await loadApps();
      } else {
        showToast(res.error || 'Không thể gỡ ứng dụng.', 'error');
      }
    }
  );
});

document.getElementById('trashSearchInput').addEventListener('input', (e) => {
  state.trashSearch = e.target.value;
  renderTrash();
});

document.getElementById('openRecycleBtn').addEventListener('click', () => api.openTrash());

document.getElementById('emptyRecycleBtn').addEventListener('click', () => {
  openModal(
    'Dọn sạch toàn bộ Recycle Bin?',
    'Tất cả dữ liệu trong Thùng rác Windows sẽ bị xoá vĩnh viễn và không thể hoàn tác.',
    async () => {
      const res = await api.emptyTrash();
      if (res.ok) {
        showToast('Đã dọn sạch Recycle Bin!');
        await loadTrash();
      } else {
        showToast(res.error || 'Không thể dọn Recycle Bin', 'error');
      }
    }
  );
});

document.getElementById('procSearchInput').addEventListener('input', (e) => {
  state.procSearch = e.target.value;
  renderProcessList();
});

document.getElementById('procSortSelect').addEventListener('change', (e) => {
  state.procSort = e.target.value;
  renderProcessList();
});

document.getElementById('procFilterPills').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#procFilterPills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.procFilter = btn.dataset.pfilter;
  renderProcessList();
});

document.getElementById('procList').addEventListener('click', (e) => {
  const quitBtn = e.target.closest('[data-quit-pid]');
  if (quitBtn) {
    const pid = parseInt(quitBtn.dataset.quitPid, 10);
    const name = quitBtn.dataset.quitName;
    openModal(`Thoát tiến trình "${name}" (PID ${pid})?`, 'Tiến trình sẽ nhận tín hiệu đóng bình thường.', async () => {
      const res = await api.terminateProcess({ pid, force: false });
      showToast(res.ok ? `Đã gửi lệnh thoát ${name}` : res.error, res.ok ? 'success' : 'error');
      setTimeout(refreshMonitorOnce, 500);
    });
    return;
  }

  const killBtn = e.target.closest('[data-kill-pid]');
  if (killBtn) {
    const pid = parseInt(killBtn.dataset.killPid, 10);
    const name = killBtn.dataset.killName;
    openModal(
      `Buộc dừng ngay "${name}" (PID ${pid})?`,
      'Dữ liệu chưa lưu trong tiến trình này có thể bị mất.',
      async () => {
        const res = await api.terminateProcess({ pid, force: true });
        showToast(res.ok ? `Đã buộc dừng ${name}` : res.error, res.ok ? 'success' : 'error');
        setTimeout(refreshMonitorOnce, 500);
      }
    );
  }
});

document.getElementById('refreshBtn').addEventListener('click', async () => {
  if (state.activeTab === 'apps') await loadApps();
  else if (state.activeTab === 'trash') await loadTrash();
  else await refreshMonitorOnce();
  showToast('Đã cập nhật dữ liệu mới nhất.');
});

document.getElementById('modalCancelBtn').addEventListener('click', closeModal);
document.getElementById('modalConfirmBtn').addEventListener('click', async () => {
  const fn = state.pendingConfirm;
  closeModal();
  if (fn) await fn();
});

// Init
(async function init() {
  const info = await api.getPlatformInfo();
  state.isWindows = info.isWindows;
  document.getElementById('demoBanner').classList.toggle('hidden', info.isWindows);
  await Promise.all([loadApps(), loadTrash(), refreshMonitorOnce()]);
})();
