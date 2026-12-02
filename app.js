"use strict";

const { people, statuses, priorities } = TMS;
const app = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const toast = document.querySelector("#toast");
let state = TMS.load();
const { projects } = state;
let actor = "danial";
let project = "TMS";
let page = "board";
let tab = "board";
let query = "";
let mine = false;
let toastTimer;
const sessionKey = "tms-prototype-session";
let signedIn = false;
try { signedIn = sessionStorage.getItem(sessionKey) === "active"; }
catch { /* Some browsers restrict storage for local files. */ }
TMS.reminders(state);

const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const option = (value, label, current) => `<option value="${html(value)}" ${value === current ? "selected" : ""}>${html(label)}</option>`;
const button = (label, action, value = "", css = "") => `<button type="button" class="${css}" data-action="${action}" data-value="${html(value)}">${label}</button>`;
const empty = message => `<div class="empty">${message}</div>`;
const avatar = id => id ? `<span class="avatar ${people[id].color}" title="${people[id].name}">${people[id].initials}</span>` : `<span class="avatar neutral" title="QA queue">QA</span>`;
const selectedProject = () => projects.find(p => p.id === project);
const readable = () => projects.filter(p => TMS.can(state, actor, "view", p.id));
const dateText = value => value ? new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(value)) : "—";
const personName = id => people[id]?.name || "QA queue";
const links = [["board", "▦", "Project board"], ["assignments", "✓", "My assignments"], ["qa", "◇", "QA queue"], ["inbox", "♧", "Notifications"], ["review", "☷", "Review guide"]];
const adminLinks = [["access", "♙", "Roles & access"], ["settings", "⚙", "Configuration"], ["audit", "▤", "Audit trail"]];

