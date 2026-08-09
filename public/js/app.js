// Balaka VIMS - app shell. No framework: the device this runs on in the
// field is often a low-end Android phone, so we keep the JS small and
// dependency-free.
//
// Workflow: Community Vaccinators (CVs) collect data and report it to their
// Assistant Veterinary Officer (AVO) or AHSA, who logs into this app and
// enters each CV's weekly numbers on their behalf. So the login here is the
// AVO/AHSA, and the entry form asks "which CV is this report for?" every time.

const COUNT_FIELDS = [
  ['new_hh_registered', 'New Household Head Registered'],
  ['old_hh_registered', 'Old Household Head Registered'],
  ['female_hh_registered', 'Female Household Registered'],
  ['chicken_registered', 'Chicken Registered'],
  ['new_hh_vaccinated', 'New Household Head Vaccinated'],
  ['old_hh_vaccinated', 'Old Household Head Vaccinated'],
  ['female_hh_vaccinated', 'Female Household Vaccinated'],
  ['chicken_vaccinated', 'Chicken Vaccinated'],
  ['vials_issued', 'Vials Issued'],
  ['vials_used', 'Vials Used'],
  ['vials_wasted', 'Vials Wasted'],
  ['vials_outsourced', 'Vials Outsourced'],
  ['vials_paid', 'Vials Paid']
];
const CHECK_FIELDS = [
  ['cv_audit', 'CV Audit'],
  ['storage_monitoring', 'Storage Monitoring'],
  ['cv_mapping', 'CV Mapping']
];

const root = document.getElementById('app');

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Monday-of-week helper - the register works in Monday-start weeks.
function mondayOf(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}
function recentMondays(count = 8) {
  const out = [];
  let m = new Date(mondayOf(new Date()));
  for (let i = 0; i < count; i++) {
    out.push(m.toISOString().slice(0, 10));
    m.setDate(m.getDate() - 7);
  }
  return out;
}

