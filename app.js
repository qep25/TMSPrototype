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
let pendingActor = null;
try {
  const savedActor = sessionStorage.getItem(sessionKey);
  if (TMS.activeStaff(state, savedActor)) { actor = savedActor; signedIn = true; }
}
catch { /* Some browsers restrict storage for local files. */ }
if (signedIn && !TMS.can(state, actor, "view", project)) {
  project = projects.find(p => TMS.can(state, actor, "view", p.id))?.id || project;
}
TMS.reminders(state);

const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const option = (value, label, current) => `<option value="${html(value)}" ${value === current ? "selected" : ""}>${html(label)}</option>`;
const button = (label, action, value = "", css = "") => `<button type="button" class="${css}" data-action="${action}" data-value="${html(value)}">${label}</button>`;
const empty = message => `<div class="empty">${message}</div>`;
const avatar = id => id ? `<span class="avatar ${html(people[id].color)}" title="${html(people[id].name)}">${html(people[id].initials)}</span>` : `<span class="avatar neutral" title="QA queue">QA</span>`;
const selectedProject = () => projects.find(p => p.id === project);
const readable = () => projects.filter(p => TMS.can(state, actor, "view", p.id));
const qaProjects = () => projects.filter(p => TMS.can(state, actor, "view QA queue", p.id));
const canOpenAccess = () => TMS.can(state, actor, "access teams");
const dateText = value => value ? new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(value)) : "—";
const personName = id => id === "support-portal" ? "Support Portal" : people[id]?.name || "QA queue";
const userLabel = person => person.name + " (" + person.position + ")";
const activePeople = () => Object.entries(people).filter(([id]) => TMS.activeStaff(state, id));
const demoEmail = TMS.staffEmail;
const links = [["board", "▦", "Project board"], ["assignments", "✓", "My assignments"], ["qa", "◇", "QA Queue"], ["inbox", "♧", "Notifications"], ["review", "☷", "Review guide"]];
const adminLinks = [["access", "♙", "Roles & access"], ["staff", "♙", "Access Control"], ["portal", "◇", "Support Portal demo"], ["settings", "⚙", "Configuration"], ["audit", "▤", "Audit trail"]];
const adminPages = ["staff", "portal", "settings", "audit"];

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
            <input id="login-email" type="email" name="email" autocomplete="email" autocapitalize="none" enterkeyhint="go" placeholder="Ali@penril.net" maxlength="254" required>
            <button type="submit" class="login-primary" aria-label="Sign in with passkey"><span class="passkey-icon" aria-hidden="true"></span> Passkey</button>
          </div>
          <p class="form-error" role="alert" hidden></p>
        </form>
        <section class="demo-users" aria-labelledby="demo-users-heading">
          <h2 id="demo-users-heading">Choose a demo user</h2>
          <div class="demo-user-options">${activePeople().map(([id, person]) => button(
            `<strong>${html(person.name)}</strong><small>(${html(person.position)})</small>`, "choose-demo-user", id, "demo-user"
          )).join("")}</div>
        </section>
        <p class="login-note">Passkey confirmation is simulated in this prototype.</p>
      </section>
    </main>`;
}
function render() {
  if (!signedIn) { renderLogin(); return; }
  document.title = "TMS · Project workspace";
  app.className = "";
  const unread = visibleNotifications().filter(n => !n.read).length;
  const admin = TMS.can(state, actor, "configure");
  let view;
  if (page === "access" && !canOpenAccess()) {
    view = heading("403 · Access denied", "Roles & access requires an Admin or project PM role.");
  } else if (adminPages.includes(page) && !admin) {
    view = heading("403 · Access denied", "This screen requires the system Admin role.");
  } else {
    view = ({ board, assignments, qa, inbox, review, access, staff, portal, settings, audit })[page]();
  }
  app.innerHTML = `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark" aria-hidden="true">✓</span><div><strong>TMS</strong><small>Task workspace</small></div></div>
      <div class="sidebar-content"><span class="caption">WORKSPACE</span>
        <nav aria-label="Workspace">${links.filter(([id]) => id !== "qa" || qaProjects().length).map(link => nav(link, link[0] === "inbox" ? unread : 0)).join("")}</nav>
        <span class="caption">PROJECTS</span><nav aria-label="Projects">${readable().map(p => button(`<span class="project-icon ${p.color}" aria-hidden="true">${html(p.id.slice(0, 1))}</span>${html(p.name)}`, "project", p.id, "nav " + (page === "board" && project === p.id ? "project-active" : ""))).join("") || '<small class="muted">No project access</small>'}</nav>
        ${canOpenAccess() ? `<span class="caption">ADMINISTRATION</span><nav aria-label="Administration">${(admin ? adminLinks : adminLinks.slice(0, 1)).map(link => nav(link)).join("")}</nav>` : ""}
      </div>
      <footer class="sidebar-footer">
        <label for="change-user">Change user</label>
        <div class="footer-user-controls">
          <select id="change-user">${activePeople().map(([id, person]) => option(id, userLabel(person), actor)).join("")}</select>
          ${button("Sign out", "sign-out", "", "footer-sign-out")}
        </div>
      </footer>
    </aside>
    <div class="workspace">
      <header class="topbar"><div class="crumb"><span>Workspace</span><span>/</span><strong>${html([...links, ...adminLinks].find(link => link[0] === page)?.[2])}</strong></div>
        <div class="identity">${avatar(actor)}<strong>${html(userLabel(people[actor]))}</strong></div>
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
  if (!readable().length) return heading("Project board", "No projects are available to this account.", preview) +
    empty("Ask your project manager or an Admin for project access.");
  if (!TMS.can(state, actor, "view", project)) return heading("403 · Access denied", "Choose a project granted to this demo identity.", preview);
  const tasks = state.tasks.filter(t => t.project === project && !t.parent);
  const filtered = tasks.filter(t => (!mine || t.assignee === actor) && (t.title + " " + t.id + " " + personName(t.assignee)).toLowerCase().includes(query.toLowerCase()));
  const add = TMS.can(state, actor, "create", project) ? button("+ New task", "new", "", "primary") : "";
  return `<div class="project-label"><span class="project-icon ${p.color}">${p.id[0]}</span>${html(p.customer)} <span class="muted">/</span> ${html(p.id)} ${badge(TMS.can(state, actor, "configure") ? "Admin" : TMS.roleFor(state, actor, p.id) || "Read only")}</div>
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
    tasks: state.tasks.filter(t => t.project === p.id && t.assignee === actor && (!t.parent || TMS.can(state, actor, "view QA queue", p.id)))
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
  const allowed = qaProjects();
  if (!allowed.length) return heading("403 · Access denied", "QA Queue access requires a QA or PM role on a project.");
  const tasks = state.tasks.filter(t => t.parent);
  return heading("QA Queue", "Find test cases by project and task.") + allowed.map(p => {
    const projectTasks = tasks.filter(task => task.project === p.id);
    return `<section class="panel qa-project">
      <header class="assignment-heading"><div><p>${html(p.customer)}</p><h2>${html(p.name)}</h2></div>${badge(TMS.roleFor(state, actor, p.id))}</header>
      ${projectTasks.length ? projectTasks.map(qaTask).join("") : empty("No tasks flagged for testing in this project.")}
    </section>`;
  }).join("");
}
function qaTask(task) {
  const parent = byId(task.parent);
  const cases = task.testCases || [];
  const qaEditor = TMS.can(state, actor, "qa", task.project);
  const inProgress = task.outcome === "Pending";
  const canUpdate = qaEditor && inProgress;
  const hasQaAssignee = task.assignee && TMS.can(state, task.assignee, "qa", task.project);
  const canClaim = canUpdate && !hasQaAssignee;
  const template = encodeURIComponent("title,steps,expected_result\r\nCheck required field,Submit with the field empty,Display a validation message\r\n");
  return `<details class="qa-task" id="queue-${html(task.id)}">
    <summary><strong>${html(parent.id)} · ${html(parent.title)}</strong> ${badge(cases.length + (cases.length === 1 ? " test case" : " test cases"))}</summary>
    <div class="qa-task-body">
      <div class="assignment-heading">
        <p>Overall outcome ${qaResultBadge(task.outcome)} · ${html(inProgress && !hasQaAssignee ? "Unassigned" : personName(task.assignee))}</p>
        <div class="inline">${canClaim ? button("Claim QA work", "claim-qa", task.id) : ""}
          ${button(canUpdate ? "Record overall outcome" : "Open QA details", "task", task.id)}</div>
      </div>
      ${qaReport(task)}
      ${canUpdate ? `<form class="qa-upload" data-form="test-cases" data-id="${html(task.id)}">
        <label>Test case CSV<input type="file" name="testCases" accept=".csv,text/csv" required></label>
        <div class="inline"><button class="primary">Upload test cases</button><a href="data:text/csv;charset=utf-8,${template}" download="test-cases-template.csv">Download CSV template</a></div>
        <p class="form-error" role="alert" hidden></p>
      </form>` : ""}
      <p class="muted qa-progress" data-qa-progress aria-live="polite">${caseProgress(task)}</p>
      ${cases.length ? `<ol class="qa-cases">${cases.map((test, index) => `<li><div class="qa-case-row"><details><summary>${html(test.title)}</summary>
        <div class="qa-case-body"><dl>
          <div><dt>Steps</dt><dd>${html(test.steps || "—")}</dd></div>
          <div><dt>Expected result</dt><dd>${html(test.expected || "—")}</dd></div>
        </dl></div></details>
        ${canUpdate ? `<select data-case-index="${index}" data-qa-task="${html(task.id)}" aria-label="${html("Result for case " + (index + 1) + ": " + test.title)}">
          ${["Pending", "Pass", "Fail"].map(result => option(result, result, test.result || "Pending")).join("")}
        </select>` : qaResultBadge(test.result || "Pending")}
      </div></li>`).join("")}</ol>` : empty("No test cases uploaded.")}
    </div>
  </details>`;
}
function qaResultBadge(result) {
  return badge(result, result === "Fail" ? "high" : result === "Pass" ? "green" : "amber");
}
function caseProgress(task) {
  const { passed, failed, pending } = TMS.testCaseSummary(task);
  return `${passed} passed · ${failed} failed · ${pending} pending`;
}
function qaReport(task) {
  const report = task.qaReport;
  if (!report) return "";
  return `<details class="qa-report"><summary>${task.outcome === "Pending" ? "Previous QA report · " + html(report.outcome) : "QA report"}</summary>
    <dl><div><dt>Root cause</dt><dd>${html(report.rootCause)}</dd></div>
    <div><dt>Solution</dt><dd>${html(report.solution)}</dd></div>
    <div><dt>Comment</dt><dd>${html(report.comment)}</dd></div></dl>
  </details>`;
}
function qaOutcomeForm(task) {
  if (task.outcome !== "Pending") {
    return `<form data-form="qa" data-id="${html(task.id)}">
      <input type="hidden" name="outcome" value="Pending">
      <p class="muted">Requesting a retest resets each case to Pending and keeps the previous report visible.</p>
      <p class="form-error" role="alert" hidden></p><button>Request retest</button>
    </form>`;
  }
  return `<form data-form="qa" data-id="${html(task.id)}">
    <p class="muted">${caseProgress(task)}. Mark each case in the QA Queue before saving.</p>
    <label>Overall outcome<select name="outcome" required>${option("", "Choose outcome", "")}${option("Pass", "Pass")}${option("Fail", "Fail")}</select></label>
    <label>Root cause<textarea name="rootCause" rows="2" required placeholder="What caused the issue? Use No issue found if all cases passed."></textarea></label>
    <label>Solution<textarea name="solution" rows="2" required placeholder="What fix is needed or was verified?"></textarea></label>
    <label>Comment<textarea name="comment" rows="2" required placeholder="Add the QA summary."></textarea></label>
    <p class="form-error" role="alert" hidden></p><button class="primary">Record outcome</button>
  </form>`;
}
function visibleNotifications() {
  return state.outbox.filter(notice => {
    if (notice.recipient !== actor) return false;
    const task = byId(notice.task);
    const projectId = notice.project ?? task?.project ?? notice.task.slice(0, notice.task.lastIndexOf("-"));
    return (TMS.scoped(state, actor, projectId) || TMS.explicitRead(state, actor, projectId)) &&
      (!task?.parent || TMS.can(state, actor, "view QA queue", projectId));
  });
}
function inbox() {
  const items = visibleNotifications();
  const controls = `<div class="inline">${button("Run due-date check", "reminders")}${button("Advance 1 day", "advance")}</div>`;
  return heading("Notifications", "Preview assignment, project updates and deadline reminders.", controls) +
    `<div class="callout">Simulation date <strong>${html(state.date)}</strong>. Delivery is recorded locally as email and push events.</div>` +
    table(["Event", "Task", "Delivery", "Date", "Read"], items.map(n => [
      `<strong>${html(n.wording)}</strong><div class="muted">${html(n.detail)}</div>`, button(n.task, "task", n.task, "link"),
      html(n.channels.join(" + ") + " · " + n.mode), html(n.date), n.read ? "Read" : button("Mark read", "read", n.id)
    ]));
}
function review() {
  return heading("Review guide", "Use the Change user dropdown in the sidebar footer to try another demo role.") + `
    <div class="review-grid">
      <section class="panel"><h2>Tasks & QA</h2><p>As ${html(personName("danial"))}, flag a task as Needs testing. Switch to ${html(personName("sara"))} to upload a CSV, mark every case Pass or Fail, and record the overall outcome with a root cause, solution, and comment. Switch back to ${html(personName("danial"))} to review the report as PM.</p>${qaProjects().length ? button("Open QA Queue", "page", "qa") : ""}</section>
      <section class="panel"><h2>Role and scope</h2><p>As ${html(personName("gabby"))}, compare Project 4 as PM with Project 5 as Viewer. In Roles & access, check which team you can edit. Try opening the Project 3 demo task as ${html(personName("imran"))}, then check the 403 entry as ${html(personName("admin"))}.</p>${button("Try scoped task link", "task", "OPS-110")}</section>
      <section class="panel"><h2>Notifications</h2><p>Reassign a task, then switch to the recipient. Edit a task and compare the project member inbox with the editor’s inbox. Advance the simulation date to see overdue reminders repeat until closure.</p>${button("Open notifications", "page", "inbox")}</section>
      <section class="panel"><h2>Administration</h2><p>As ${html(personName("admin"))}, change project QA routing, the closure rule and notification policies. Review role permissions, project or customer grants, and the audit trail. As ${html(personName("aina"))} or ${html(personName("admin"))}, delete a task and check the audit entry.</p>${button("Open configuration", "page", "settings")}</section>
    </div>
    <section class="panel notes"><h2>Decisions to confirm</h2><p>The board uses To do, In progress, In QA and Done. QA outcomes update the linked item and a failure reopens the parent. A pass lets an editor close the parent. One QA subtask is retained per parent and can be reopened for retesting. Clearing Needs testing keeps the existing QA history and closure requirement.</p><p>Confirm the starter role permissions, QA retest behavior, notification recipients and digest timing. Native React Native screens, sign-in and backend services remain separate implementation work.</p></section>`;
}
function access() {
  const admin = TMS.can(state, actor, "configure");
  const teamProjects = projects.filter(p => TMS.can(state, actor, "manage team", p.id));
  const teams = `<section class="panel">
    <h2>Project teams</h2>
    <p>Admins and the project’s PM can add existing staff, change roles, or remove team members.</p>
    ${teamProjects.map(p => {
      const members = Object.entries(people).filter(([id]) => TMS.scoped(state, id, p.id));
      const roles = ["PM", "Member", "QA", "Viewer"];
      if (members.some(([id]) => TMS.roleFor(state, id, p.id) === "Admin")) roles.push("Admin");
      return `<details class="project-team" id="team-${html(p.id)}"><summary>${html(p.customer)} · ${html(p.name)} (${html(p.id)})</summary>
        <form data-form="project-team" data-project="${html(p.id)}">
          <div class="project-role-groups">${roles.map(role => {
            const group = members.filter(([id]) => TMS.roleFor(state, id, p.id) === role);
            return `<fieldset class="project-role-group"><legend>${role}</legend>${group.length ? group.map(([id, person]) => `
              <div class="project-role-member"><span><strong>${html(person.name)}</strong><small>${html(person.position)}</small></span>
                <select name="${id}" aria-label="${html(person.name + " role for " + p.name)}">
                  ${TMS.allowedRoles(id).map(allowed => option(allowed, allowed, role)).join("")}
                </select>
                ${button("Remove <span class='sr-only'>" + html(person.name) + "</span>", "confirm-remove-member", p.id + ":" + id, "danger")}
              </div>`).join("") : '<span class="muted">Unassigned</span>'}</fieldset>`;
          }).join("")}</div>
          ${members.length ? '<button class="primary">Save roles</button>' : ""}
        </form></details>`;
    }).join("")}
  </section>`;
  const addMember = `<form class="panel" data-form="add-team-member">
      <h2>Add a team member</h2><p>New members start with the default project role for their position.</p>
      <div class="form-grid"><label>Project<select name="project">${teamProjects.map(p => option(p.id, p.customer + " · " + p.name)).join("")}</select></label>
        <label>Person<select name="person">${activePeople().map(([id, person]) => option(id, userLabel(person))).join("")}</select></label></div>
      <button class="primary">Add to project</button>
    </form>`;
  if (!admin) return heading("Roles & access", "Manage teams on the projects where you are PM.") + addMember + teams;
  return heading("Roles & access", "Manage teams and permissions across all projects.") + addMember + teams + `
    <section class="panel"><h2>Customer and project access grants</h2>
      <p>Give staff read access without adding them to the team. Grants do not permit task edits or QA Queue access.</p>
      <form data-form="read-grant"><div class="form-grid">
        <label>Staff<select name="person">${activePeople().map(([id, person]) => option(id, person.name)).join("")}</select></label>
        <label>Scope<select name="target"><optgroup label="Customers">${state.clients.map(name => option("customer:" + name, name)).join("")}</optgroup>
        <optgroup label="Projects">${projects.map(p => option("project:" + p.id, p.customer + " · " + p.name)).join("")}</optgroup></select></label>
      </div><button class="primary">Grant read access</button></form>
      ${table(["Staff", "Scope", "Access"], state.readGrants.map((grant, index) => [
        html(personName(grant.person)), html(grant.scope === "customer" ? grant.target + " · all projects" : projects.find(p => p.id === grant.target)?.name || grant.target),
        button("Revoke grant", "revoke-grant", index, "danger")
      ]))}</section>
    <section class="panel"><h2>Position roles</h2>
      ${table(["Position", "Default project role", "Allowed project roles"], Object.entries(TMS.positionRoles).map(([position, roles]) => [html(position), html(roles[0]), html(roles.join(", "))]))}
    </section>
    <section class="panel">
      <h2>Clients and projects</h2>
      <div class="form-grid client-setup">
        <form data-form="new-client"><label>Client name<input name="name" required maxlength="80"></label><button>Add client</button></form>
        <form data-form="new-project"><label>Client<select name="customer">${state.clients.map(name => option(name, name)).join("")}</select></label>
          <label>Project name<input name="name" required maxlength="80"></label><label>Project code<input name="code" required pattern="[A-Za-z0-9]{2,12}" maxlength="12"></label><button>Add project</button></form>
      </div>
    </section>
    <form class="panel" data-form="permissions"><h2>Task permissions</h2><p>Project members can view tasks. Only QA can record outcomes. Only Admin can configure the system.</p>
    ${table(["Role", "Create", "Edit", "Delete", "Needs testing"], Object.entries(state.permissions).map(([role, actions]) => [role, ...["create", "edit", "delete", "needs testing"].map(action => `<label class="check"><input type="checkbox" aria-label="${role} ${action}" name="${role}" value="${action}" ${actions.includes(action) ? "checked" : ""}></label>`)]))}
    <button class="primary">Save permissions</button></form>`;
}
function staff() {
  return heading("Access Control", "Manage Penril staff accounts and their sign-in access.", button("+ Add User", "add-staff", "", "primary")) +
    table(["Display name", "Email", "Position", "Status", "Action"], Object.entries(people).map(([id, person]) => {
      const active = TMS.activeStaff(state, id);
      return [html(person.name), html(demoEmail(id)), html(person.position), badge(active ? "Active" : "Inactive", active ? "green" : ""),
        id === actor ? "Current user" : button(active ? "Disable" : "Enable", "toggle-staff", id)];
    }));
}
function portalAssigneeOptions(projectId) {
  return option("", "Choose an eligible assignee", "") +
    activePeople().filter(([id]) => TMS.scoped(state, id, projectId)).map(([id, person]) => option(id, person.name)).join("");
}
function portal() {
  return heading("Support Portal demo", "Try create and close requests using a simulated service identity and project scope.") + `
    <form class="panel" data-form="portal-scope"><h2>Approved projects</h2><p>Only approved projects accept service create and close requests.</p>
      <div class="form-grid">${projects.map(p => `<label class="check"><input type="checkbox" name="approved" value="${html(p.id)}" ${state.portal.approved.includes(p.id) ? "checked" : ""}> ${html(p.customer + " · " + p.name)}</label>`).join("")}</div>
      <button class="primary">Save project scope</button>
    </form>
    <div class="form-grid client-setup">
      <form class="panel" data-form="portal-create"><h2>Create linked task</h2>
        <label>Ticket ID<input name="ticket" required maxlength="80" placeholder="SUP-1001"></label>
        <label>Project<select id="portal-project" name="project">${projects.map(p => option(p.id, p.customer + " · " + p.name)).join("")}</select></label>
        <label>Task title<input name="title" required maxlength="120"></label>
        <label>Description<textarea name="description" rows="2"></textarea></label>
        <label>Assignee<select id="portal-assignee" name="assignee" required>${portalAssigneeOptions(projects[0]?.id)}</select></label>
        <label>Due date<input type="date" name="due" required value="${html(state.date)}"></label>
        <label class="check"><input type="checkbox" name="testing"> Needs testing</label>
        <p class="form-error" role="alert" hidden></p><button class="primary">Send create request</button>
      </form>
      <form class="panel" data-form="portal-close"><h2>Close linked task</h2><p>The project’s QA closure rule applies.</p>
        <label>Ticket ID<input name="ticket" required maxlength="80" placeholder="SUP-1001"></label>
        <p class="form-error" role="alert" hidden></p><button class="primary">Send close request</button>
      </form>
    </div>
    <section class="panel"><h2>Ticket links</h2>
      ${table(["Portal ticket", "Project", "TMS task", "Close request", "Replay"], state.portal.tickets.map((link, index) => [
        html(link.ticket), html(projects.find(p => p.id === link.project)?.name || link.project), button(html(link.task), "task", link.task, "link"),
        html(link.closed ? "Succeeded" : "Awaiting successful close"),
        `<div class="inline">${button("Replay create", "portal-replay-create", index)}${link.closed ? button("Replay close", "portal-replay-close", index) : ""}</div>`
      ]))}</section>`;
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
  const canSetTesting = TMS.can(state, actor, "needs testing", p);
  TMS.requireAccess(state, actor, task ? "edit" : "create", p, task?.id);
  modal(task ? "Edit " + task.id : "New task", `
    <form data-form="task" data-id="${task?.id || ""}" data-project="${p}">
      <p class="muted">${html(projects.find(item => item.id === p).name)}</p>
      <label>Title<input name="title" required maxlength="120" value="${html(task?.title)}" placeholder="What needs to be done?" autofocus></label>
      <label>Description<textarea name="description" rows="3" placeholder="Add context for the assignee">${html(task?.description)}</textarea></label>
      <div class="form-grid"><label>Assignee<select required name="assignee">${option("", "Choose assignee", "")}${activePeople().filter(([id]) => TMS.scoped(state, id, p)).map(([id]) => option(id, personName(id), task?.assignee)).join("")}</select></label>
      <label>Due date<input type="date" name="due" required value="${html(task?.due)}"></label>
      <label>Status<select name="status">${statuses.map(label => option(label, label, task?.status || status)).join("")}</select></label>
      <label>Priority<select name="priority">${priorities.map(label => option(label, label, task?.priority || "Medium")).join("")}</select></label></div>
      ${canSetTesting ? `<label class="check callout"><input type="checkbox" name="testing" ${task?.testing ? "checked" : ""}> <span><strong>Needs testing</strong><br>Creates one linked QA subtask.</span></label>` :
        (task?.testing ? '<input type="hidden" name="testing" value="true">' : "")}
      <p class="form-error" role="alert" hidden></p><div class="dialog-actions">${button("Cancel", "close")}<button class="primary">${task ? "Save changes" : "Create task"}</button></div>
    </form>`);
}
function showTask(task) {
  TMS.requireAccess(state, actor, task.parent ? "view QA queue" : "view", task.project, task.id);
  const p = projects.find(item => item.id === task.project);
  const child = TMS.childOf(state, task);
  const portalLink = state.portal.tickets.find(link => link.task === task.id);
  const edits = !task.parent && TMS.can(state, actor, "edit", task.project);
  const deletes = !task.parent && TMS.can(state, actor, "delete", task.project);
  const qaAllowed = task.parent && TMS.can(state, actor, "qa", task.project);
  const canViewChild = TMS.can(state, actor, "view QA queue", task.project);
  const formerAssignee = task.assignee && !TMS.scoped(state, task.assignee, task.project);
  modal(html(task.title), `
    <p class="task-context">${html(p.customer)} / ${html(p.name)}</p>
    ${portalLink ? `<p class="task-context">Support Portal ticket · ${html(portalLink.ticket)}</p>` : ""}
    <div class="inline">${badge(task.id)}${badge(task.status)}${badge(task.priority, task.priority.toLowerCase())}</div>
    <dl><div><dt>Assignee</dt><dd>${avatar(task.assignee)} ${html(personName(task.assignee))}${formerAssignee ? ' <span class="muted">· Former team member</span>' : ""}</dd></div><div><dt>Due date</dt><dd>${html(task.due)}</dd></div></dl>
    ${task.description ? `<p class="description">${html(task.description)}</p>` : ""}
    ${child ? `<div class="callout"><strong>Linked QA subtask</strong><div>${canViewChild ? button(html(child.id + " · " + child.outcome), "task", child.id, "link") : html(child.outcome)} · ${html(personName(child.assignee))}</div>${state.settings[task.project].gate && child.outcome !== "Pass" ? "<small>Closing this task requires a QA pass.</small>" : ""}</div>` : ""}
    ${task.parent ? `<div class="callout"><strong>Overall QA outcome · ${html(task.outcome)}</strong><div>Parent ${button(task.parent, "task", task.parent, "link")}</div>${task.notes && !task.qaReport ? `<p class="description">${html(task.notes)}</p>` : ""}</div>${qaReport(task)}` : ""}
    ${qaAllowed ? qaOutcomeForm(task) : ""}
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
function refreshTeam(id) {
  if (!canOpenAccess()) page = "board";
  if (!TMS.can(state, actor, "view", project)) project = readable()[0]?.id || project;
  render();
  const team = document.getElementById("team-" + id);
  if (team) { team.open = true; team.querySelector("summary").focus(); }
}
function rememberActor() {
  try { sessionStorage.setItem(sessionKey, actor); }
  catch { /* Keep the demo session in memory when storage is unavailable. */ }
}
const actions = {
  "choose-demo-user"(id) {
    if (signedIn || !TMS.activeStaff(state, id)) return;
    const input = document.querySelector("#login-email");
    input.value = demoEmail(id);
    document.querySelector('[data-form="login"] .form-error').hidden = true;
    input.focus();
  },
  "confirm-passkey"() {
    if (signedIn || !dialog.open || !TMS.activeStaff(state, pendingActor)) return;
    actor = pendingActor;
    pendingActor = null;
    rememberActor();
    signedIn = true;
    project = readable()[0]?.id || project;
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
    pendingActor = null;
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
    if (value === "access") TMS.requireAccess(state, actor, "access teams", "", value);
    if (adminPages.includes(value)) TMS.requireAccess(state, actor, "configure", "", value);
    if (value === "qa" && !qaProjects().length) TMS.requireAccess(state, actor, "view QA queue", project, "QA Queue");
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
  "portal-replay-create"(index) {
    const link = state.portal.tickets[index];
    if (!link) throw new Error("The ticket link is no longer available.");
    TMS.createPortalTask(state, actor, link);
    notify("Replay succeeded · " + link.task);
  },
  "portal-replay-close"(index) {
    const link = state.portal.tickets[index];
    if (!link?.closed) throw new Error("Send a successful close request before replaying it.");
    TMS.closePortalTask(state, actor, link.ticket);
    notify("Replay succeeded · " + link.task);
  },
  "claim-qa"(id) {
    const task = byId(id);
    if (!task) throw new Error("The QA task is no longer available.");
    TMS.claimQA(state, actor, task);
    render();
    const item = document.getElementById("queue-" + id);
    if (item) { item.open = true; item.querySelector("summary").focus(); }
    notify("QA work assigned to you.");
  },
  "toggle-staff"(id) {
    const enabled = !TMS.activeStaff(state, id);
    TMS.changeStaffAccess(state, actor, id, enabled);
    render();
    notify(enabled ? "Staff access enabled." : "Staff access disabled.");
  },
  "add-staff"() {
    TMS.requireAccess(state, actor, "configure", "", "Add User");
    modal("Add User", `<form data-form="add-staff">
      <label>Email<input name="email" type="email" autocomplete="off" placeholder="name@penril.net" maxlength="254" required autofocus></label>
      <label>Display name<input name="displayName" maxlength="80" required></label>
      <label>Position<select name="position" required>${Object.keys(TMS.positionRoles).map(position => option(position, position, "Developer")).join("")}</select></label>
      <label class="check"><input type="checkbox" name="active" checked> Active</label>
      <p class="muted">Active accounts can sign in. Assign project access separately.</p>
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">${button("Cancel", "close")}<button class="primary">Add user</button></div>
    </form>`);
  },
  "revoke-grant"(index) {
    const grant = state.readGrants[index];
    if (!grant) throw new Error("This grant is no longer available.");
    TMS.changeReadGrant(state, actor, grant.person, grant.scope, grant.target, false);
    render();
    notify("Read access grant revoked.");
  },
  edit(value) { taskForm(byId(value)); },
  close() { pendingActor = null; dialog.close(); },
  "confirm-remove-member"(value) {
    const [id, member] = value.split(":");
    TMS.requireAccess(state, actor, "manage team", id);
    const projectName = projects.find(p => p.id === id).name;
    modal("Remove " + html(personName(member)) + " from " + html(projectName) + "?", `
      <p>Their team role will end. Their tasks stay in the project so they can be reassigned.</p>
      <div class="dialog-actions">${button("Cancel", "close")}${button("Remove member", "remove-member", value, "danger")}</div>`);
  },
  "remove-member"(value) {
    const [id, member] = value.split(":");
    TMS.removeTeamMember(state, actor, id, member);
    dialog.close();
    refreshTeam(id);
    notify(personName(member) + " removed from the project team.");
  },
  "confirm-delete"(id) {
    modal("Delete " + id + "?", `<p>The task and its linked QA subtask will be removed. The deletion will appear in the audit trail.</p>
      <div class="dialog-actions">${button("Cancel", "task", id)}${button("Delete task", "delete", id, "danger")}</div>`);
  },
  delete(id) {
    TMS.removeTask(state, actor, byId(id));
    dialog.close(); render(); notify("Task deleted and audited.");
  },
  read(id) {
    const notice = visibleNotifications().find(n => n.id === id);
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
  if (event.target.id === "login-email") document.querySelector('[data-form="login"] .form-error').hidden = true;
});
app.addEventListener("change", event => {
  const select = event.target;
  if (select.id === "portal-project") {
    document.querySelector("#portal-assignee").innerHTML = portalAssigneeOptions(select.value);
    return;
  }
  if (select.id === "change-user") {
    if (!signedIn || !TMS.activeStaff(state, select.value) || select.value === actor) return;
    actor = select.value;
    rememberActor();
    if (page === "access" && !canOpenAccess()) page = "board";
    if (adminPages.includes(page) && !TMS.can(state, actor, "configure")) page = "board";
    if (page === "qa" && !qaProjects().length) page = "board";
    if (!TMS.can(state, actor, "view", project)) project = readable()[0]?.id || project;
    query = "";
    mine = false;
    render();
    document.querySelector("#change-user").focus();
    return;
  }
  if (select.dataset.qaTask) {
    const task = byId(select.dataset.qaTask);
    const index = Number(select.dataset.caseIndex);
    try {
      if (!task) throw new Error("The QA task is no longer available.");
      TMS.recordTestCaseResult(state, actor, task, index, select.value);
      select.closest(".qa-task").querySelector("[data-qa-progress]").textContent = caseProgress(task);
    } catch (error) {
      select.value = task?.testCases?.[index]?.result || "Pending";
      notify(error.message, true);
    }
    return;
  }
  if (event.target.id === "mine") { mine = event.target.checked; filterTasks(); }
});
document.addEventListener("submit", async event => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const data = new FormData(form);
  try {
    if (type === "test-cases") {
      const task = byId(form.dataset.id);
      if (!task) throw new Error("The QA task is no longer available.");
      TMS.requireAccess(state, actor, "qa", task.project, task.id);
      const file = data.get("testCases");
      if (!file?.size || !/\.csv$/i.test(file.name)) throw new Error("Select a CSV file with test cases.");
      if (file.size > 1024 * 1024) throw new Error("Upload a CSV of 1 MB or less.");
      const uploader = actor;
      const submit = form.querySelector("button[type=submit], button:not([type])");
      submit.disabled = true;
      try {
        const csv = await file.text();
        if (!signedIn || actor !== uploader || !form.isConnected) return;
        const count = TMS.importTestCases(state, uploader, task.id, csv);
        render();
        const item = document.getElementById("queue-" + task.id);
        item.open = true;
        item.querySelector("summary").focus();
        notify(count + (count === 1 ? " test case uploaded." : " test cases uploaded."));
      } finally { submit.disabled = false; }
      return;
    }
    if (type === "login") {
      if (signedIn) return;
      const email = String(data.get("email")).trim();
      pendingActor = activePeople().find(([id]) => demoEmail(id).toLowerCase() === email.toLowerCase())?.[0] || null;
      if (!pendingActor) throw new Error("Choose a demo user or enter their Penril email.");
      form.querySelector(".form-error").hidden = true;
      modal("Confirm passkey · Preview", `<p>Continue to the demo workspace as <strong class="login-address">${html(demoEmail(pendingActor))}</strong>.</p>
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
      const outcome = data.get("outcome");
      TMS.recordQA(state, actor, task, outcome, Object.fromEntries(data));
      render();
      const queueItem = document.getElementById("queue-" + task.id);
      if (queueItem) queueItem.open = true;
      showTask(task);
      notify(outcome === "Pending" ? "Retest requested." : "QA outcome recorded.");
      return;
    }
    if (type === "project-team") {
      const id = form.dataset.project;
      TMS.saveTeamRoles(state, actor, id, Object.fromEntries(data));
      refreshTeam(id);
      notify("Project roles saved.");
      return;
    }
    if (type === "add-team-member") {
      const id = data.get("project");
      TMS.addTeamMember(state, actor, id, data.get("person"));
      refreshTeam(id);
      notify("Team member added with their default role.");
      return;
    }
    if (type === "add-staff") {
      const id = TMS.addStaff(state, actor, { ...Object.fromEntries(data), active: data.has("active") });
      dialog.close();
      render();
      notify(personName(id) + " added.");
      return;
    }
    if (type === "read-grant") {
      const selection = String(data.get("target") || "");
      const separator = selection.indexOf(":");
      TMS.changeReadGrant(state, actor, data.get("person"), selection.slice(0, separator), selection.slice(separator + 1), true);
      render(); notify("Read access granted.");
      return;
    }
    if (type === "portal-scope") {
      TMS.savePortalScope(state, actor, data.getAll("approved"));
      render(); notify("Support Portal scope saved.");
      return;
    }
    if (type === "portal-create" || type === "portal-close") {
      const creating = type === "portal-create";
      const { link, replay } = creating
        ? TMS.createPortalTask(state, actor, { ...Object.fromEntries(data), testing: data.has("testing") })
        : TMS.closePortalTask(state, actor, data.get("ticket"));
      render();
      notify(replay ? "Replay succeeded · " + link.task : link.task + (creating ? " created and linked." : " closed."));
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
    if (type === "permissions") for (const role of Object.keys(state.permissions)) state.permissions[role] = data.getAll(role);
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