function notify(message, error = false) {
  toast.textContent = message;
  toast.className = error ? "visible error" : "visible";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.className = "", 5200);
}
function nav([id, icon, label], count = 0) {
  return button(`<span class="nav-icon" aria-hidden="true">${icon}</span>${label}${count ? `<span class="nav-count">${count}</span>` : ""}`, "page", id, "nav " + (page === id ? "active" : ""));
}
function heading(title, description, actions = "") {
  return `<div class="heading"><div><h1>${title}</h1><p>${description}</p></div>${actions}</div>`;
}
function renderLogin() {
  document.title = "Sign in · TMS";
  app.className = "login-layout";
  app.innerHTML = `
    <aside class="login-art" aria-hidden="true">
      <div class="login-art-content">
        <div class="login-board">
          <div class="login-board-top"><span class="brand-mark">✓</span><div><strong>Project 1</strong><small>Project board</small></div></div>
          <div class="login-board-lanes">
            <div><span><i></i>To do</span><b>Define project scope</b><b>Plan mobile inbox</b></div>
            <div><span><i></i>In progress</span><b>Build task filters</b></div>
            <div><span><i></i>In QA</span><b>Verify task closure</b></div>
          </div>
        </div>
      </div>
    </aside>
    <main class="login-main">
      <section class="login-card" aria-labelledby="login-heading">
        <div class="login-wordmark"><span aria-hidden="true">P</span> Penril Datability</div>
        <h1 id="login-heading">Sign in to TMS</h1>
        <p class="login-intro">Enter your work email and use a passkey to continue to the Tasks Management System.</p>
        <form data-form="login">
          <label for="login-email">Work email</label>
          <div class="login-email-field">
            <input id="login-email" type="email" name="email" autocomplete="email" autocapitalize="none" enterkeyhint="go" placeholder="you@example.com" maxlength="254" required>
            <button type="submit" class="login-primary" aria-label="Sign in with passkey"><span class="passkey-icon" aria-hidden="true"></span> Passkey</button>
          </div>
        </form>
        <p class="login-note">Prototype preview. Use a sample email to try the simulated passkey prompt.</p>
      </section>
    </main>`;
}
function render() {
  if (!signedIn) { renderLogin(); return; }
  document.title = "TMS · Project workspace";
  app.className = "";
  const unread = state.outbox.filter(n => n.recipient === actor && !n.read).length;
  const admin = people[actor].role === "Admin";
  let view;
  if (["access", "settings", "audit"].includes(page) && !admin) {
    view = heading("403 · Access denied", "This screen requires the system Admin role.");
  } else {
    view = ({ board, assignments, qa, inbox, review, access, settings, audit })[page]();
  }
  app.innerHTML = `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark" aria-hidden="true">✓</span><div><strong>TMS</strong><small>Task workspace</small></div></div>
      <div class="sidebar-content"><span class="caption">WORKSPACE</span>
        <nav aria-label="Workspace">${links.map(link => nav(link, link[0] === "inbox" ? unread : 0)).join("")}</nav>
        <span class="caption">PROJECTS</span><nav aria-label="Projects">${readable().map(p => button(`<span class="project-icon ${p.color}" aria-hidden="true">${html(p.id.slice(0, 1))}</span>${html(p.name)}`, "project", p.id, "nav " + (page === "board" && project === p.id ? "project-active" : ""))).join("") || '<small class="muted">No project access</small>'}</nav>
        ${admin ? `<span class="caption">ADMINISTRATION</span><nav aria-label="Administration">${adminLinks.map(link => nav(link)).join("")}</nav>` : ""}
      </div>
      <div class="sidebar-footer"><span class="live-dot"></span> Local prototype</div>
    </aside>
    <div class="workspace">
      <header class="topbar"><div class="crumb"><span>Workspace</span><span>/</span><strong>${html([...links, ...adminLinks].find(link => link[0] === page)?.[2])}</strong></div>
        <div class="identity"><label for="actor">Preview as</label><select id="actor">${Object.entries(people).map(([id, p]) => option(id, p.name + (p.role === "Admin" ? " · Admin" : ""), actor)).join("")}</select>${avatar(actor)}${button("Sign out", "sign-out")}</div>
      </header>
      <main>${view}</main>
    </div>`;
}
function badge(label, tone = "") {
  return `<span class="badge ${tone}">${html(label)}</span>`;
}
function card(task) {
  const child = TMS.childOf(state, task);
  const remaining = TMS.daysUntil(task.due, state.date);
  return button(`<span class="card-top"><span class="task-id">${task.id}</span>${badge(task.priority, task.priority.toLowerCase())}</span>
    <strong class="task-title">${html(task.title)}</strong>
    ${child ? `<span class="qa-tag">◇ ${child.outcome === "Pending" ? "Needs testing" : "QA " + child.outcome.toLowerCase()}</span>` : ""}
    <span class="card-footer"><span class="${task.status !== "Done" && remaining < 0 ? "overdue" : ""}">${dateText(task.due)}${task.status !== "Done" && remaining < 0 ? " · Overdue" : ""}</span>${avatar(task.assignee)}</span>`, "task", task.id, "task-card");
}
function board() {
  const p = selectedProject();
  const preview = button("Try 403 preview", "preview-denial");
  if (!TMS.can(state, actor, "view", project)) return heading("403 · Access denied", "Choose a project granted to this demo identity.", preview);
  const tasks = state.tasks.filter(t => t.project === project && !t.parent);
  const filtered = tasks.filter(t => (!mine || t.assignee === actor) && (t.title + " " + t.id + " " + personName(t.assignee)).toLowerCase().includes(query.toLowerCase()));
  const add = TMS.can(state, actor, "create", project) ? button("+ New task", "new", "", "primary") : "";
  return `<div class="project-label"><span class="project-icon ${p.color}">${p.id[0]}</span>${html(p.customer)} <span class="muted">/</span> ${html(p.id)} ${badge(TMS.roleFor(state, actor, p.id))}</div>
    ${heading(html(p.name), "Track work from assignment through QA and closure.", `<div class="inline board-actions">${button("My assignments", "page", "assignments")}${preview}${add}</div>`)}
    <div class="metrics">
      ${[["Total tasks", tasks.length, "▦", "violet"], ["In progress", tasks.filter(t => t.status === "In progress").length, "◷", "blue"], ["QA pending", state.tasks.filter(t => t.project === project && t.outcome === "Pending").length, "◇", "amber"], ["Done", tasks.filter(t => t.status === "Done").length, "✓", "green"]].map(([label, number, icon, tone]) => `<div class="metric"><span class="metric-icon ${tone}" aria-hidden="true">${icon}</span><div><span>${label}</span><strong>${number}</strong></div></div>`).join("")}
    </div>
    <div class="toolbar"><div class="tabs" aria-label="Task view">${button("Board", "tab", "board", tab === "board" ? "selected" : "")}${button("List", "tab", "list", tab === "list" ? "selected" : "")}</div>
      <div class="filters"><label class="search"><span aria-hidden="true">⌕</span><input id="query" aria-label="Search tasks" placeholder="Search tasks…" value="${html(query)}"></label>
      <label class="check filter"><input id="mine" type="checkbox" ${mine ? "checked" : ""}> My tasks</label></div>
    </div><div id="task-results">${taskResults(filtered)}</div>`;
}
function taskResults(tasks) {
  if (tab === "list") {
    return table(["Task", "Status", "Priority", "Assignee", "Due"], tasks.map(t => [button(`${t.id} · ${html(t.title)}`, "task", t.id, "link"), badge(t.status), badge(t.priority, t.priority.toLowerCase()), html(personName(t.assignee)), dateText(t.due)]));
  }
  return `<div class="board">${statuses.map((status, index) => {
    const items = tasks.filter(t => t.status === status);
    return `<section class="lane"><header><span class="status-dot status-${index}"></span><h2>${status}</h2><span class="lane-count">${items.length}</span></header>
      ${items.map(card).join("") || empty("No tasks")}</section>`;
  }).join("")}</div>`;
}
function table(columns, rows) {
  if (!rows.length) return empty("No records to show.");
  return `<div class="table-wrap"><table><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function assignments() {
  const groups = readable().map(p => ({
    project: p,
    tasks: state.tasks.filter(t => t.project === p.id && t.assignee === actor)
      .sort((a, b) => (a.status === "Done") - (b.status === "Done") || a.due.localeCompare(b.due))
  })).filter(group => group.tasks.length);
  return heading("My assignments", "Tasks assigned to you across all clients and projects you can access.") +
    (groups.length ? groups.map(({ project: p, tasks }) => `<section class="panel assignment-group">
      <div class="assignment-heading"><div><p>${html(p.customer)} · ${html(p.id)}</p><h2>${html(p.name)}</h2></div>${button("Open project board", "project", p.id)}</div>
      ${table(["Task", "Status", "Due"], tasks.map(t => [
        button(`${html(t.id)} · ${html(t.title)}`, "task", t.id, "link"), badge(t.status), dateText(t.due)
      ]))}
    </section>`).join("") : empty("You have no assignments in your accessible projects."));
}
function qa() {
  const tasks = state.tasks.filter(t => t.parent && TMS.can(state, actor, "view", t.project));
  return heading("QA queue", "Review linked testing tasks across your projects.") +
    table(["QA subtask", "Parent", "Assigned to", "Outcome", "Due"], tasks.map(t => [
      button(`${t.id} · ${html(t.title)}`, "task", t.id, "link"), button(t.parent, "task", t.parent, "link"), html(personName(t.assignee)), badge(t.outcome, t.outcome === "Fail" ? "high" : t.outcome === "Pass" ? "green" : "amber"), dateText(t.due)
    ]));
}
function inbox() {
  const items = state.outbox.filter(n => n.recipient === actor);
  const controls = `<div class="inline">${button("Run due-date check", "reminders")}${button("Advance 1 day", "advance")}</div>`;
  return heading("Notifications", "Preview assignment, project updates and deadline reminders.", controls) +
    `<div class="callout">Simulation date <strong>${html(state.date)}</strong>. Delivery is recorded locally as email and push events.</div>` +
    table(["Event", "Task", "Delivery", "Date", "Read"], items.map(n => [
      `<strong>${html(n.wording)}</strong><div class="muted">${html(n.detail)}</div>`, button(n.task, "task", n.task, "link"),
      html(n.channels.join(" + ") + " · " + n.mode), html(n.date), n.read ? "Read" : button("Mark read", "read", n.id)
    ]));
}
function review() {
  return heading("Review guide", "Walk through the proposed screens and workflows before API development.") + `
    <div class="review-grid">
      <section class="panel"><h2>Tasks & QA</h2><p>As ${html(personName("danial"))}, create or edit a task, set an assignee and due date, and enable Needs testing. Open TMS-105 and try changing its status to Done.</p><p>Switch to ${html(personName("sara"))} to fail the linked QA item. Confirm the parent reopens, then record a pass and switch back to close the parent.</p>${button("Open QA queue", "page", "qa")}</section>
      <section class="panel"><h2>Role and scope</h2><p>Open My assignments as ${html(personName("danial"))} to find work across clients. Switch to ${html(personName("gabby"))} and compare Project 4 as PM with Project 5 as Viewer. Try opening the Project 3 demo task as ${html(personName("danial"))}, then check the 403 entry as ${html(personName("admin"))}.</p>${button("Try scoped task link", "task", "OPS-110")}</section>
      <section class="panel"><h2>Notifications</h2><p>Reassign a task, then switch to the recipient. Edit a task and compare the project member inbox with the editor’s inbox. Advance the simulation date to see overdue reminders repeat until closure.</p>${button("Open notifications", "page", "inbox")}</section>
      <section class="panel"><h2>Administration</h2><p>As ${html(personName("admin"))}, change project QA routing, the closure rule and notification policies. Review role permissions, project or customer grants, and the audit trail. As ${html(personName("aina"))} or ${html(personName("admin"))}, delete a task and check the audit entry.</p>${button("Open configuration", "page", "settings")}</section>
    </div>
    <section class="panel notes"><h2>Decisions to confirm</h2><p>The board uses To do, In progress, In QA and Done. QA outcomes update the linked item and a failure reopens the parent. A pass lets an editor close the parent. One QA subtask is retained per parent and can be reopened for retesting. Clearing Needs testing keeps the existing QA history and closure requirement.</p><p>Confirm the starter role permissions, QA retest behavior, notification recipients and digest timing. Native React Native screens, sign-in and backend services remain separate implementation work.</p></section>`;
}
function access() {
  const grantOptions = [...new Set(projects.map(p => p.customer))].map(customer => ["customer:" + customer, customer + " · all projects"]).concat(projects.map(p => [p.id, p.id + " · " + p.name]));
  const teamRoles = ["PM", "Member", "QA", "Viewer"];
  const roleCards = Object.entries(people).map(([id, person]) => {
    const memberships = projects.map(p => [p, TMS.roleFor(state, id, p.id)]).filter(([, role]) => role);
    return `<article class="role-card">
      <header>${avatar(id)}<div><h3>${html(person.name)}</h3>${person.role === "Admin" ? '<span class="muted">System admin</span>' : ""}</div></header>
      ${memberships.length ? `<ul aria-label="Project roles">${memberships.map(([p, role]) => `<li>${html(p.name)} · ${html(role)}</li>`).join("")}</ul>` : '<p>No projects granted</p>'}
    </article>`;
  });
  return heading("Roles & access", "A role determines what someone can do. A grant determines where they can do it.") + `
    <section class="panel" aria-labelledby="role-overview">
      <h2 id="role-overview">Who does what?</h2>
      <p>A person can have a different role on each project. Use the project teams below to assign roles.</p>
      <div class="role-cards">${roleCards.join("")}</div>
    </section>
    <section class="panel">
      <h2>Clients and projects</h2>
      <div class="form-grid client-setup">
        <form data-form="new-client"><label>Client name<input name="name" required maxlength="80"></label><button>Add client</button></form>
        <form data-form="new-project"><label>Client<select name="customer">${state.clients.map(name => option(name, name)).join("")}</select></label>
          <label>Project name<input name="name" required maxlength="80"></label><label>Project code<input name="code" required pattern="[A-Za-z0-9]{2,12}" maxlength="12"></label><button>Add project</button></form>
      </div>
    </section>
    <section class="panel">
      <h2>Project teams</h2>
      <p>Project roles take precedence over roles inherited from existing grants.</p>
      ${projects.map(p => `<details class="project-team"><summary>${html(p.customer)} · ${html(p.name)} (${html(p.id)})</summary>
        <form data-form="project-team" data-project="${html(p.id)}">
          ${table(["Team member", "Project role"], Object.entries(people).map(([id, person]) => {
            const selected = state.projectRoles[p.id]?.[id] || "";
            const inherited = TMS.roleFor(state, id, p.id);
            return [html(person.name), `<select name="${id}" aria-label="${html(person.name + " role for " + p.name)}">
              ${option("", !selected && inherited ? "Default · " + inherited : "Use existing grant (if any)", selected)}
              ${option("none", "No project access", selected)}
              ${teamRoles.map(role => option(role, role, selected)).join("")}</select>`];
          }))}<button class="primary">Save team</button>
        </form></details>`).join("")}
    </section>
    <form class="panel" data-form="permissions"><h2>Task permissions</h2><p>Project members can view tasks. Only QA can record outcomes. Only Admin can configure the system.</p>
    ${table(["Role", "Create", "Edit", "Delete"], Object.entries(state.permissions).map(([role, actions]) => [role, ...["create", "edit", "delete"].map(action => `<label class="check"><input type="checkbox" aria-label="${role} ${action}" name="${role}" value="${action}" ${actions.includes(action) ? "checked" : ""}></label>`)]))}
    <button class="primary">Save permissions</button></form>
    <form class="panel" data-form="grants"><h2>Existing scope grants</h2><p>These grants apply where no project role has been set.</p>${table(["Identity", "Scope grants"], Object.entries(people).map(([id, person]) => [
      html(person.name), `<div class="grant-options">${grantOptions.map(([value, label]) => `<label class="check"><input type="checkbox" name="${id}" value="${html(value)}" ${state.grants[id].includes(value) ? "checked" : ""}> ${html(label)}</label>`).join("")}</div>`
    ]))}<button class="primary">Save grants</button></form>`;
}
function settings() {
  return heading("Configuration", "Adjust project QA rules and notification delivery.") + `
    <form class="panel" data-form="project-settings"><h2>Project QA settings</h2>
    ${table(["Project", "Require QA pass before closure", "Route new QA subtasks to"], projects.map(p => [
      html(p.name), `<input type="checkbox" name="${p.id}-gate" aria-label="${p.id} closure rule" ${state.settings[p.id].gate ? "checked" : ""}>`,
      `<select name="${p.id}-qa" aria-label="${p.id} QA routing">${option("", "Project QA queue", state.settings[p.id].qa)}${Object.keys(people).filter(id => TMS.can(state, id, "qa", p.id)).map(id => option(id, people[id].name, state.settings[p.id].qa)).join("")}</select>`
    ]))}<button class="primary">Save QA settings</button></form>
    <form class="panel" data-form="rules"><h2>Notification rules</h2><div class="rules">${Object.entries(state.rules).map(([id, r]) => `<fieldset><legend>${{ assignment: "Assignment", update: "Project updates", due: "Due dates" }[id]}</legend>
      <label>Recipients<select name="${id}-audience">${option("assignee", "Assignee", r.audience)}${option("project", "Project members", r.audience)}</select></label>
      <label>Message wording<input required name="${id}-wording" value="${html(r.wording)}"></label>
      <div class="inline"><label class="check"><input type="checkbox" name="${id}-email" ${r.email ? "checked" : ""}> Email</label><label class="check"><input type="checkbox" name="${id}-push" ${r.push ? "checked" : ""}> Push</label></div>
      ${id === "update" ? `<label class="check"><input type="checkbox" name="update-digest" ${r.digest ? "checked" : ""}> Mark project updates for digest</label>` : ""}
      ${id === "due" ? `<label>Warn days before due date<input type="number" required min="0" max="30" name="due-threshold" value="${r.threshold}"></label>` : ""}
    </fieldset>`).join("")}</div><button class="primary">Save notification rules</button></form>`;
}
function audit() {
  return heading("Audit trail", "Review changes, deletions and denied access attempts.") +
    table(["Time (MYT)", "Actor", "Action", "Target", "Result", "Details"], state.audit.map(entry => [
      html(new Intl.DateTimeFormat("en-MY", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(entry.at))),
      html(personName(entry.actor)), html(entry.action), html(entry.target), badge(entry.result, entry.result === "403" ? "high" : "green"), html(entry.detail)
    ]));
}

function modal(title, content) {
  dialog.innerHTML = `<header><h2 id="dialog-title">${title}</h2>${button("× <span class='sr-only'>Close dialog</span>", "close", "", "close")}</header><div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
}
function taskForm(task, status = "To do") {
  const p = task?.project || project;
  TMS.requireAccess(state, actor, task ? "edit" : "create", p, task?.id);
  modal(task ? "Edit " + task.id : "New task", `
    <form data-form="task" data-id="${task?.id || ""}" data-project="${p}">
      <p class="muted">${html(projects.find(item => item.id === p).name)}</p>
      <label>Title<input name="title" required maxlength="120" value="${html(task?.title)}" placeholder="What needs to be done?" autofocus></label>
      <label>Description<textarea name="description" rows="3" placeholder="Add context for the assignee">${html(task?.description)}</textarea></label>
      <div class="form-grid"><label>Assignee<select required name="assignee">${option("", "Choose assignee", "")}${Object.keys(people).filter(id => TMS.scoped(state, id, p)).map(id => option(id, personName(id), task?.assignee)).join("")}</select></label>
      <label>Due date<input type="date" name="due" required value="${html(task?.due)}"></label>
      <label>Status<select name="status">${statuses.map(label => option(label, label, task?.status || status)).join("")}</select></label>
      <label>Priority<select name="priority">${priorities.map(label => option(label, label, task?.priority || "Medium")).join("")}</select></label></div>
      <label class="check callout"><input type="checkbox" name="testing" ${task?.testing ? "checked" : ""}> <span><strong>Needs testing</strong><br>Creates one linked QA subtask.</span></label>
      <p class="form-error" role="alert" hidden></p><div class="dialog-actions">${button("Cancel", "close")}<button class="primary">${task ? "Save changes" : "Create task"}</button></div>
    </form>`);
}
function showTask(task) {
  TMS.requireAccess(state, actor, "view", task.project, task.id);
  const p = projects.find(item => item.id === task.project);
  const child = TMS.childOf(state, task);
  const edits = !task.parent && TMS.can(state, actor, "edit", task.project);
  const deletes = !task.parent && TMS.can(state, actor, "delete", task.project);
  const qaAllowed = task.parent && TMS.can(state, actor, "qa", task.project);
  modal(html(task.title), `
    <p class="task-context">${html(p.customer)} / ${html(p.name)}</p>
    <div class="inline">${badge(task.id)}${badge(task.status)}${badge(task.priority, task.priority.toLowerCase())}</div>
    <dl><div><dt>Assignee</dt><dd>${avatar(task.assignee)} ${html(personName(task.assignee))}</dd></div><div><dt>Due date</dt><dd>${html(task.due)}</dd></div></dl>
    ${task.description ? `<p class="description">${html(task.description)}</p>` : ""}
    ${child ? `<div class="callout"><strong>Linked QA subtask</strong><div>${button(html(child.id + " · " + child.outcome), "task", child.id, "link")} · ${html(personName(child.assignee))}</div>${state.settings[task.project].gate && child.outcome !== "Pass" ? "<small>Closing this task requires a QA pass.</small>" : ""}</div>` : ""}
    ${task.parent ? `<div class="callout"><strong>QA outcome · ${task.outcome}</strong><div>Parent ${button(task.parent, "task", task.parent, "link")}</div>${task.notes ? `<p class="description">${html(task.notes)}</p>` : ""}</div>` : ""}
    ${qaAllowed ? `<form data-form="qa" data-id="${task.id}"><label>Outcome<select name="outcome" required>${option("", "Choose outcome", "")}${option("Pass", "Pass")}${option("Fail", "Fail")}${option("Pending", "Request retest")}</select></label><label>Testing notes<textarea name="notes" rows="2">${html(task.notes)}</textarea></label><p class="form-error" role="alert" hidden></p><button class="primary">Record outcome</button></form>` : ""}
    <div class="dialog-actions">${deletes ? button("Delete task", "confirm-delete", task.id, "danger") : ""}${edits ? button("Edit task", "edit", task.id, "primary") : ""}</div>`);
}
function byId(id) { return state.tasks.find(t => t.id === id); }
function openTask(id) {
  const task = byId(id);
  if (task) showTask(task);
  else notify("This task is no longer available.", true);
}
function filterTasks() {
  const tasks = state.tasks.filter(t => t.project === project && !t.parent && (!mine || t.assignee === actor) &&
    (t.title + " " + t.id + " " + personName(t.assignee)).toLowerCase().includes(query.toLowerCase()));
  document.querySelector("#task-results").innerHTML = taskResults(tasks);
}
const actions = {
  "confirm-passkey"() {
    try { sessionStorage.setItem(sessionKey, "active"); }
    catch { /* Keep the demo session in memory when storage is unavailable. */ }
    signedIn = true;
    dialog.close();
    render();
    window.scrollTo(0, 0);
    const title = app.querySelector("main h1");
    if (title) { title.tabIndex = -1; title.focus(); }
  },
  "sign-out"() {
    try { sessionStorage.removeItem(sessionKey); }
    catch { /* The in-memory demo session is cleared below. */ }
    signedIn = false;
    actor = "danial";
    project = "TMS";
    page = "board";
    tab = "board";
    query = "";
    mine = false;
    toast.className = "";
    render();
    window.scrollTo(0, 0);
    document.querySelector("#login-email").focus();
  },
  page(value) {
    if (["access", "settings", "audit"].includes(value)) TMS.requireAccess(state, actor, "configure", "", value);
    page = value;
    render();
    window.scrollTo(0, 0);
  },
  project(value) {
    TMS.requireAccess(state, actor, "view", value);
    project = value; page = "board"; query = ""; mine = false;
    render();
  },
  tab(value) { tab = value; render(); },
  "preview-denial"() {
    const restricted = projects.find(p => !TMS.can(state, actor, "view", p.id));
    TMS.requireAccess(state, actor, "view", restricted?.id ?? "DEMO-RESTRICTED");
  },
  new() { taskForm(); },
  task: openTask,
  edit(value) { taskForm(byId(value)); },
  close() { dialog.close(); },
  "confirm-delete"(id) {
    modal("Delete " + id + "?", `<p>The task and its linked QA subtask will be removed. The deletion will appear in the audit trail.</p>
      <div class="dialog-actions">${button("Cancel", "task", id)}${button("Delete task", "delete", id, "danger")}</div>`);
  },
  delete(id) {
    TMS.removeTask(state, actor, byId(id));
    dialog.close(); render(); notify("Task deleted and audited.");
  },
  read(id) {
    const notice = state.outbox.find(n => n.id === id && n.recipient === actor);
    if (notice) { notice.read = true; TMS.save(state); render(); }
  },
  reminders() { TMS.reminders(state); render(); notify("Due-date check complete."); },
  advance() {
    state.date = TMS.plus(state.date, 1);
    TMS.reminders(state);
    render();
    notify("Simulation advanced one day.");
  }
};
document.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  try { actions[control.dataset.action](control.dataset.value); }
  catch (error) {
    if (error.message.startsWith("403")) modal("403 · Access denied", `<p>${html(error.message.split(" · ")[1])}</p><p class="muted">The denied request was recorded in the audit trail.</p>${button("Dismiss", "close")}`);
    else notify(error.message, true);
  }
});
app.addEventListener("input", event => {
  if (event.target.id === "query") { query = event.target.value; filterTasks(); }
});
app.addEventListener("change", event => {
  if (event.target.id === "mine") { mine = event.target.checked; filterTasks(); }
  if (event.target.id !== "actor") return;
  actor = event.target.value;
  if (["access", "settings", "audit"].includes(page) && people[actor].role !== "Admin") page = "board";
  if (!TMS.scoped(state, actor, project)) project = readable()[0]?.id || project;
  render();
  document.querySelector("#actor").focus();
});
document.addEventListener("submit", event => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const data = new FormData(form);
  try {
    if (type === "login") {
      const email = String(data.get("email")).trim();
      modal("Confirm passkey · Preview", `<p>Continue to the demo workspace as <strong class="login-address">${html(email)}</strong>.</p>
        <p class="login-note">This prompt simulates device verification.</p>
        <div class="dialog-actions">${button("Cancel", "close")}${button("Confirm demo passkey", "confirm-passkey", "", "login-primary")}</div>`);
      return;
    }
    if (type === "task") {
      const existing = byId(form.dataset.id);
      const values = { ...Object.fromEntries(data), testing: data.has("testing") };
      const task = TMS.saveTask(state, actor, form.dataset.project, values, existing);
      render(); showTask(task); notify(existing ? "Task updated." : "Task created.");
      return;
    }
    if (type === "qa") {
      const task = byId(form.dataset.id);
      TMS.recordQA(state, actor, task, data.get("outcome"), data.get("notes"));
      render(); showTask(task); notify("QA outcome recorded.");
      return;
    }
    TMS.requireAccess(state, actor, "configure", "", type);
    if (type === "new-client") {
      const name = String(data.get("name") || "").trim();
      if (!name || state.clients.some(client => client.toLowerCase() === name.toLowerCase())) throw new Error("Enter a new, unique client name.");
      state.clients.push(name);
    }
    if (type === "new-project") {
      const id = String(data.get("code") || "").trim().toUpperCase();
      const name = String(data.get("name") || "").trim();
      const customer = data.get("customer");
      if (!name || !state.clients.includes(customer) || !/^[A-Z0-9]{2,12}$/.test(id) || projects.some(p => p.id === id)) {
        throw new Error("Choose a client and enter a project name and unique 2–12 character project code.");
      }
      projects.push({ id, name, customer, color: "violet" });
      state.settings[id] = { gate: true, qa: "" };
    }
    if (type === "project-team") {
      const id = form.dataset.project;
      if (!projects.some(p => p.id === id)) throw new Error("Choose an existing project.");
      state.projectRoles[id] = Object.fromEntries(Object.keys(people)
        .map(personId => [personId, data.get(personId)])
        .filter(([, role]) => ["PM", "Member", "QA", "Viewer", "none"].includes(role)));
    }
    if (type === "permissions") for (const role of Object.keys(state.permissions)) state.permissions[role] = data.getAll(role);
    if (type === "grants") for (const id of Object.keys(people)) state.grants[id] = data.getAll(id);
    if (type === "project-settings") for (const p of projects) state.settings[p.id] = { gate: data.has(p.id + "-gate"), qa: data.get(p.id + "-qa") };
    if (type === "rules") for (const [id, rule] of Object.entries(state.rules)) {
      Object.assign(rule, { audience: data.get(id + "-audience"), wording: data.get(id + "-wording"), email: data.has(id + "-email"), push: data.has(id + "-push") });
      if (id === "update") rule.digest = data.has("update-digest");
      if (id === "due") rule.threshold = Number(data.get("due-threshold"));
    }
    TMS.log(state, actor, "Configuration saved", form.dataset.project || type, "Settings updated");
    TMS.save(state); render(); notify("Configuration saved.");
  } catch (error) {
    const message = form.querySelector(".form-error");
    if (message) { message.textContent = error.message; message.hidden = false; }
    else notify(error.message, true);
  }
});
render();