function session() {
  return {
    token: localStorage.getItem('bv_token'),
    role: localStorage.getItem('bv_role'),
    name: localStorage.getItem('bv_name'),
    officerRole: localStorage.getItem('bv_officer_role')
  };
}
function setSession(data) {
  localStorage.setItem('bv_token', data.token);
  localStorage.setItem('bv_role', data.role);
  localStorage.setItem('bv_name', data.name || '');
  if (data.officerRole) localStorage.setItem('bv_officer_role', data.officerRole);
}
function clearSession() {
  ['bv_token', 'bv_role', 'bv_name', 'bv_officer_role'].forEach((k) => localStorage.removeItem(k));
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function statusPill() {
  const online = navigator.onLine;
  return `<span class="pill ${online ? 'pill-online' : 'pill-offline'}">${online ? 'Online' : 'Offline'}</span>`;
}

// ---------- ROUTER ----------
async function render() {
  const s = session();
  root.innerHTML = '';
  if (!s.token) {
    root.appendChild(await RoleSelectView());
  } else if (s.role === 'officer') {
    root.appendChild(await OfficerHomeView());
  } else {
    root.appendChild(await SupervisorView());
  }
}

// ---------- ROLE SELECT ----------
async function RoleSelectView() {
  const view = el(`
    <div class="screen center">
      <div class="brand">
        <div class="stamp">BV</div>
        <h1>Balaka VIMS</h1>
        <p class="muted">Vaccination Information Management System</p>
      </div>
      <div class="card-stack">
        <button class="btn btn-primary btn-large" id="btn-officer">I am an AVO / AHSA<br><span class="btn-subtext">Entering CV weekly reports</span></button>
        <button class="btn btn-secondary btn-large" id="btn-sup">District Office / Supervisor</button>
      </div>
    </div>
  `);
  view.querySelector('#btn-officer').onclick = async () => {
    root.innerHTML = '';
    root.appendChild(await OfficerLoginView());
  };
  view.querySelector('#btn-sup').onclick = async () => {
    root.innerHTML = '';
    root.appendChild(SupervisorLoginView());
  };
  return view;
}

// ---------- OFFICER LOGIN (AVO / AHSA) ----------
async function OfficerLoginView() {
  const view = el(`
    <div class="screen">
      <button class="link-back" id="back">&larr; Back</button>
      <h2>AVO / AHSA Login</h2>
      <p class="muted">You'll enter each Community Vaccinator's weekly report on their behalf.</p>
      <div class="field">
        <label>Your Name</label>
        <input type="text" id="inp-name" autocomplete="name" placeholder="e.g. James Banda" />
      </div>
      <div class="field">
        <label>Your Role</label>
        <div class="toggle-group" id="role-toggle" data-key="officer_role">
          <button type="button" class="toggle-btn" data-val="AVO">AVO</button>
          <button type="button" class="toggle-btn" data-val="AHSA">AHSA</button>
        </div>
      </div>
      <div class="field">
        <label>PIN</label>
        <input type="password" id="inp-pin" inputmode="numeric" maxlength="8" placeholder="Default: 1234" />
      </div>
      <div class="error" id="err" hidden></div>
      <button class="btn btn-primary btn-large" id="btn-login">Log In</button>
    </div>
  `);

  view.querySelector('#back').onclick = async () => { root.innerHTML = ''; root.appendChild(await RoleSelectView()); };

  const roleGroup = view.querySelector('#role-toggle');
  roleGroup.querySelectorAll('.toggle-btn').forEach((btn) => {
    btn.onclick = () => {
      roleGroup.querySelectorAll('.toggle-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      roleGroup.dataset.value = btn.dataset.val;
    };
  });

  view.querySelector('#btn-login').onclick = async () => {
    const err = view.querySelector('#err');
    err.hidden = true;
    const name = view.querySelector('#inp-name').value.trim();
    const officerRole = roleGroup.dataset.value;
    const pin = view.querySelector('#inp-pin').value.trim();
    if (!name || !officerRole || !pin) {
      err.textContent = 'Please enter your name, select AVO or AHSA, and enter your PIN.';
      err.hidden = false;
      return;
    }
    try {
      const data = await API.officerLogin(name, officerRole, pin);
      setSession({ token: data.token, role: 'officer', name: data.officer.name, officerRole: data.officer.officer_role });
      await render();
    } catch (e) {
      err.textContent = navigator.onLine ? e.message : 'Cannot log in for the first time while offline. Connect once, then you can work offline.';
      err.hidden = false;
    }
  };

  return view;
}

// ---------- CV PICKER (used inside the entry form) ----------
// Cascading EPA -> Cluster -> CV Name selector, with the same IndexedDB
// roster cache used previously at login, so it still works offline after
// the first successful load.
async function renderCvPicker(container) {
  container.innerHTML = `
    <div class="field">
      <label>EPA</label>
      <select id="pk-epa"><option value="">Loading...</option></select>
    </div>
    <div class="field">
      <label>Cluster (Section)</label>
      <select id="pk-cluster" disabled><option value="">Select EPA first</option></select>
    </div>
    <div class="field">
      <label>Community Vaccinator</label>
      <select id="pk-cv" disabled><option value="">Select Cluster first</option></select>
    </div>
  `;
  const epaSel = container.querySelector('#pk-epa');
  const clusterSel = container.querySelector('#pk-cluster');
  const cvSel = container.querySelector('#pk-cv');

  let epas;
  try {
    epas = await API.getEpas();
    await IDB.cacheRoster('epas', epas);
  } catch {
    epas = (await IDB.getRoster('epas')) || [];
  }
  epaSel.innerHTML = '<option value="">Select EPA</option>' + epas.map((e) => `<option value="${e.id}">${e.name}</option>`).join('');

  epaSel.onchange = async () => {
    const epaId = epaSel.value;
    clusterSel.innerHTML = '<option value="">Loading...</option>';
    clusterSel.disabled = true;
    cvSel.innerHTML = '<option value="">Select Cluster first</option>';
    cvSel.disabled = true;
    if (!epaId) return;
    let clusters;
    try {
      clusters = await API.getClusters(epaId);
      await IDB.cacheRoster(`clusters_${epaId}`, clusters);
    } catch {
      clusters = (await IDB.getRoster(`clusters_${epaId}`)) || [];
    }
    clusterSel.innerHTML = '<option value="">Select Cluster</option>' + clusters.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
    clusterSel.disabled = false;
  };

  clusterSel.onchange = async () => {
    const clusterId = clusterSel.value;
    cvSel.innerHTML = '<option value="">Loading...</option>';
    cvSel.disabled = true;
    if (!clusterId) return;
    let vacs;
    try {
      vacs = await API.getVaccinators(clusterId);
      await IDB.cacheRoster(`vacs_${clusterId}`, vacs);
    } catch {
      vacs = (await IDB.getRoster(`vacs_${clusterId}`)) || [];
    }
    cvSel.innerHTML = '<option value="">Select CV</option>' + vacs.map((v) => `<option value="${v.id}">${v.name}</option>`).join('');
    cvSel.disabled = false;
  };

  return { epaSel, clusterSel, cvSel };
}

// ---------- OFFICER HOME (entry form + local history) ----------
async function OfficerHomeView() {
  const s = session();
  const view = el(`
    <div class="screen">
      <header class="topbar">
        <div>
          <div class="eyebrow">${s.officerRole}</div>
          <h2>${s.name}</h2>
        </div>
        <div class="topbar-right">
          ${statusPill()}
          <button class="btn btn-ghost" id="btn-logout">Log out</button>
        </div>
      </header>

      <div class="sync-bar" id="sync-bar"></div>

      <h3 class="section-title" style="margin-top:12px; border-top:none; padding-top:0;">Whose report is this?</h3>
      <div id="cv-picker"></div>

      <div class="field">
        <label>Week Start (Monday)</label>
        <select id="sel-week"></select>
      </div>

      <form id="entry-form" class="entry-form"></form>

      <button class="btn btn-primary btn-large" id="btn-save">Save Entry</button>
      <div class="error" id="save-err" hidden></div>
      <div class="ok" id="ok" hidden>Saved. It will sync automatically when you're online.</div>

      <h3 class="section-title">Entries Saved On This Device</h3>
      <div id="history"></div>

      <h3 class="section-title">My Synced Entries (made a mistake? delete it here)</h3>
      <div id="mine"></div>
    </div>
  `);

  view.querySelector('#btn-logout').onclick = () => { clearSession(); render(); };

  const picker = await renderCvPicker(view.querySelector('#cv-picker'));

  const weekSel = view.querySelector('#sel-week');
  weekSel.innerHTML = recentMondays(8).map((w, i) => `<option value="${w}">${w}${i === 0 ? ' (this week)' : ''}</option>`).join('');

  const form = view.querySelector('#entry-form');
  form.innerHTML = COUNT_FIELDS.map(([key, label]) => `
    <div class="field stepper-field">
      <label>${label}</label>
      <div class="stepper">
        <button type="button" class="stepper-btn" data-dec="${key}">&minus;</button>
        <input type="number" min="0" inputmode="numeric" id="f_${key}" value="0" />
        <button type="button" class="stepper-btn" data-inc="${key}">&plus;</button>
      </div>
    </div>
  `).join('') + CHECK_FIELDS.map(([key, label]) => `
    <div class="field">
      <label>${label}</label>
      <div class="toggle-group" data-key="${key}">
        <button type="button" class="toggle-btn" data-val="Yes">Yes</button>
        <button type="button" class="toggle-btn" data-val="No">No</button>
      </div>
    </div>
  `).join('');

  form.querySelectorAll('.stepper-btn').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.inc || btn.dataset.dec;
      const input = form.querySelector(`#f_${key}`);
      const delta = btn.dataset.inc ? 1 : -1;
      input.value = Math.max(0, Number(input.value || 0) + delta);
    };
  });
  form.querySelectorAll('.toggle-group').forEach((group) => {
    group.querySelectorAll('.toggle-btn').forEach((btn) => {
      btn.onclick = () => {
        group.querySelectorAll('.toggle-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        group.dataset.value = btn.dataset.val;
      };
    });
  });

  view.querySelector('#btn-save').onclick = async () => {
    const saveErr = view.querySelector('#save-err');
    saveErr.hidden = true;

    const vaccinatorId = picker.cvSel.value;
    if (!vaccinatorId) {
      saveErr.textContent = 'Please select the EPA, Cluster and Community Vaccinator this report is for.';
      saveErr.hidden = false;
      return;
    }

    const entry = {
      client_uuid: uuid(),
      week_start: weekSel.value,
      status: 'pending',
      vaccinator_id: Number(vaccinatorId),
      vaccinator_name: picker.cvSel.options[picker.cvSel.selectedIndex].text,
      epa_name: picker.epaSel.options[picker.epaSel.selectedIndex].text,
      cluster_name: picker.clusterSel.options[picker.clusterSel.selectedIndex].text,
      officer_name: s.name,
      officer_role: s.officerRole
    };
    for (const [key] of COUNT_FIELDS) entry[key] = Number(form.querySelector(`#f_${key}`).value || 0);
    for (const [key] of CHECK_FIELDS) entry[key] = form.querySelector(`.toggle-group[data-key="${key}"]`).dataset.value || null;

    await IDB.saveEntry(entry);
    view.querySelector('#ok').hidden = false;
    setTimeout(() => { view.querySelector('#ok').hidden = true; }, 3000);
    form.querySelectorAll('input[type=number]').forEach((i) => (i.value = 0));
    form.querySelectorAll('.toggle-btn').forEach((b) => b.classList.remove('active'));

    await renderSyncBar(view);
    await renderHistory(view);
    Sync.syncNow((msg) => renderSyncBar(view, msg)).then(() => { renderSyncBar(view); renderHistory(view); renderMine(view); });
  };

  await renderSyncBar(view);
  await renderHistory(view);
  await renderMine(view);
  Sync.watch((msg) => renderSyncBar(view, msg));
  window.addEventListener('online', () => { renderSyncBar(view); renderHistory(view); });
  window.addEventListener('offline', () => renderSyncBar(view));

  return view;
}

