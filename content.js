// GitHub AVIF Diff Renderer
// Replaces "Binary file not shown" placeholders with inline <img> for AVIF files.

const PROCESSED_FLAG = 'data-avif-rendered';
const SUPPORTED_EXTENSIONS = ['.avif'];

function findRawUrl(fileBlock) {
  // Look for any link inside the file block that points to a blob,
  // then transform /blob/<sha>/<path> -> raw.githubusercontent.com/<owner>/<repo>/<sha>/<path>.
  const blobLink = fileBlock.querySelector('a[href*="/blob/"]');
  if (!blobLink) return null;
  const match = blobLink.href.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  if (!match) return null;
  const [, owner, repo, sha, path] = match;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${path}`;
}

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

function renderFileBlock(fileBlock) {
  if (fileBlock.hasAttribute(PROCESSED_FLAG)) return;

  const fileType = fileBlock.getAttribute('data-file-type') || '';
  const path = fileBlock.getAttribute('data-path') || '';
  if (!SUPPORTED_EXTENSIONS.includes(fileType.toLowerCase())) return;
  if (fileBlock.getAttribute('data-file-deleted') === 'true') return;

  // GitHub renders the binary message inside .data, .js-blob-wrapper, or similar containers.
  const target =
    fileBlock.querySelector('.js-blob-wrapper') ||
    fileBlock.querySelector('.data') ||
    fileBlock.querySelector('.diff-table') ||
    fileBlock.querySelector('.js-file-content');

  if (!target) return;

  const placeholderText = (target.textContent || '').toLowerCase();
  if (!placeholderText.includes('binary file')) return;

  const rawUrl = findRawUrl(fileBlock);
  if (!rawUrl) return;

  fileBlock.setAttribute(PROCESSED_FLAG, '1');
  target.innerHTML = '';
  target.appendChild(buildPreview(rawUrl, path));
}

function scan(root) {
  const blocks = (root || document).querySelectorAll('div.file[data-file-type]');
  blocks.forEach(renderFileBlock);
}

scan();

// GitHub uses progressive rendering and PJAX-style navigation, so re-scan on DOM changes.
const observer = new MutationObserver((mutations) => {
  for (const m of mutations) {
    for (const node of m.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches?.('div.file[data-file-type]')) {
        renderFileBlock(node);
      } else {
        scan(node);
      }
    }
  }
});
observer.observe(document.body, { childList: true, subtree: true });

// Also re-run on GitHub's soft navigations.
['turbo:load', 'pjax:end', 'soft-nav:end'].forEach((event) => {
  document.addEventListener(event, () => scan());
});
