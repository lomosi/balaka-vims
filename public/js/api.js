// Thin fetch wrapper. Every call is best-effort: callers decide what to do
// when it throws (usually: fall back to local IndexedDB and queue for sync).
const API = (() => {
  function authHeader() {
    const token = localStorage.getItem('bv_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function request(path, opts = {}) {
    const res = await fetch(`/api${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
        ...(opts.headers || {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Request failed (${res.status})`);
    }
    return res.json();
  }

  return {
    getEpas: () => request('/roster/epas'),
    getClusters: (epa_id) => request(`/roster/clusters?epa_id=${epa_id}`),
    getVaccinators: (cluster_id) => request(`/roster/vaccinators?cluster_id=${cluster_id}`),
    officerLogin: (name, officer_role, pin) => request('/auth/officer-login', { method: 'POST', body: { name, officer_role, pin } }),
    supervisorLogin: (username, password) => request('/auth/supervisor-login', { method: 'POST', body: { username, password } }),
    syncEntries: (entries) => request('/entries/sync', { method: 'POST', body: { entries } }),
    myEntries: () => request('/entries/mine'),
    deleteMyEntry: (id) => request(`/entries/mine/${id}`, { method: 'DELETE' }),
    summary: {
      individual: () => request('/summary/individual'),
      cluster: () => request('/summary/cluster'),
      epa: () => request('/summary/epa'),
      district: () => request('/summary/district'),
      weekly: (week_start) => request(`/summary/weekly${week_start ? `?week_start=${week_start}` : ''}`),
      monthly: (month) => request(`/summary/monthly${month ? `?month=${month}` : ''}`)
    }
  };
})();
