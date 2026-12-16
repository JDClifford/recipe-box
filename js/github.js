// Talks to GitHub: the shared recipe list lives in data/recipes.json in this repo,
// and imports from a link run as a GitHub Action (.github/workflows/import.yml).

export const GH = {
  owner: 'JDClifford',
  repo: 'recipe-box',
  branch: 'main',
  path: 'data/recipes.json',
  workflow: 'import.yml'
};

const KEY = 'rb.key';
export const getKey = () => localStorage.getItem(KEY) || '';
export const setKey = k => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));

export class GhError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function api(path, { method = 'GET', body, raw = false, key = getKey(), auth = true } = {}) {
  const headers = {
    Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (auth && key) headers.Authorization = 'Bearer ' + key;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}${path}`, {
      method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new GhError(0, "Can't reach GitHub. Check the connection.");
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch {}
    throw new GhError(res.status, explain(res.status, msg));
  }
  if (res.status === 204) return null;
  return raw ? res.text() : res.json();
}

function explain(status, msg) {
  if (status === 401) return 'GitHub didn’t accept the key. It may have expired. Add a new one in Settings.';
  if (status === 403 && /rate limit/i.test(msg)) return 'GitHub is limiting requests for a bit. Try again in a few minutes.';
  if (status === 403) return 'The key doesn’t have permission for that. Check its permissions in Settings.';
  if (status === 404) return 'GitHub couldn’t find the recipe box. Check that the key can see the recipe-box repo.';
  if (status === 409 || status === 422) return 'Someone else saved at the same moment.';
  return msg || `GitHub answered ${status}.`;
}

function b64ToText(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function textToB64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Newest recipe list. With a key it comes straight from the repo; without one, from the public copy. */
export async function loadRemote() {
  if (getKey()) {
    const f = await api(`/contents/${GH.path}?ref=${GH.branch}`);
    const text = f.content ? b64ToText(f.content) : await api(`/contents/${GH.path}?ref=${GH.branch}`, { raw: true });
    return { data: JSON.parse(text), sha: f.sha };
  }
  try {
    const text = await api(`/contents/${GH.path}?ref=${GH.branch}`, { raw: true, auth: false });
    return { data: JSON.parse(text), sha: null };
  } catch {
    const res = await fetch(`data/recipes.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new GhError(res.status, 'Couldn’t load the recipes.');
    return { data: await res.json(), sha: null };
  }
}

/**
 * Applies a change to the shared list and saves it. If the other phone saved in between,
 * it loads the newer list and applies the same change again.
 */
export async function mutate(change, message) {
  if (!getKey()) throw new GhError(401, 'Add your GitHub key in Settings to save changes.');
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, sha } = await loadRemote();
    const result = change(data);
    if (result === false) return { data, sha };
    try {
      const out = await api(`/contents/${GH.path}`, {
        method: 'PUT',
        body: { message, content: textToB64(JSON.stringify(data, null, 2) + '\n'), sha, branch: GH.branch }
      });
      return { data, sha: out.content.sha };
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 3) continue;
      throw e;
    }
  }
}

/** Checks a key before saving it: it must see the repo and be able to write. */
export async function checkKey(key) {
  const repo = await api('', { key });
  if (!repo.permissions?.push) throw new GhError(403, 'That key can read the recipe box but can’t save to it. Set Contents to Read and write.');
  return repo;
}

export async function startImport({ url, addedBy, requestId }) {
  await api(`/actions/workflows/${GH.workflow}/dispatches`, {
    method: 'POST',
    body: { ref: GH.branch, inputs: { url, added_by: addedBy || '', request_id: requestId } }
  });
}

/** Finds the import run for a request, or null if GitHub hasn't listed it yet. */
export async function findImportRun(requestId) {
  const out = await api(`/actions/workflows/${GH.workflow}/runs?event=workflow_dispatch&per_page=15`);
  return (out.workflow_runs || []).find(r => r.display_title === `Import ${requestId}`) || null;
}

/** The reason an import run gave for failing, if GitHub shares it. */
export async function importFailureReason(run) {
  try {
    const jobs = await api(`/actions/runs/${run.id}/jobs`);
    const job = jobs.jobs?.[0];
    if (!job) return '';
    const ann = await api(`/check-runs/${job.id}/annotations`);
    const hit = (ann || []).find(a => a.title === 'Import failed') || (ann || []).find(a => a.annotation_level === 'failure');
    return hit?.message || '';
  } catch { return ''; }
}

export const repoUrl = () => `https://github.com/${GH.owner}/${GH.repo}`;