async function renderSyncBar(view, msg) {
  const bar = view.querySelector('#sync-bar');
  if (!bar) return;
  const pending = await IDB.pendingEntries();
  if (msg) {
    bar.innerHTML = `<span class="pill pill-syncing">${msg}</span>`;
  } else if (pending.length > 0) {
    bar.innerHTML = `<span class="pill pill-offline">${pending.length} entr${pending.length === 1 ? 'y' : 'ies'} waiting to sync</span>`;
  } else {
    bar.innerHTML = `<span class="pill pill-online">All entries synced</span>`;
  }
}

async function renderHistory(view) {
  const box = view.querySelector('#history');
  if (!box) return;
  const all = (await IDB.allEntries()).sort((a, b) => b.week_start.localeCompare(a.week_start));
  if (all.length === 0) {
    box.innerHTML = `<p class="muted">No entries saved on this device yet.</p>`;
    return;
  }
  box.innerHTML = `
    <div class="table-wrap">
    <table class="table">
      <thead><tr><th>CV</th><th>Cluster</th><th>Week</th><th>Chicken Vacc.</th><th>Status</th></tr></thead>
      <tbody>
        ${all.map((e) => `
          <tr>
            <td>${e.vaccinator_name || ''}</td>
            <td>${e.cluster_name || ''}</td>
            <td>${e.week_start}</td>
            <td>${e.chicken_vaccinated}</td>
            <td><span class="stamp-mini ${e.status === 'synced' ? 'stamp-synced' : 'stamp-pending'}">${e.status === 'synced' ? 'SYNCED' : 'PENDING'}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    </div>
  `;
}

// Shows entries this officer has already submitted and synced to the
// server, each with a Delete button - so if a CV's numbers were entered
// wrong, the AVO/AHSA can fix it themselves instead of calling the
// district office. Requires an internet connection (it talks to the
// server, not the on-device queue), and only ever shows/deletes this
// officer's own entries - enforced server-side, not just hidden in the UI.
async function renderMine(view) {
  const box = view.querySelector('#mine');
  if (!box) return;
  box.innerHTML = `<p class="muted">Loading...</p>`;
  let rows;
  try {
    const data = await API.myEntries();
    rows = data.entries;
  } catch (e) {
    box.innerHTML = `<p class="muted">${navigator.onLine ? e.message : 'Connect to the internet to see and manage your synced entries.'}</p>`;
    return;
  }
  if (!rows || rows.length === 0) {
    box.innerHTML = `<p class="muted">No synced entries yet.</p>`;
    return;
  }
  box.innerHTML = `
    <div class="table-wrap">
    <table class="table">
      <thead><tr><th>CV</th><th>Week</th><th>Entered</th><th></th></tr></thead>
      <tbody>
        ${rows.map((r) => `
          <tr>
            <td>${r.vaccinator_name}</td>
            <td>${r.week_start}</td>
            <td>${r.created_at}</td>
            <td><button class="btn btn-ghost btn-small" data-del="${r.id}">Delete</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    </div>
  `;
  box.querySelectorAll('[data-del]').forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm('Delete this entry? This cannot be undone.')) return;
      btn.disabled = true;
      btn.textContent = 'Deleting...';
      try {
        await API.deleteMyEntry(btn.dataset.del);
        await renderMine(view);
      } catch (e) {
        alert(e.message);
        btn.disabled = false;
        btn.textContent = 'Delete';
      }
    };
  });
}

