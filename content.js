// GitHub AVIF Diff Renderer
// Replaces "Binary file not shown" placeholders with inline <img> for AVIF files.
//
// Supports both diff layouts GitHub currently ships:
// 1. Classic /files view: <div class="file" data-file-type=".avif" data-path="...">
// 2. New /changes (logged-in React) view: <div class="...PullRequestDiffsList-module__diffEntry...">
//    with a "Binary file not shown." placeholder and a filename anchor inside.

const PROCESSED_FLAG = 'data-avif-rendered';
const SUPPORTED_EXTENSIONS = ['.avif'];
const PLACEHOLDER_TEXT = 'binary file';

function buildPreview(rawUrl, path) {
  const wrapper = document.createElement('div');
  wrapper.className = 'avif-render-wrapper';

  const img = document.createElement('img');
  img.alt = path;
  img.loading = 'lazy';
  img.src = rawUrl;
  img.addEventListener('error', () => {
    wrapper.innerHTML = '';
    const err = document.createElement('div');
    err.className = 'avif-render-error';
    err.textContent = 'Could not load AVIF preview from ' + rawUrl;
    wrapper.appendChild(err);
  });

  const meta = document.createElement('div');
  meta.className = 'avif-render-meta';
  meta.textContent = path;

  wrapper.appendChild(img);
  wrapper.appendChild(meta);
  return wrapper;
}

// Point at github.com/<owner>/<repo>/raw/... rather than raw.githubusercontent.com.
// The github.com URL is same-origin, so the browser sends the session cookie and
// GitHub redirects to raw.githubusercontent.com with a short-lived ?token= for
// private repos. Hitting raw.githubusercontent.com directly 404s for private repos
// because it never sees the github.com session.
function rawUrlFor(owner, repo, sha, path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return `https://github.com/${owner}/${repo}/raw/${sha}/${encodedPath}`;
}

function hasAvifExtension(path) {
  if (!path) return false;
  const lower = path.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

// ---------- Classic /files view (logged-out, or when GitHub serves the legacy DOM) ----------

function findRawUrlFromBlobLink(fileBlock) {
  const blobLink = fileBlock.querySelector('a[href*="/blob/"]');
  if (!blobLink) return null;
  const m = blobLink.href.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  if (!m) return null;
  const [, owner, repo, sha, path] = m;
  // The href path is already URL-encoded, so decode it before rawUrlFor re-encodes it.
  return rawUrlFor(owner, repo, sha, decodeURIComponent(path));
}

function renderClassic(fileBlock) {
  if (fileBlock.hasAttribute(PROCESSED_FLAG)) return;
  const fileType = (fileBlock.getAttribute('data-file-type') || '').toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(fileType)) return;
  if (fileBlock.getAttribute('data-file-deleted') === 'true') return;

  const target =
    fileBlock.querySelector('.js-blob-wrapper') ||
    fileBlock.querySelector('.data') ||
    fileBlock.querySelector('.diff-table') ||
    fileBlock.querySelector('.js-file-content');
  if (!target) return;
  if (!(target.textContent || '').toLowerCase().includes(PLACEHOLDER_TEXT)) return;

  const rawUrl = findRawUrlFromBlobLink(fileBlock);
  if (!rawUrl) return;

  fileBlock.setAttribute(PROCESSED_FLAG, '1');
  target.innerHTML = '';
  target.appendChild(buildPreview(rawUrl, fileBlock.getAttribute('data-path') || ''));
}

// ---------- New /changes view (logged-in React app) ----------

function repoFromLocation() {
  const m = location.pathname.match(/^\/([^/]+)\/([^/]+)/);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}

let cachedSha = null;

function findHeadSha() {
  if (cachedSha) return cachedSha;
  const scripts = document.querySelectorAll(
    'script[data-target="react-app.embeddedData"], script[type="application/json"]'
  );
  for (const s of scripts) {
    const text = s.textContent || '';
    const m =
      text.match(/"head[Ss]ha":"([0-9a-f]{40})"/) ||
      text.match(/"headRefOid":"([0-9a-f]{40})"/) ||
      text.match(/"newOid":"([0-9a-f]{40})"/) ||
      text.match(/"oid":"([0-9a-f]{40})"/);
    if (m) {
      cachedSha = m[1];
      return cachedSha;
    }
  }
  // Fallback: scan all inline scripts.
  for (const s of document.querySelectorAll('script')) {
    const m = (s.textContent || '').match(/"headRefOid":"([0-9a-f]{40})"/);
    if (m) {
      cachedSha = m[1];
      return cachedSha;
    }
  }
  return null;
}

function cleanPath(text) {
  // GitHub wraps paths in LRM (U+200E) / RLM (U+200F) marks for bidi safety.
  return (text || '').replace(/[‎‏]/g, '').trim();
}

function renderNewLayout(placeholder) {
  if (!placeholder || placeholder.hasAttribute(PROCESSED_FLAG)) return;
  if (!/^\s*Binary file not shown\.?\s*$/i.test(placeholder.textContent || '')) return;

  // Walk up to the diff entry.
  let entry = placeholder.parentElement;
  while (
    entry &&
    !(entry.className?.toString?.() || '').includes('PullRequestDiffsList-module__diffEntry')
  ) {
    entry = entry.parentElement;
  }
  if (!entry) return;

  // The filename anchor inside the entry holds the full repo-relative path.
  const fileLink = Array.from(entry.querySelectorAll('a')).find((a) =>
    hasAvifExtension(cleanPath(a.textContent))
  );
  if (!fileLink) return;
  const path = cleanPath(fileLink.textContent);
  if (!hasAvifExtension(path)) return;

  const repo = repoFromLocation();
  const sha = findHeadSha();
  if (!repo || !sha) return;

  const rawUrl = rawUrlFor(repo.owner, repo.repo, sha, path);

  placeholder.setAttribute(PROCESSED_FLAG, '1');
  entry.setAttribute(PROCESSED_FLAG, '1');
  placeholder.innerHTML = '';
  placeholder.classList.remove('p-2');
  placeholder.appendChild(buildPreview(rawUrl, path));
}

// ---------- Top-level scan ----------

function scan(root) {
  const scope = root || document;

  // Classic layout.
  const classicBlocks = scope.querySelectorAll
    ? scope.querySelectorAll('div.file[data-file-type]')
    : [];
  classicBlocks.forEach(renderClassic);

  // New layout: every "Binary file not shown." placeholder.
  const placeholders = scope.querySelectorAll
    ? scope.querySelectorAll('.fgColor-muted')
    : [];
  placeholders.forEach((el) => {
    if ((el.textContent || '').trim().toLowerCase().startsWith(PLACEHOLDER_TEXT)) {
      renderNewLayout(el);
    }
  });
}

scan();

const observer = new MutationObserver((mutations) => {
  for (const m of mutations) {
    for (const node of m.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches?.('div.file[data-file-type]')) {
        renderClassic(node);
      } else if (
        node.matches?.('.fgColor-muted') &&
        (node.textContent || '').trim().toLowerCase().startsWith(PLACEHOLDER_TEXT)
      ) {
        renderNewLayout(node);
      } else {
        scan(node);
      }
    }
  }
});
observer.observe(document.body, { childList: true, subtree: true });

['turbo:load', 'pjax:end', 'soft-nav:end'].forEach((event) => {
  document.addEventListener(event, () => {
    cachedSha = null;
    scan();
  });
});
