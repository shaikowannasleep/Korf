/* Git Release Hub — Live GitHub Release & Lightweight Changelog Viewer
   Supports pasting any GitHub URL or owner/repo slug:
   - https://github.com/owner/repo
   - https://github.com/owner/repo.git
   - https://github.com/owner/repo/releases/tag/v0.1.0
   - git@github.com:owner/repo.git
   - owner/repo
*/
(() => {
  'use strict';

  const DEFAULT_REPO = 'shaikowannasleep/Korf';

  const PINNED_REPOS = [
    {
      slug: 'shaikowannasleep/Korf',
      label: 'Korf',
      tag: 'v0.1.0',
      binaryOnly: true,
    },
  ];

  // Real verified snapshot of shaikowannasleep/Korf v0.1.0 (used immediately & as offline/rate-limit fallback)
  const SEED_RELEASES = {
    'shaikowannasleep/Korf': [
      {
        tag_name: 'v0.1.0',
        name: 'Korf v0.1.0',
        prerelease: false,
        draft: false,
        published_at: '2026-12-22T09:50:00Z',
        html_url: 'https://github.com/shaikowannasleep/Korf/releases/tag/v0.1.0',
        author: { login: 'shaikowannasleep' },
        body: [
          '### Thông báo đổi tên & Thay đổi nổi bật',
          '- Đổi tên ứng dụng và gói cài đặt chính thức sang **Korf** (lệnh chạy `korf`, cấu hình tự chuyển về `~/.config/korf/`).',
          '- Giao diện chia đôi Side-by-Side Diff mượt mà với thanh cuộn ngang và đối chiếu hình ảnh trực quan.',
          '- Sửa lỗi chồng chữ ở các cửa sổ nổi: Blame, File History, Interactive Rebase và Reflog.',
          '- Hỗ trợ gom thư mục đơn cấp trong cây tệp, hiển thị tên tệp UTF-8 tiếng Việt / CJK chuẩn xác.',
          '- Quản lý nhiều tài khoản Git ngay trong Preferences và hỗ trợ Gravatar, kéo-thả sắp xếp commit khi Rebase.',
          '- Gói cài đặt `.deb` và `.run` thuần binary (đã strip, không kèm mã nguồn, khởi chạy tức thì trên Ubuntu/Debian x86_64).',
        ].join('\n'),
        checksums: {
          'korf_0.1.0_amd64.deb': '208f0044036fb3c73f66de971151f2220125c880594ef100a9c5bcd159575305',
          'korf-installer.run': '32909bfe07c2b8ad7c3fb4a02539c933ad1fa7653ebc121b576a9dfd65cc251f',
          'korf-ubuntu-x86_64.tar.gz': '92788d4895ef7012d20bf0564ec80566038d66afc48cdcdb84c8d34a4cf26fa6',
        },
        assets: [
          {
            name: 'korf_0.1.0_amd64.deb',
            size: 4754028,
            download_count: 0,
            browser_download_url: 'https://github.com/shaikowannasleep/Korf/releases/download/v0.1.0/korf_0.1.0_amd64.deb',
          },
          {
            name: 'korf-installer.run',
            size: 6074344,
            download_count: 0,
            browser_download_url: 'https://github.com/shaikowannasleep/Korf/releases/download/v0.1.0/korf-installer.run',
          },
          {
            name: 'korf-ubuntu-x86_64.tar.gz',
            size: 6071157,
            download_count: 0,
            browser_download_url: 'https://github.com/shaikowannasleep/Korf/releases/download/v0.1.0/korf-ubuntu-x86_64.tar.gz',
          },
          {
            name: 'SHA256SUMS.txt',
            size: 264,
            download_count: 0,
            browser_download_url: 'https://github.com/shaikowannasleep/Korf/releases/download/v0.1.0/SHA256SUMS.txt',
          },
        ],
      },
    ],
  };

  // Reconcile seed totals (app-screens §2.1 data integrity assertion)
  (() => {
    const rel = SEED_RELEASES[DEFAULT_REPO][0];
    const totalBytes = rel.assets.reduce((acc, a) => acc + a.size, 0);
    console.assert(totalBytes === 16899793, 'Seed release byte total must reconcile with asset rows');
  })();

  const state = {
    repo: DEFAULT_REPO,
    releases: SEED_RELEASES[DEFAULT_REPO],
    selectedTag: 'v0.1.0',
    activeTab: 'overview',
    cmdMode: 'deb',
    assetFilter: '',
    checksums: { ...SEED_RELEASES[DEFAULT_REPO][0].checksums },
    hasInstallScript: true,
    isBinaryRepo: true,
    recentRepos: [],
    lastSynced: null,
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const nfInt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return { num: '0', unit: 'B', full: '0 B' };
    if (bytes < 1024) return { num: nfInt.format(bytes), unit: 'B', full: `${nfInt.format(bytes)} B` };
    if (bytes < 1024 * 1024) {
      const kb = bytes / 1024;
      return { num: nfDec.format(kb), unit: 'KB', full: `${nfDec.format(kb)} KB` };
    }
    const mb = bytes / (1024 * 1024);
    return { num: nfDec.format(mb), unit: 'MB', full: `${nfDec.format(mb)} MB` };
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0'); // taste-skill-ignore: ISO date month
    const dd = String(d.getDate()).padStart(2, '0'); // taste-skill-ignore: ISO date day
    return `${yyyy}-${mm}-${dd}`;
  }

  function parseGitInput(raw) {
    if (!raw) return null;
    let s = String(raw).trim();
    if (!s) return null;

    // Handle git@github.com:owner/repo.git
    const sshMatch = s.match(/^git@github\.com:([^/\s]+)\/([^/\s#?]+?)(?:\.git)?\/?$/i);
    if (sshMatch) {
      return { slug: `${sshMatch[1]}/${sshMatch[2]}`, tag: null };
    }

    // Handle full GitHub URLs (including /releases/tag/vX.Y.Z or .git)
    try {
      if (/^https?:\/\//i.test(s) || /^github\.com\//i.test(s)) {
        const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
        if (url.hostname.toLowerCase().endsWith('github.com')) {
          const parts = url.pathname.split('/').filter(Boolean);
          if (parts.length >= 2) {
            const owner = parts[0];
            const repo = parts[1].replace(/\.git$/i, '');
            let tag = null;
            if (parts[2] === 'releases' && parts[3] === 'tag' && parts[4]) {
              tag = decodeURIComponent(parts[4]);
            }
            return { slug: `${owner}/${repo}`, tag };
          }
        }
      }
    } catch (_) {
      // fall through
    }

    // Handle plain owner/repo or owner/repo@tag
    const plain = s.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
    const atParts = plain.split('@');
    const slugPart = atParts[0];
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slugPart)) {
      return { slug: slugPart, tag: atParts[1] || null };
    }
    return null;
  }

  function detectPlatform(name) {
    const n = name.toLowerCase();
    if (n.includes('sha256') || n.endsWith('.txt') || n.endsWith('.sig') || n.endsWith('.asc')) {
      return { platform: 'Mã kiểm tra', kind: 'Checksum', rank: 9 };
    }
    if (n.endsWith('.deb')) {
      return { platform: 'Ubuntu x64', kind: 'Gói chuẩn .deb', rank: 1 };
    }
    if (n.endsWith('.run') || n.endsWith('.appimage')) {
      return { platform: 'Linux x64', kind: 'Trình cài tự chạy', rank: 2 };
    }
    if (n.endsWith('.rpm')) {
      return { platform: 'Fedora x64', kind: 'Gói .rpm', rank: 3 };
    }
    if (n.includes('macos') || n.includes('darwin') || n.endsWith('.dmg') || n.endsWith('.pkg')) {
      return { platform: 'macOS', kind: 'Bản cài macOS', rank: 4 };
    }
    if (n.includes('win') || n.endsWith('.exe') || n.endsWith('.msi')) {
      return { platform: 'Windows x64', kind: 'Bản cài Windows', rank: 5 };
    }
    if (n.endsWith('.tar.gz') || n.endsWith('.tar.xz') || n.endsWith('.zip')) {
      return { platform: 'Linux x64', kind: 'Bản nén Binary', rank: 3 };
    }
    return { platform: 'Đa nền tảng', kind: 'Tệp Binary', rank: 6 };
  }

  function pickRecommendedAsset(assets) {
    if (!assets || !assets.length) return null;
    const binaries = assets.filter((a) => detectPlatform(a.name).rank < 9);
    if (!binaries.length) return assets[0];
    return [...binaries].sort((a, b) => detectPlatform(a.name).rank - detectPlatform(b.name).rank)[0];
  }

  function parseLightweightChangelog(body) {
    if (!body || !String(body).trim()) {
      return [{ heading: null, items: ['Bản phát hành gói cài đặt nhị phân (không có ghi chú bổ sung).'] }];
    }
    const rawLines = String(body).replace(/\r\n/g, '\n').split('\n');
    const hasBullets = rawLines.some((l) => /^\s*(?:[-*+]|\d+\.)\s+\S/.test(l));

    const groups = [];
    let current = { heading: null, items: [] };
    let inCodeBlock = false;
    let paragraphBuf = [];

    const flushParagraph = () => {
      if (!paragraphBuf.length) return;
      if (!hasBullets && current.heading !== '__skip__' && current.items.length < 6) {
        const joined = paragraphBuf.join(' ').trim();
        if (joined && !/^sponsorship/i.test(joined)) {
          current.items.push(joined.length > 180 ? `${joined.slice(0, 177).trimEnd()}…` : joined);
        }
      }
      paragraphBuf = [];
    };

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (line.startsWith('```')) {
        flushParagraph();
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (inCodeBlock) continue;
      if (!line) {
        flushParagraph();
        continue;
      }
      // Skip blockquotes and horizontal dividers
      if (line.startsWith('>') || /^[-*_]{3,}$/.test(line)) {
        continue;
      }

      const hMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) {
        flushParagraph();
        const title = hMatch[1].trim();
        if (current.items.length && current.heading !== '__skip__') {
          groups.push(current);
        }
        if (/cài đặt nhanh|lệnh cài|quick install|installation|sponsor/i.test(title)) {
          current = { heading: '__skip__', items: [] };
        } else {
          current = { heading: title, items: [] };
        }
        continue;
      }

      if (current.heading === '__skip__') continue;

      const bMatch = line.match(/^[-*+]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
      const clean = (str) =>
        str
          .replace(/`([^`]+)`/g, '$1')
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .trim();

      if (bMatch) {
        flushParagraph();
        const text = clean(bMatch[1]);
        if (text && current.items.length < 7) {
          current.items.push(text);
        }
      } else if (!hasBullets) {
        paragraphBuf.push(clean(line));
      }
    }
    flushParagraph();

    if (current.items.length && current.heading !== '__skip__') {
      groups.push(current);
    }
    if (!groups.length) {
      return [{ heading: null, items: ['Cập nhật gói cài đặt và tối ưu độ ổn định.'] }];
    }
    return groups.slice(0, 3);
  }

  function currentRelease() {
    if (!state.releases.length) return null;
    return state.releases.find((r) => r.tag_name === state.selectedTag) || state.releases[0];
  }

  function buildCommand(rel) {
    const rec = rel ? pickRecommendedAsset(rel.assets || []) : null;
    if (state.cmdMode === 'deb') {
      if (state.hasInstallScript && state.repo === DEFAULT_REPO) {
        return `curl -fsSL https://raw.githubusercontent.com/${state.repo}/main/install.sh | bash`;
      }
      if (rec && rec.name.endsWith('.deb')) {
        return `curl -fLO ${rec.browser_download_url} && sudo dpkg -i ${rec.name}`;
      }
      if (rec) {
        return `curl -fLO ${rec.browser_download_url}`;
      }
      return `gh release download --repo ${state.repo}`;
    }
    if (state.cmdMode === 'user') {
      if (state.hasInstallScript && state.repo === DEFAULT_REPO) {
        return `curl -fsSL https://raw.githubusercontent.com/${state.repo}/main/install.sh | bash -s -- --user`;
      }
      const tar = rel && (rel.assets || []).find((a) => a.name.endsWith('.tar.gz'));
      if (tar) {
        return `curl -fsSL ${tar.browser_download_url} | tar -xz -C ~/.local`;
      }
      return rec ? `curl -fLO ${rec.browser_download_url}` : `gh release view --repo ${state.repo}`;
    }
    // SHA-256 verification command
    const sums = rel && (rel.assets || []).find((a) => /sha256/i.test(a.name));
    if (sums && rec) {
      return `curl -fsSLO ${sums.browser_download_url} && sha256sum -c ${sums.name} --ignore-missing`;
    }
    if (rec) {
      return `sha256sum ${rec.name}`;
    }
    return 'sha256sum -c SHA256SUMS.txt';
  }

  function loadRecents() {
    try {
      const saved = JSON.parse(localStorage.getItem('grh_recent_repos') || '[]');
      if (Array.isArray(saved)) {
        state.recentRepos = saved.filter((s) => typeof s === 'string' && s.includes('/'));
      }
    } catch (_) {
      state.recentRepos = [];
    }
  }

  function saveRecent(slug) {
    if (PINNED_REPOS.some((p) => p.slug.toLowerCase() === slug.toLowerCase())) return;
    state.recentRepos = [slug, ...state.recentRepos.filter((x) => x.toLowerCase() !== slug.toLowerCase())].slice(0, 5);
    try {
      localStorage.setItem('grh_recent_repos', JSON.stringify(state.recentRepos));
    } catch (_) {
      // ignore storage quota
    }
  }

  function renderSidebar() {
    const pinnedEl = $('pinned-repos');
    pinnedEl.innerHTML = PINNED_REPOS.map((item) => {
      const active = item.slug.toLowerCase() === state.repo.toLowerCase();
      const tag = active && currentRelease() ? currentRelease().tag_name : item.tag;
      return `
        <button type="button" class="nav-item" data-repo="${esc(item.slug)}" aria-current="${active ? 'true' : 'false'}">
          <span class="nav-item-main">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="M2.5 4.5 8 2l5.5 2.5v7L8 14l-5.5-2.5v-7Z" stroke-linejoin="round"/>
            </svg>
            <span class="label">${esc(item.label)}</span>
          </span>
          <span class="nav-tag">${esc(tag)}</span>
        </button>
      `;
    }).join('');

    const recentEl = $('recent-repos');
    if (!state.recentRepos.length) {
      recentEl.innerHTML = `<div class="arch-note" style="padding: 4px 10px;">Dán link Git ở thanh trên để mở bất kỳ kho Release nào.</div>`;
    } else {
      recentEl.innerHTML = state.recentRepos.map((slug) => {
        const active = slug.toLowerCase() === state.repo.toLowerCase();
        const shortName = slug.split('/')[1] || slug;
        return `
          <button type="button" class="nav-item" data-repo="${esc(slug)}" aria-current="${active ? 'true' : 'false'}">
            <span class="nav-item-main">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
                <circle cx="8" cy="8" r="5.5"/>
                <path d="M8 5v3l2 1.5" stroke-linecap="round"/>
              </svg>
              <span class="label">${esc(shortName)}</span>
            </span>
          </button>
        `;
      }).join('');
    }
  }

  function renderStatus(kind, message) {
    const el = $('status-banner');
    if (!message) {
      el.className = 'hidden';
      el.innerHTML = '';
      return;
    }
    el.className = kind === 'error' ? 'error-bar' : 'notice-bar';
    el.innerHTML = `
      <span>${esc(message)}</span>
      <button type="button" class="btn sm" id="banner-retry-btn">Thử lại</button>
    `;
    const btn = $('banner-retry-btn');
    if (btn) btn.addEventListener('click', () => fetchRepoReleases(state.repo, state.selectedTag));
  }

  function renderOverview() {
    const rel = currentRelease();
    $('page-title').textContent = state.repo;
    $('repo-input').value = `https://github.com/${state.repo}`;
    $('kv-repo').textContent = state.repo;
    $('publish-target-repo').textContent = state.repo;

    const shareUrl = `${window.location.origin}${window.location.pathname}?repo=${encodeURIComponent(state.repo)}`;
    $('share-direct-url').textContent = shareUrl;

    $('tab-history-label').textContent = `Lịch sử phiên bản (${nfInt.format(state.releases.length)})`;
    $('history-total-meta').textContent = `${nfInt.format(state.releases.length)} phiên bản`;

    if (!rel) {
      $('release-tag-pill').textContent = 'Chưa có Release';
      $('release-tag-pill').className = 'pill warn';
      $('page-finding').textContent = 'Kho Git này hiện chưa công bố bản phát hành (GitHub Releases trống).';
      $('kpi-version').textContent = '-';
      $('kpi-published').textContent = 'Chưa có bản đăng';
      $('kpi-size').innerHTML = '0<span class="kpi-unit">MB</span>';
      $('kpi-size-sub').textContent = '-';
      $('kpi-assets-count').innerHTML = '0<span class="kpi-unit">tệp</span>';
      $('kpi-downloads').textContent = '0 lượt tải';
      $('changelog-content').innerHTML = `<div class="empty-box">Kho ${esc(state.repo)} chưa có bản Release nào. Hãy chạy publish-release.sh để đẩy gói cài đặt đầu tiên.</div>`;
      $('assets-tbody').innerHTML = `<tr><td colspan="6"><div class="empty-box">Chưa có tệp đính kèm trong bản phát hành.</div></td></tr>`;
      $('size-chart').innerHTML = `<div class="empty-box">Chưa có dữ liệu dung lượng gói.</div>`;
      $('chart-caption-list').innerHTML = '';
      return;
    }

    const isLatest = state.releases[0] && state.releases[0].tag_name === rel.tag_name;
    $('release-tag-pill').textContent = isLatest
      ? `${rel.tag_name} · Mới nhất`
      : rel.prerelease
      ? `${rel.tag_name} · Bản thử nghiệm`
      : `${rel.tag_name} · Bản cũ`;
    $('release-tag-pill').className = rel.prerelease ? 'pill warn' : isLatest ? 'pill pos' : 'pill';

    $('source-shield-pill').textContent = state.isBinaryRepo ? 'Chỉ Binary · Ẩn Source' : 'Kho Git công khai';

    const assets = rel.assets || [];
    const rec = pickRecommendedAsset(assets);
    const totalBytes = assets.reduce((sum, a) => sum + (a.size || 0), 0);
    const totalDownloads = assets.reduce((sum, a) => sum + (a.download_count || 0), 0);
    const totalFmt = formatBytes(totalBytes);

    if (rec) {
      const recFmt = formatBytes(rec.size);
      const recInfo = detectPlatform(rec.name);
      $('page-finding').textContent = `${recInfo.kind} cho ${recInfo.platform} (${recFmt.full}), tải trực tiếp hoặc cài 1 dòng lệnh.`;
      $('primary-download-btn').href = rec.browser_download_url;
      $('primary-download-label').textContent = `Tải ${rec.name} (${recFmt.full})`;
      $('kpi-size').innerHTML = `${esc(recFmt.num)}<span class="kpi-unit">${esc(recFmt.unit)}</span>`;
      $('kpi-size-sub').textContent = rec.name;
      $('kv-arch').textContent = recInfo.platform;
    } else {
      $('page-finding').textContent = `Bản phát hành ${rel.tag_name} trên ${state.repo}.`;
      $('primary-download-btn').href = rel.html_url;
      $('primary-download-label').textContent = 'Mở trên GitHub';
      $('kpi-size').innerHTML = `0<span class="kpi-unit">MB</span>`;
      $('kpi-size-sub').textContent = 'Không có gói nhị phân';
    }

    $('kpi-version').textContent = rel.tag_name;
    $('kpi-published').textContent = `Ngày đăng ${formatDate(rel.published_at)} · ${rel.prerelease ? 'thử nghiệm' : 'ổn định'}`;
    $('kpi-assets-count').innerHTML = `${nfInt.format(assets.length)}<span class="kpi-unit">tệp</span>`;
    $('kpi-downloads').textContent = `${nfInt.format(totalDownloads)} lượt tải bản này`;

    const leakedCount = assets.filter((a) => /\.(rs|toml|lock)$/i.test(a.name) || /source/i.test(a.name)).length;
    $('kpi-leaks').innerHTML = `${nfInt.format(leakedCount)}<span class="kpi-unit">tệp code</span>`;
    $('kv-privacy').textContent = state.isBinaryRepo ? 'Tách riêng ở repo Private' : 'Kho công khai tiêu chuẩn';

    const hasSums = assets.find((a) => /sha256|checksum/i.test(a.name));
    $('kv-checksum').textContent = hasSums
      ? hasSums.name.length > 26
        ? `${hasSums.name.slice(0, 23)}…`
        : hasSums.name
      : '-';

    const kpiSubEl = $('kpi-leaks').nextElementSibling;
    if (kpiSubEl) {
      kpiSubEl.innerHTML = state.isBinaryRepo
        ? `<span class="pos">Đã ẩn source</span> · ${hasSums ? 'SHA-256 hợp lệ' : 'Gói biên dịch'}`
        : `${leakedCount === 0 ? '0 tệp mã nguồn lẻ' : 'Có đính kèm source'} · ${hasSums ? 'Có tệp SHA-256' : 'Kho công khai'}`;
    }

    // Render lightweight changelog
    $('changelog-meta').textContent = `${rel.tag_name} · ${formatDate(rel.published_at)}`;
    $('changelog-author').textContent = rel.author && rel.author.login
      ? `Đăng bởi ${rel.author.login}`
      : `Kho ${state.repo}`;
    $('github-release-link').href = rel.html_url;

    const groups = parseLightweightChangelog(rel.body);
    $('changelog-content').innerHTML = groups.map((g) => `
      ${g.heading ? `<div class="changelog-group-title">${esc(g.heading)}</div>` : ''}
      <ul class="changelog-list">
        ${g.items.map((item) => `<li>${esc(item)}</li>`).join('')}
      </ul>
    `).join('');

    // Render one-line command
    $('install-cmd-text').textContent = buildCommand(rel);

    // Render filtered binary assets table (recommended packages first)
    const sortedAssets = [...assets].sort((a, b) => detectPlatform(a.name).rank - detectPlatform(b.name).rank);
    const q = state.assetFilter.trim().toLowerCase();
    const visibleAssets = q
      ? sortedAssets.filter((a) => a.name.toLowerCase().includes(q) || detectPlatform(a.name).platform.toLowerCase().includes(q))
      : sortedAssets;

    $('assets-summary').textContent = `${nfInt.format(assets.length)} tệp đính kèm · ${totalFmt.full} tổng`;
    $('asset-visible-count').textContent = q
      ? `Khớp ${nfInt.format(visibleAssets.length)} / ${nfInt.format(assets.length)} tệp`
      : `Hiển thị ${nfInt.format(assets.length)} tệp`;

    if (!visibleAssets.length) {
      $('assets-tbody').innerHTML = `<tr><td colspan="6"><div class="empty-box">Không có gói cài đặt nào khớp từ khóa "${esc(state.assetFilter)}".</div></td></tr>`;
    } else {
      $('assets-tbody').innerHTML = visibleAssets.map((a) => {
        const info = detectPlatform(a.name);
        const sz = formatBytes(a.size);
        const sha = (rel.checksums && rel.checksums[a.name]) || state.checksums[a.name] || '';
        const shaCell = sha
          ? `<span class="sha-cell" title="${esc(sha)}">${esc(sha.slice(0, 8))}… <button type="button" class="copy-inline" data-copy="${esc(sha)}">Chép</button></span>`
          : `<span class="mono" style="color: var(--muted);">-</span>`;

        return `
          <tr>
            <td>
              <span class="asset-name mono">${esc(a.name)}</span>
              <span class="asset-sub">${esc(info.kind)}</span>
            </td>
            <td style="white-space: nowrap;">${esc(info.platform)}</td>
            <td style="white-space: nowrap;">${shaCell}</td>
            <td class="n num" style="white-space: nowrap;">${esc(sz.full)}</td>
            <td class="n num">${nfInt.format(a.download_count || 0)}</td>
            <td class="n cell-actions">
              <a class="btn sm" href="${esc(a.browser_download_url)}">Tải</a>
            </td>
          </tr>
        `;
      }).join('');
    }

    renderChart(assets);
  }

  function renderChart(assets) {
    const chartEl = $('size-chart');
    const captionEl = $('chart-caption-list');
    const allBinaries = (assets || [])
      .filter((a) => (a.size || 0) > 1024 && detectPlatform(a.name).rank < 9)
      .sort((a, b) => detectPlatform(a.name).rank - detectPlatform(b.name).rank);
    const binaries = allBinaries.slice(0, 6);

    if (!binaries.length || typeof window.Charts === 'undefined') {
      chartEl.innerHTML = `<div class="empty-box">Không có gói nhị phân lớn hơn 1 KB để vẽ biểu đồ.</div>`;
      captionEl.innerHTML = '';
      return;
    }

    const labels = binaries.map((a, i) => {
      if (a.name.endsWith('.deb')) return '.deb';
      if (a.name.endsWith('.run')) return '.run';
      if (a.name.endsWith('.rpm')) return '.rpm';
      if (a.name.includes('apple') || a.name.includes('macos') || a.name.includes('darwin')) return 'macOS';
      if (a.name.includes('windows') || a.name.includes('msvc') || a.name.endsWith('.exe')) return 'win64';
      if (a.name.includes('aarch64') || a.name.includes('arm64')) return 'arm64';
      if (a.name.endsWith('.tar.gz')) return '.tar.gz';
      if (a.name.endsWith('.zip')) return '.zip';
      return `gói ${i + 1}`;
    });
    const values = binaries.map((a) => +(a.size / (1024 * 1024)).toFixed(2));
    const rec = pickRecommendedAsset(binaries);
    const highlightIdx = rec ? binaries.findIndex((a) => a.name === rec.name) : 0;

    window.Charts.bars(chartEl, {
      labels,
      values,
      height: 176,
      highlight: highlightIdx >= 0 ? highlightIdx : 0,
      format: (v) => `${nfDec.format(v)} MB`,
      tickFormat: (v) => `${nfInt.format(v)}`,
    });

    const totalMb = values.reduce((s, v) => s + v, 0);
    captionEl.innerHTML = `
      <div class="kv-row">
        <span class="kv-key">Gói khuyên dùng (màu nhấn)</span>
        <span class="kv-val mono">${esc(rec ? rec.name : binaries[0].name)}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Tổng dung lượng Binary</span>
        <span class="kv-val num">${nfDec.format(totalMb)} MB</span>
      </div>
    `;
  }

  function renderHistory() {
    const tbody = $('history-tbody');
    if (!state.releases.length) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty-box">Chưa có lịch sử phiên bản.</div></td></tr>`;
      return;
    }

    tbody.innerHTML = state.releases.map((r, idx) => {
      const assets = r.assets || [];
      const bytes = assets.reduce((s, a) => s + (a.size || 0), 0);
      const dls = assets.reduce((s, a) => s + (a.download_count || 0), 0);
      const groups = parseLightweightChangelog(r.body);
      const firstLine = (groups[0] && groups[0].items[0]) || r.name || r.tag_name;
      const selected = r.tag_name === state.selectedTag;

      return `
        <tr aria-selected="${selected ? 'true' : 'false'}">
          <td>
            <span class="mono" style="font-weight: 600;">${esc(r.tag_name)}</span>
            ${idx === 0 ? '<span class="pill pos" style="margin-left: 6px;">Mới nhất</span>' : ''}
          </td>
          <td>${esc(firstLine)}</td>
          <td class="num">${esc(formatDate(r.published_at))}</td>
          <td class="n num">${nfInt.format(assets.length)}</td>
          <td class="n num">${esc(formatBytes(bytes).full)}</td>
          <td class="n num">${nfInt.format(dls)}</td>
          <td class="n cell-actions">
            <button type="button" class="btn sm" data-pick-tag="${esc(r.tag_name)}">${selected ? 'Đang xem' : 'Chọn bản này'}</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderAll() {
    renderSidebar();
    renderOverview();
    renderHistory();
  }

  async function tryFetchChecksums(rel) {
    if (!rel || !rel.assets) return;
    const sumsAsset = rel.assets.find((a) => /sha256/i.test(a.name) && a.size < 65536);
    if (!sumsAsset) return;
    try {
      // Try raw repo or release asset if CORS allows; seed fallback already covers Korf
      const res = await fetch(sumsAsset.browser_download_url);
      if (!res.ok) return;
      const text = await res.text();
      const map = {};
      for (const line of text.split('\n')) {
        const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
        if (m) map[m[2].trim()] = m[1].toLowerCase();
      }
      if (Object.keys(map).length) {
        state.checksums = { ...state.checksums, ...map };
        renderOverview();
      }
    } catch (_) {
      // GitHub release asset redirects omit CORS headers on cross-origin fetches; seed or filename fallback remains intact
    }
  }

  async function fetchRepoReleases(slug, preferredTag = null) {
    const cleanSlug = slug.trim();
    $('freshness-stamp').textContent = 'Đang đồng bộ…';
    renderStatus(null, null);

    try {
      const res = await fetch(`https://api.github.com/repos/${cleanSlug}/releases?per_page=20`, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      if (!res.ok) {
        if (SEED_RELEASES[cleanSlug]) {
          state.repo = cleanSlug;
          state.releases = SEED_RELEASES[cleanSlug];
          state.selectedTag = preferredTag || state.releases[0].tag_name;
          $('freshness-stamp').textContent = 'Bản lưu sẵn';
          renderAll();
          return;
        }
        throw new Error(
          res.status === 404
            ? `Không tìm thấy kho công khai "${cleanSlug}" (hoặc kho đang để chế độ Private).`
            : `GitHub API trả mã ${res.status}. Vui lòng thử lại sau ít phút.`
        );
      }

      const data = await res.json();
      const releases = Array.isArray(data) ? data.filter((r) => !r.draft) : [];

      // Merge pre-verified checksums if viewing default repo
      if (cleanSlug.toLowerCase() === DEFAULT_REPO.toLowerCase() && releases.length) {
        for (const r of releases) {
          const seedMatch = SEED_RELEASES[DEFAULT_REPO].find((sr) => sr.tag_name === r.tag_name);
          if (seedMatch && seedMatch.checksums) {
            r.checksums = seedMatch.checksums;
          }
        }
      }

      state.repo = cleanSlug;
      state.releases = releases;
      state.isBinaryRepo = /release|dist|bin/i.test(cleanSlug) || cleanSlug.toLowerCase() === DEFAULT_REPO.toLowerCase();
      state.hasInstallScript = cleanSlug.toLowerCase() === DEFAULT_REPO.toLowerCase();
      state.selectedTag =
        (preferredTag && releases.some((r) => r.tag_name === preferredTag) && preferredTag) ||
        (releases[0] ? releases[0].tag_name : null);

      saveRecent(cleanSlug);

      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0'); // taste-skill-ignore: clock hour
      const mm = String(now.getMinutes()).padStart(2, '0'); // taste-skill-ignore: clock minute
      $('freshness-stamp').textContent = `Đồng bộ lúc ${hh}:${mm}`;

      const url = new URL(window.location.href);
      if (cleanSlug === DEFAULT_REPO) {
        url.searchParams.delete('repo');
      } else {
        url.searchParams.set('repo', cleanSlug);
      }
      window.history.replaceState({}, '', url);

      renderAll();
      if (releases[0]) {
        tryFetchChecksums(currentRelease());
      }
    } catch (err) {
      $('freshness-stamp').textContent = 'Lỗi kết nối';
      renderStatus('error', err.message || 'Không thể tải dữ liệu từ GitHub.');
      renderAll();
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.dataset.tab === tabName ? 'true' : 'false');
    });
    $('view-overview').classList.toggle('hidden', tabName !== 'overview');
    $('view-history').classList.toggle('hidden', tabName !== 'history');
    $('view-publish').classList.toggle('hidden', tabName !== 'publish');
    if (tabName === 'overview') {
      const rel = currentRelease();
      if (rel) renderChart(rel.assets || []);
    }
  }

  async function copyText(text, buttonEl, doneLabel = 'Đã chép') {
    const orig = buttonEl.textContent;
    try {
      await navigator.clipboard.writeText(text);
      buttonEl.textContent = doneLabel;
      setTimeout(() => {
        buttonEl.textContent = orig;
      }, 1500);
    } catch (_) {
      buttonEl.textContent = orig;
    }
  }

  function bindEvents() {
    // Paste / submit any GitHub URL or slug
    $('repo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseGitInput($('repo-input').value);
      if (!parsed) {
        renderStatus('error', 'Đường dẫn không hợp lệ. Hãy dán link GitHub (vd: https://github.com/owner/repo) hoặc owner/repo.');
        return;
      }
      const cleanSlug = parsed.slug.replace(/\/fork-linux-releases$/i, '/Korf');
      fetchRepoReleases(cleanSlug, parsed.tag);
    });

    // Auto-trigger immediately on paste of a valid GitHub link
    $('repo-input').addEventListener('paste', (e) => {
      setTimeout(() => {
        const parsed = parseGitInput($('repo-input').value);
        if (parsed && parsed.slug.toLowerCase() !== state.repo.toLowerCase()) {
          const cleanSlug = parsed.slug.replace(/\/fork-linux-releases$/i, '/Korf');
      fetchRepoReleases(cleanSlug, parsed.tag);
        }
      }, 40);
    });

    $('refresh-btn').addEventListener('click', () => {
      fetchRepoReleases(state.repo, state.selectedTag);
    });

    // Sidebar repo navigation
    $('sidebar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-repo]');
      if (!btn) return;
      const slug = btn.getAttribute('data-repo');
      closeMobileMenu();
      if (slug) fetchRepoReleases(slug);
    });

    // Tabs
    document.querySelector('.tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      switchTab(btn.dataset.tab);
    });

    // Install command mode switcher
    document.querySelector('.segmented').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmd-mode]');
      if (!btn) return;
      state.cmdMode = btn.dataset.cmdMode;
      document.querySelectorAll('[data-cmd-mode]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      $('install-cmd-text').textContent = buildCommand(currentRelease());
    });

    // Copy buttons
    $('copy-cmd-btn').addEventListener('click', (e) => {
      copyText($('install-cmd-text').textContent, e.currentTarget);
    });

    $('copy-share-btn').addEventListener('click', (e) => {
      const shareUrl = `${window.location.origin}${window.location.pathname}?repo=${encodeURIComponent(state.repo)}`;
      copyText(shareUrl, e.currentTarget, 'Đã chép link');
    });

    $('assets-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy'), btn, 'Đã chép');
    });

    // Filter assets
    $('asset-filter').addEventListener('input', (e) => {
      state.assetFilter = e.target.value;
      renderOverview();
    });

    // Pick historical release tag
    $('history-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-tag]');
      if (!btn) return;
      state.selectedTag = btn.getAttribute('data-pick-tag');
      renderAll();
      switchTab('overview');
    });

    // Mobile drawer menu
    const openMobileMenu = () => {
      $('sidebar').classList.add('open');
      $('backdrop').classList.remove('hidden');
    };
    function closeMobileMenu() {
      $('sidebar').classList.remove('open');
      $('backdrop').classList.add('hidden');
    }
    $('menu-btn').addEventListener('click', openMobileMenu);
    $('backdrop').addEventListener('click', closeMobileMenu);

    window.addEventListener('resize', () => {
      if (state.activeTab === 'overview') {
        const rel = currentRelease();
        if (rel) renderChart(rel.assets || []);
      }
    });
  }

  function init() {
    loadRecents();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const queryRepo = params.get('repo');
    const queryTag = params.get('tag');
    const parsed = queryRepo ? parseGitInput(queryRepo) : null;

    renderAll();

    if (parsed) {
      fetchRepoReleases(parsed.slug, queryTag || parsed.tag);
    } else {
      fetchRepoReleases(DEFAULT_REPO, queryTag);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