// ---------- SUPERVISOR LOGIN ----------
function SupervisorLoginView() {
  const view = el(`
    <div class="screen center">
      <button class="link-back" id="back">&larr; Back</button>
      <h2>District Office Login</h2>
      <div class="field">
        <label>Username</label>
        <input type="text" id="inp-user" autocomplete="username" />
      </div>
      <div class="field">
        <label>Password</label>
        <input type="password" id="inp-pass" autocomplete="current-password" />
      </div>
      <div class="error" id="err" hidden></div>
      <button class="btn btn-primary btn-large" id="btn-login">Log In</button>
      <p class="muted small">Requires an internet connection.</p>
    </div>
  `);
  view.querySelector('#back').onclick = async () => { root.innerHTML = ''; root.appendChild(await RoleSelectView()); };
  view.querySelector('#btn-login').onclick = async () => {
    const err = view.querySelector('#err');
    err.hidden = true;
    try {
      const data = await API.supervisorLogin(view.querySelector('#inp-user').value, view.querySelector('#inp-pass').value);
      setSession({ token: data.token, role: 'supervisor', name: data.supervisor.name });
      await render();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
    }
  };
  return view;
}

// ---------- SUPERVISOR DASHBOARD ----------
async function SupervisorView() {
  const s = session();
  const view = el(`
    <div class="screen wide">
      <header class="topbar">
        <div>
          <div class="eyebrow">District Office</div>
          <h2>${s.name}</h2>
        </div>
        <div class="topbar-right">
          ${statusPill()}
          <button class="btn btn-ghost" id="btn-logout">Log out</button>
        </div>
      </header>

      <nav class="tabs">
        <button class="tab active" data-tab="district">District</button>
        <button class="tab" data-tab="epa">By EPA</button>
        <button class="tab" data-tab="cluster">By Cluster</button>
        <button class="tab" data-tab="individual">By Vaccinator</button>
        <button class="tab" data-tab="weekly">Weekly</button>
        <button class="tab" data-tab="monthly">Monthly</button>
      </nav>

      <div id="tab-content" class="tab-content"><p class="muted">Loading...</p></div>
    </div>
  `);

  view.querySelector('#btn-logout').onclick = () => { clearSession(); render(); };

  const tabs = view.querySelectorAll('.tab');
  tabs.forEach((tab) => {
    tab.onclick = async () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      await loadTab(tab.dataset.tab, view.querySelector('#tab-content'));
    };
  });

  await loadTab('district', view.querySelector('#tab-content'));
  return view;
}

