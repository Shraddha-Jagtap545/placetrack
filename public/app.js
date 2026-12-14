/* PlaceTrack web app: login, student pages and coordinator pages.
   All text is inserted with createTextNode / textContent, so user input can never run as HTML. */
(function () {
  'use strict';

  /* ---------- constants ---------- */
  var STATUS_LABEL = { applied: 'Applied', shortlisted: 'Shortlisted', interviewed: 'Interview', selected: 'Selected', rejected: 'Rejected' };
  var STATUS_ORDER = ['applied', 'shortlisted', 'interviewed', 'selected', 'rejected'];
  // Same workflow as the server (the server is still the one that enforces it)
  var NEXT = { applied: ['shortlisted', 'rejected'], shortlisted: ['interviewed', 'rejected'], interviewed: ['selected', 'rejected'], selected: [], rejected: [] };
  var ACTION = { shortlisted: 'Shortlist', interviewed: 'Move to interview', selected: 'Select', rejected: 'Reject' };

  var state = {
    user: null,
    filters: { q: '', branch: '', minPackage: '', openOnly: false },
    page: 1
  };
  var appEl = document.getElementById('app');

  /* ---------- tiny DOM helper ---------- */
  function h(tag, props) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(child && child.nodeType ? child : document.createTextNode(String(child)));
  }
  function mount(node) { appEl.replaceChildren(node); window.scrollTo(0, 0); }

  /* ---------- formatting and messages ---------- */
  function fmtDate(iso) {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }
  function isClosed(drive) { return new Date(drive.deadline).getTime() < Date.now(); }
  function badge(status) { return h('span', { class: 'badge status-' + status }, STATUS_LABEL[status] || status); }

  function errText(err) {
    if (!err) return 'Something went wrong';
    if (err.details && err.details.reasons) return err.message + ': ' + err.details.reasons.join('; ');
    if (Array.isArray(err.details) && err.details.length) {
      return err.details.slice(0, 3).map(function (d) { return (d.field ? d.field + ': ' : '') + d.message; }).join('; ');
    }
    return err.message || 'Something went wrong';
  }
  function toast(message, kind) {
    var box = document.getElementById('toasts');
    var t = h('div', { class: 'toast ' + (kind || 'info') }, message);
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 5500);
  }
  function fail(err) { toast(errText(err), 'error'); }

  /* ---------- header ---------- */
  function renderHeader() {
    var nav = document.getElementById('nav');
    var userbox = document.getElementById('userbox');
    nav.replaceChildren();
    userbox.replaceChildren();
    if (!state.user) return;

    var links = state.user.role === 'student'
      ? [['#/drives', 'Drives'], ['#/applications', 'My applications'], ['#/profile', 'My profile']]
      : [['#/drives', 'Drives'], ['#/new-drive', 'Post a drive']];
    var current = location.hash || '#/drives';
    links.forEach(function (l) {
      nav.appendChild(h('a', { href: l[0], class: current.indexOf(l[0]) === 0 ? 'active' : '' }, l[1]));
    });

    userbox.appendChild(h('span', { class: 'who' }, state.user.name, ' ', h('small', {}, state.user.role)));
    userbox.appendChild(h('button', { class: 'ghost', type: 'button', onclick: logout }, 'Log out'));
  }

  function logout() {
    api.clearToken();
    state.user = null;
    state.page = 1;
    location.hash = '#/login';
    route();
  }

  /* ---------- login / register ---------- */
  function authView(initialMode) {
    var mode = initialMode || 'login';
    var wrap = h('div', { class: 'card auth' });

    function render() {
      var tabs = h('div', { class: 'tabs' },
        h('button', { type: 'button', class: mode === 'login' ? 'active' : '', onclick: function () { mode = 'login'; render(); } }, 'Log in'),
        h('button', { type: 'button', class: mode === 'register' ? 'active' : '', onclick: function () { mode = 'register'; render(); } }, 'Create account'));
      wrap.replaceChildren(h('h1', {}, 'Campus placements, organised.'), tabs, mode === 'login' ? loginForm() : registerForm());
    }

    function loginForm() {
      var email = h('input', { type: 'email', required: true, autocomplete: 'email', placeholder: 'you@college.edu' });
      var password = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
      var submit = h('button', { type: 'submit', class: 'primary' }, 'Log in');
      return h('form', {
        onsubmit: function (e) {
          e.preventDefault();
          submit.disabled = true;
          api.post('/auth/login', { email: email.value, password: password.value })
            .then(startSession).catch(function (err) { submit.disabled = false; fail(err); });
        }
      }, field('Email', email), field('Password', password), submit);
    }

    function registerForm() {
      var name = h('input', { type: 'text', required: true, maxLength: 100, autocomplete: 'name' });
      var email = h('input', { type: 'email', required: true, autocomplete: 'email' });
      var password = h('input', { type: 'password', required: true, minLength: 8, maxLength: 72, autocomplete: 'new-password' });
      var invite = h('input', { type: 'text', placeholder: 'Invite code from your placement cell' });
      var inviteField = field('Coordinator invite code', invite);
      inviteField.hidden = true;
      var isCoordinator = h('input', {
        type: 'checkbox',
        onchange: function (e) { inviteField.hidden = !e.target.checked; }
      });
      var submit = h('button', { type: 'submit', class: 'primary' }, 'Create account');

      return h('form', {
        onsubmit: function (e) {
          e.preventDefault();
          submit.disabled = true;
          var body = { name: name.value, email: email.value, password: password.value };
          if (isCoordinator.checked) { body.role = 'coordinator'; body.inviteCode = invite.value; }
          api.post('/auth/register', body)
            .then(function () { return api.post('/auth/login', { email: email.value, password: password.value }); })
            .then(startSession)
            .catch(function (err) { submit.disabled = false; fail(err); });
        }
      }, field('Full name', name), field('Email', email), field('Password (min 8 characters)', password),
      h('label', { class: 'check' }, isCoordinator, ' I am a placement coordinator'), inviteField, submit);
    }

    render();
    return wrap;
  }

  function startSession(result) {
    api.setToken(result.token);
    state.user = result.user;
    location.hash = '#/drives';
    route();
  }

  function field(label, input, hint) {
    return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
  }

  /* ---------- drives list (both roles) ---------- */
  function drivesView() {
    var isStudent = state.user.role === 'student';
    var query = {
      q: state.filters.q, branch: state.filters.branch, minPackage: state.filters.minPackage,
      openOnly: state.filters.openOnly, page: state.page, limit: 6
    };
    return Promise.all([
      api.get('/drives' + api.qs(query)),
      isStudent ? api.get('/applications/me') : Promise.resolve(null)
    ]).then(function (res) {
      var data = res[0];
      var applied = {};
      if (res[1]) res[1].items.forEach(function (a) { applied[a.driveId] = a.status; });

      var q = h('input', { type: 'search', placeholder: 'Search role or company', value: state.filters.q });
      var branch = h('input', { type: 'text', placeholder: 'Branch, e.g. CSE', value: state.filters.branch });
      var minPackage = h('input', { type: 'number', min: '0', step: '0.5', placeholder: 'Min package (LPA)', value: state.filters.minPackage });
      var openOnly = h('input', { type: 'checkbox', checked: state.filters.openOnly });

      var filters = h('form', {
        class: 'filters card',
        onsubmit: function (e) {
          e.preventDefault();
          state.filters = { q: q.value.trim(), branch: branch.value.trim(), minPackage: minPackage.value, openOnly: openOnly.checked };
          state.page = 1;
          route();
        }
      }, q, branch, minPackage, h('label', { class: 'check' }, openOnly, ' Open only'),
      h('button', { type: 'submit', class: 'primary' }, 'Search'),
      h('button', {
        type: 'button', class: 'ghost',
        onclick: function () { state.filters = { q: '', branch: '', minPackage: '', openOnly: false }; state.page = 1; route(); }
      }, 'Clear'));

      var list = data.items.length === 0
        ? h('div', { class: 'empty card' }, 'No drives match your search.')
        : h('div', { class: 'grid' }, data.items.map(function (d) { return driveCard(d, isStudent, applied); }));

      var pager = data.totalPages > 1 ? h('div', { class: 'pager' },
        h('button', { type: 'button', disabled: state.page <= 1, onclick: function () { state.page -= 1; route(); } }, '← Previous'),
        h('span', {}, 'Page ' + data.page + ' of ' + data.totalPages + ' · ' + data.total + ' drives'),
        h('button', { type: 'button', disabled: state.page >= data.totalPages, onclick: function () { state.page += 1; route(); } }, 'Next →')) : null;

      return h('div', {}, h('h2', {}, isStudent ? 'Placement drives' : 'All drives'), filters, list, pager);
    });
  }

  function driveCard(d, isStudent, applied) {
    var closed = isClosed(d);
    var note = h('div', { class: 'reasons', hidden: true });
    var action;

    if (!isStudent) {
      action = h('a', { class: 'btn primary', href: '#/drive/' + d.id }, 'Manage');
    } else if (applied[d.id]) {
      action = h('span', {}, 'Your application: ', badge(applied[d.id]));
    } else if (closed) {
      action = h('button', { type: 'button', disabled: true }, 'Closed');
    } else {
      var btn = h('button', { type: 'button', class: 'primary' }, 'Apply');
      btn.addEventListener('click', function () {
        btn.disabled = true;
        note.hidden = true;
        api.post('/drives/' + d.id + '/apply').then(function () {
          toast('Application submitted for ' + d.title, 'success');
          btn.replaceWith(h('span', {}, 'Your application: ', badge('applied')));
        }).catch(function (err) {
          btn.disabled = false;
          if (err.details && err.details.reasons) {
            note.replaceChildren(h('strong', {}, 'You cannot apply yet:'), h('ul', {}, err.details.reasons.map(function (r) { return h('li', {}, r); })));
            note.hidden = false;
          } else fail(err);
        });
      });
      action = btn;
    }

    return h('article', { class: 'card drive' },
      h('div', { class: 'drive-head' }, h('h3', {}, d.title), closed ? h('span', { class: 'badge closed' }, 'Closed') : h('span', { class: 'badge open' }, 'Open')),
      h('p', { class: 'company' }, d.companyName),
      h('dl', { class: 'facts' },
        h('div', {}, h('dt', {}, 'Package'), h('dd', {}, d.packageLpa + ' LPA')),
        h('div', {}, h('dt', {}, 'Min CGPA'), h('dd', {}, String(d.minCgpa))),
        h('div', {}, h('dt', {}, 'Branches'), h('dd', {}, d.allowedBranches.length ? d.allowedBranches.join(', ') : 'All')),
        h('div', {}, h('dt', {}, 'Deadline'), h('dd', {}, fmtDate(d.deadline)))),
      h('div', { class: 'card-actions' }, action),
      note);
  }

  /* ---------- student: my applications ---------- */
  function applicationsView() {
    return api.get('/applications/me').then(function (res) {
      if (res.items.length === 0) {
        return h('div', {}, h('h2', {}, 'My applications'), h('div', { class: 'empty card' }, 'You have not applied to any drive yet. ', h('a', { href: '#/drives' }, 'Browse drives')));
      }
      var rows = res.items.map(function (a) {
        return h('tr', {}, h('td', {}, a.driveTitle), h('td', {}, a.companyName), h('td', {}, badge(a.status)), h('td', {}, fmtDate(a.createdAt)));
      });
      return h('div', {}, h('h2', {}, 'My applications'),
        h('div', { class: 'card table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Role'), h('th', {}, 'Company'), h('th', {}, 'Status'), h('th', {}, 'Applied on'))),
          h('tbody', {}, rows))));
    });
  }

  /* ---------- student: profile ---------- */
  function profileView() {
    return api.get('/students/me').then(function (r) { return r.profile; }, function (err) {
      if (err.status === 404) return null;
      throw err;
    }).then(function (profile) {
      var cgpa = h('input', { type: 'number', min: '0', max: '10', step: '0.01', required: true, value: profile ? String(profile.cgpa) : '' });
      var branch = h('input', { type: 'text', required: true, minLength: 2, maxLength: 50, placeholder: 'e.g. CSE', value: profile ? profile.branch : '' });
      var year = h('input', { type: 'number', min: '2000', max: '2100', required: true, placeholder: '2027', value: profile ? String(profile.gradYear) : '' });
      var submit = h('button', { type: 'submit', class: 'primary' }, 'Save profile');

      var form = h('form', {
        class: 'card narrow',
        onsubmit: function (e) {
          e.preventDefault();
          submit.disabled = true;
          api.put('/students/me', { cgpa: Number(cgpa.value), branch: branch.value.trim(), gradYear: Number(year.value) })
            .then(function () { toast('Profile saved', 'success'); })
            .catch(fail)
            .then(function () { submit.disabled = false; });
        }
      }, field('CGPA', cgpa, 'Out of 10'), field('Branch', branch), field('Graduation year', year), submit);

      return h('div', {}, h('h2', {}, 'My profile'),
        profile ? null : h('p', { class: 'notice' }, 'Complete your profile to be able to apply. The eligibility check uses your CGPA and branch.'), form);
    });
  }

  /* ---------- coordinator: post a drive ---------- */
  function newDriveView() {
    return api.get('/companies').then(function (res) {
      var companies = res.items;
      var select = h('select', { required: true });
      function fillSelect(selectedId) {
        select.replaceChildren(h('option', { value: '' }, companies.length ? 'Choose a company' : 'Add a company first'));
        companies.forEach(function (c) { select.appendChild(h('option', { value: c.id }, c.name)); });
        if (selectedId) select.value = selectedId;
      }
      fillSelect();

      var cName = h('input', { type: 'text', maxLength: 100, placeholder: 'Company name' });
      var cSite = h('input', { type: 'url', placeholder: 'https://company.com (optional)' });
      var addBtn = h('button', { type: 'button' }, 'Add company');
      addBtn.addEventListener('click', function () {
        if (!cName.value.trim()) { toast('Enter the company name', 'error'); return; }
        var body = { name: cName.value.trim() };
        if (cSite.value.trim()) body.website = cSite.value.trim();
        addBtn.disabled = true;
        api.post('/companies', body).then(function (r) {
          companies.push(r.company);
          companies.sort(function (a, b) { return a.name.localeCompare(b.name); });
          fillSelect(r.company.id);
          cName.value = ''; cSite.value = '';
          toast('Company added', 'success');
        }).catch(fail).then(function () { addBtn.disabled = false; });
      });

      var title = h('input', { type: 'text', required: true, maxLength: 150, placeholder: 'e.g. Backend Engineer' });
      var pkg = h('input', { type: 'number', required: true, min: '0.1', step: '0.1', placeholder: '12' });
      var minCgpa = h('input', { type: 'number', min: '0', max: '10', step: '0.01', value: '0' });
      var branches = h('input', { type: 'text', placeholder: 'CSE, IT (leave empty for all branches)' });
      var deadline = h('input', { type: 'datetime-local', required: true });
      var submit = h('button', { type: 'submit', class: 'primary' }, 'Post drive');

      var driveForm = h('form', {
        class: 'card narrow',
        onsubmit: function (e) {
          e.preventDefault();
          submit.disabled = true;
          api.post('/drives', {
            companyId: select.value,
            title: title.value.trim(),
            packageLpa: Number(pkg.value),
            minCgpa: Number(minCgpa.value || 0),
            allowedBranches: branches.value.split(',').map(function (b) { return b.trim(); }).filter(Boolean),
            deadline: new Date(deadline.value).toISOString()
          }).then(function (r) {
            toast('Drive posted', 'success');
            location.hash = '#/drive/' + r.drive.id;
          }).catch(function (err) { submit.disabled = false; fail(err); });
        }
      }, h('h3', {}, 'Drive details'), field('Company', select), field('Role / title', title), field('Package (LPA)', pkg),
      field('Minimum CGPA', minCgpa), field('Allowed branches', branches, 'Comma separated'), field('Application deadline', deadline), submit);

      var companyBox = h('div', { class: 'card narrow' }, h('h3', {}, 'Add a company'), field('Name', cName), field('Website', cSite), addBtn);
      return h('div', {}, h('h2', {}, 'Post a drive'), h('div', { class: 'two-col' }, driveForm, companyBox));
    });
  }

  /* ---------- coordinator: one drive ---------- */
  function driveDetailView(id) {
    return Promise.all([
      api.get('/drives/' + id), api.get('/drives/' + id + '/stats'), api.get('/drives/' + id + '/applications')
    ]).then(function (res) {
      var d = res[0].drive, stats = res[1].stats, apps = res[2].items;

      var chips = STATUS_ORDER.map(function (s) {
        return h('div', { class: 'stat' }, h('strong', {}, String(stats.byStatus[s])), h('span', {}, STATUS_LABEL[s]));
      });
      chips.unshift(h('div', { class: 'stat total' }, h('strong', {}, String(stats.total)), h('span', {}, 'Applicants')));
      chips.push(h('div', { class: 'stat rate' }, h('strong', {}, (stats.selectionRate * 100).toFixed(1) + '%'), h('span', {}, 'Selection rate')));

      function changeStatus(app, next, btns) {
        btns.forEach(function (b) { b.disabled = true; });
        api.patch('/applications/' + app.id + '/status', { status: next })
          .then(function () { toast(app.studentName + ' → ' + STATUS_LABEL[next], 'success'); route(); })
          .catch(function (err) { btns.forEach(function (b) { b.disabled = false; }); fail(err); });
      }

      var rows = apps.map(function (a) {
        var btns = NEXT[a.status].map(function (next) {
          return h('button', { type: 'button', class: next === 'rejected' ? 'danger small' : 'small', onclick: function () { changeStatus(a, next, btns); } }, ACTION[next]);
        });
        return h('tr', {},
          h('td', {}, h('strong', {}, a.studentName), h('br'), h('small', {}, a.studentEmail)),
          h('td', {}, a.cgpa === null ? '–' : String(a.cgpa)),
          h('td', {}, a.branch || '–'),
          h('td', {}, badge(a.status)),
          h('td', { class: 'row-actions' }, btns.length ? btns : h('small', {}, 'Final')));
      });

      var table = apps.length === 0
        ? h('div', { class: 'empty card' }, 'No applications yet.')
        : h('div', { class: 'card table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'CGPA'), h('th', {}, 'Branch'), h('th', {}, 'Status'), h('th', {}, 'Actions'))),
          h('tbody', {}, rows)));

      return h('div', {},
        h('a', { href: '#/drives', class: 'back' }, '← All drives'),
        h('h2', {}, d.title, ' ', h('small', {}, 'at ' + d.companyName)),
        h('p', { class: 'meta' }, d.packageLpa + ' LPA · Min CGPA ' + d.minCgpa + ' · ' + (d.allowedBranches.length ? d.allowedBranches.join(', ') : 'All branches') + ' · Deadline ' + fmtDate(d.deadline) + (isClosed(d) ? ' (closed)' : '')),
        h('div', { class: 'stats' }, chips),
        h('h3', {}, 'Applicants'), table);
    });
  }

  /* ---------- router ---------- */
  function route() {
    var hash = (location.hash || '').replace(/^#/, '');
    var ready = state.user ? Promise.resolve() : (api.getToken()
      ? api.get('/me').then(function (r) { state.user = r.user; }, function () { api.clearToken(); })
      : Promise.resolve());

    return ready.then(function () {
      renderHeader();
      if (!state.user) { mount(authView('login')); return null; }

      var parts = hash.split('/');           // "/drive/abc" -> ["", "drive", "abc"]
      var name = parts[1] || 'drives';
      var isStudent = state.user.role === 'student';
      var view;

      if (name === 'drives' || name === 'login') view = drivesView;
      else if (name === 'applications' && isStudent) view = applicationsView;
      else if (name === 'profile' && isStudent) view = profileView;
      else if (name === 'new-drive' && !isStudent) view = newDriveView;
      else if (name === 'drive' && !isStudent && parts[2]) view = function () { return driveDetailView(parts[2]); };
      else { location.hash = '#/drives'; return null; }

      appEl.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
      return view().then(mount, function (err) {
        mount(h('div', { class: 'card empty' }, h('p', {}, errText(err)), h('a', { href: '#/drives' }, 'Back to drives')));
      });
    });
  }

  api.onUnauthorized = function () {
    api.clearToken();
    state.user = null;
    toast('Your session has expired. Please log in again.', 'error');
    route();
  };
  window.addEventListener('hashchange', route);
  route();
})();