function fmtPct(v) { return v === null || v === undefined ? '-' : `${v}%`; }

async function loadTab(tab, container) {
  container.innerHTML = `<p class="muted">Loading...</p>`;
  try {
    if (tab === 'district') {
      const d = await API.summary.district();
      container.innerHTML = summaryCard('Balaka District - All-Time Totals', [d]);
    } else if (tab === 'epa') {
      const rows = await API.summary.epa();
      container.innerHTML = summaryTable(rows, [{ key: 'epa', label: 'EPA' }]);
    } else if (tab === 'cluster') {
      const rows = await API.summary.cluster();
      container.innerHTML = summaryTable(rows, [{ key: 'epa', label: 'EPA' }, { key: 'cluster', label: 'Cluster' }]);
    } else if (tab === 'individual') {
      const rows = await API.summary.individual();
      container.innerHTML = summaryTable(rows, [{ key: 'epa', label: 'EPA' }, { key: 'cluster', label: 'Cluster' }, { key: 'name', label: 'Vaccinator' }]);
    } else if (tab === 'weekly') {
      const rows = await API.summary.weekly();
      container.innerHTML = summaryTable(rows, [{ key: 'week_start', label: 'Week Start' }, { key: 'epa', label: 'EPA' }, { key: 'cluster', label: 'Cluster' }]);
    } else if (tab === 'monthly') {
      const rows = await API.summary.monthly();
      container.innerHTML = summaryTable(rows, [{ key: 'month', label: 'Month' }, { key: 'epa', label: 'EPA' }, { key: 'cluster', label: 'Cluster' }]);
    }
  } catch (e) {
    container.innerHTML = `<div class="error">${navigator.onLine ? e.message : 'Dashboard data requires an internet connection.'}</div>`;
  }
}

function summaryCard(title, rows) {
  const r = rows[0];
  return `
    <h3 class="section-title">${title}</h3>
    <div class="stat-grid">
      <div class="stat"><div class="stat-value">${r.entries}</div><div class="stat-label">Entries</div></div>
      <div class="stat"><div class="stat-value">${r.chicken_vaccinated}</div><div class="stat-label">Chicken Vaccinated</div></div>
      <div class="stat"><div class="stat-value">${r.chicken_registered}</div><div class="stat-label">Chicken Registered</div></div>
      <div class="stat"><div class="stat-value">${r.new_hh_vaccinated + r.old_hh_vaccinated + r.female_hh_vaccinated}</div><div class="stat-label">HH Vaccinated</div></div>
      <div class="stat"><div class="stat-value">${r.vials_used}</div><div class="stat-label">Vials Used</div></div>
      <div class="stat"><div class="stat-value">${r.vials_wasted}</div><div class="stat-label">Vials Wasted</div></div>
      <div class="stat"><div class="stat-value">${fmtPct(r.cv_audit_pct)}</div><div class="stat-label">CV Audit</div></div>
      <div class="stat"><div class="stat-value">${fmtPct(r.storage_monitoring_pct)}</div><div class="stat-label">Storage OK</div></div>
    </div>
  `;
}

function summaryTable(rows, dimCols) {
  if (!rows || rows.length === 0) return `<p class="muted">No data yet.</p>`;
  const metricCols = [
    ['entries', 'Entries'], ['chicken_registered', 'Chk Reg'], ['chicken_vaccinated', 'Chk Vacc'],
    ['new_hh_vaccinated', 'New HH Vacc'], ['old_hh_vaccinated', 'Old HH Vacc'], ['female_hh_vaccinated', 'Female HH Vacc'],
    ['vials_used', 'Vials Used'], ['vials_wasted', 'Vials Wasted'],
    ['cv_audit_pct', 'CV Audit %'], ['storage_monitoring_pct', 'Storage %'], ['cv_mapping_pct', 'Mapping %']
  ];
  return `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>${dimCols.map((c) => `<th>${c.label}</th>`).join('')}${metricCols.map(([, l]) => `<th>${l}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              ${dimCols.map((c) => `<td>${r[c.key] ?? ''}</td>`).join('')}
              ${metricCols.map(([k]) => `<td>${k.endsWith('pct') ? fmtPct(r[k]) : (r[k] ?? 0)}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- BOOT ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js').catch(() => {}));
}
render();
