import React, { useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import TMS from "../model.js";
import { Access, Audit, Clients, Configuration, Grants, NotificationConfig, Projects, RoleRules, Staff } from "./admin.jsx";
import { Portal } from "./portal.jsx";
import { projectApiEnabled, useProjectCatalog } from "./projects-api.js";
import { QAQueue } from "./qa.jsx";
import { Board, TaskEditor, TaskView } from "./tasks.jsx";
import { ActionForm, Avatar, Badge, Dialog, Heading, Panel, Select, Table, Tabs, availableStaff, formatTime, nameOf, userLabel } from "./ui.jsx";
import "../styles.css";
import "./react.css";

const sessionKey = "tms-prototype-session";
const state = TMS.load();
TMS.reminders(state);
const setupPages = [["clients", "Customers"], ["projects", "Projects"], ["staff", "Penril Staff"]];
const accessPages = [["roles", "Roles"], ["grants", "Access"]];
const notificationPages = [["rules", "Notification Rules"], ["templates", "Notification Templates"], ["delivery", "Notification Delivery Log"]];

function savedActor() {
  try {
    const saved = sessionStorage.getItem(sessionKey);
    const id = TMS.currentStaffId(saved);
    if (!TMS.activeStaff(state, id)) return null;
    if (id !== saved) storeActor(id);
    return id;
  } catch { return null; }
}
function storeActor(id) {
  try {
    if (id) sessionStorage.setItem(sessionKey, id);
    else sessionStorage.removeItem(sessionKey);
  } catch { /* The demo still works for the current render when tab storage is unavailable. */ }
}
function Login({ signIn }) {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(null);
  return <div id="app" className="login-layout">
    <aside className="login-art"><div className="login-art-content">
      <div className="login-brand">Penril Datability</div>
      <h2>Penril task workspace</h2>
      <p>Track project work, support issues and QA in one place.</p>
    </div></aside>
    <main className="login-main"><section className="login-card">
      <div className="login-wordmark"><span aria-hidden="true">P</span> Penril Datability</div>
      <h1>Sign in to TMS</h1><p className="login-intro">Enter your Penril email and continue with a passkey.</p>
      <ActionForm className="react-login-form" submit="Passkey" onSave={() => {
        const user = availableStaff(state).find(id => TMS.staffEmail(id).toLowerCase() === email.trim().toLowerCase());
        if (!user) throw new Error("Choose an active demo user or enter their registered Penril email.");
        setPending(user);
      }}><label htmlFor="work-email">Work email</label><input id="work-email" name="email" type="email" autoComplete="email" placeholder="Ali@penril.net" value={email} onChange={event => setEmail(event.target.value)} required /></ActionForm>
      <section className="demo-users"><h2>Choose a demo user</h2><div className="demo-user-options">{availableStaff(state).map(id => <button className="demo-user" key={id} onClick={() => setEmail(TMS.staffEmail(id))}>
        <strong>{nameOf(id)}</strong><small>({TMS.people[id].position})</small>
      </button>)}</div></section>
      <p className="login-note">Passkey confirmation is simulated in this prototype.</p>
    </section></main>
    {pending && <Dialog title="Confirm demo passkey" onClose={() => setPending(null)}><p>Continue as {TMS.staffEmail(pending)}.</p>
      <div className="form-actions"><button onClick={() => setPending(null)}>Cancel</button><button className="primary" onClick={() => signIn(pending)}>Confirm demo passkey</button></div>
    </Dialog>}
  </div>;
}

function App() {
  const [actor, setActor] = useState(savedActor);
  const [route, setRoute] = useState({ page: "home" });
  const [projectId, setProject] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [modal, setModal] = useState(null);
  const [message, setMessage] = useState("");
  const [, refresh] = useReducer(value => value + 1, 0);
  const admin = actor && TMS.can(state, actor, "configure");
  const canTeams = actor && TMS.can(state, actor, "access teams");
  const demoProjects = state.projects.filter(p => actor && TMS.can(state, actor, "view", p.id));
  const catalog = useProjectCatalog(actor, demoProjects);
  const { projects } = catalog;
  const qaProjects = demoProjects.filter(p => TMS.can(state, actor, "view QA queue", p.id));
  const project = projects.find(p => p.id === projectId);
  const hasPortal = admin || (actor && state.portal.tickets.some(link => {
    const task = state.tasks.find(t => t.id === link.task);
    return task && TMS.canPostPortalUpdate(state, actor, task);
  }));

  function chooseUser(id) {
    if (id && !TMS.activeStaff(state, id)) return;
    setMobileMenu(false);
    storeActor(id); setActor(id); setRoute({ page: "home" }); setProject(""); setModal(null); setMessage("");
  }
  function go(page, id = null) {
    setMobileMenu(false);
    if (page === "board" && id === "mine") setProject("");
    setRoute({ page, id });
    setMessage("");
    window.scrollTo(0, 0);
  }
  function changed(text) {
    refresh();
    if (text) setMessage(text);
  }
  function guarded(action) {
    try { return action(); }
    catch (error) {
      if (error.message.startsWith("403")) {
        setModal({ type: "denied", message: error.message });
        refresh();
      } else setMessage(error.message);
    }
  }
  function openTask(id) {
    guarded(() => {
      const task = state.tasks.find(t => t.id === id);
      if (!task) throw new Error("This task is no longer available.");
      TMS.requireAccess(state, actor, task.parent ? "view QA queue" : "view", task.project, task.id);
      if (task.parent) go("qa", task.id);
      else {
        setRoute({ page: "task", id, back: route.page === "task" ? route.back : route });
        window.scrollTo(0, 0);
      }
    });
  }
  function openProject(id) {
    if (projectApiEnabled) {
      if (!catalog.loading && !catalog.error && !projects.some(item => item.id === id)) {
        setMessage("This project is outside your API project list.");
        return;
      }
      setProject(id); go("board");
    } else {
      guarded(() => { TMS.requireAccess(state, actor, "view", id); setProject(id); go("board"); });
    }
  }
  const close = () => setModal(null);
  const confirm = (title, text, action) => setModal({ type: "confirm", title, text, action });

  if (!actor) return <Login signIn={chooseUser} />;
  const pages = [
    ["home", "Overview", "⌂"], ["browse", "Projects", "▧"], ...(canTeams ? [["access", "Project Team", "♙"]] : []),
    ["board", "Tasks", "▦"], ...(qaProjects.length ? [["qa", "Testing Queue", "◇"]] : []),
    ...(hasPortal ? [["portal", "Support Portal", "↗"]] : [])
  ];
  const adminPages = admin ? [["setup", "Workspace Setup", "⚙"], ["roles-access", "Roles and Access", "◈"],
    ["notification", "Notification", "♧"], ["audit", "Audit Trail", "☷"]] : [];
  const notices = state.outbox.filter(n => {
    if (n.recipient !== actor) return false;
    const task = state.tasks.find(t => t.id === n.task);
    const scope = n.project ?? task?.project ?? n.task.slice(0, n.task.lastIndexOf("-"));
    return (TMS.scoped(state, actor, scope) || TMS.explicitRead(state, actor, scope)) &&
      (!task?.parent || TMS.can(state, actor, "view QA queue", scope));
  });
  const utilities = [["inbox", "Notification inbox", "♧"], ["review", "Review guide", "?"]];
  const navigation = [...pages, ...adminPages, ...utilities];
  const page = route.page === "task" || navigation.some(([id]) => id === route.page) ? route.page : "home";
  const setupTab = route.id === "staff" ? "staff" : route.id === "projects" || route.id?.startsWith("qa:") ? "projects" : "clients";
  const notifTab = notificationPages.some(([id]) => id === route.id) ? route.id : "rules";
  const accessTab = route.id === "grants" ? "grants" : "roles";
  const task = page === "task" && state.tasks.find(t => t.id === route.id);
  const taskProject = task && state.projects.find(p => p.id === task.project);
  const taskListRoute = page === "task" ? route.back : route;
  const views = {
    home: () => admin ? <AdminOverview projects={demoProjects} go={go} openProject={openProject} /> :
      <Overview actor={actor} isPM={canTeams} qa={qaProjects.length} hasPortal={hasPortal} projects={demoProjects} go={go} openProject={openProject} />,
    browse: () => <ProjectCatalogStatus title="Projects" catalog={catalog}><ProjectBrowser projects={projects} actor={actor} openProject={openProject} openTeam={id => go("access", id)} /></ProjectCatalogStatus>,
    board: () => <ProjectCatalogStatus title="Tasks" catalog={catalog}><Board key={taskListRoute?.id === "mine" ? "mine" : "tasks"} state={state} actor={actor} projects={projects} project={project}
      onProjectChange={setProject} initialMine={taskListRoute?.id === "mine"} openTask={openTask}
      onNew={target => {
        if (target) guarded(() => { TMS.requireAccess(state, actor, "create", target.id); setModal({ type: "editor", project: target }); });
        else setModal({ type: "choose-project" });
      }}
      onDenied={() => guarded(() => TMS.requireAccess(state, actor, "view", state.projects.find(p => !TMS.can(state, actor, "view", p.id))?.id || "DEMO-RESTRICTED"))} /></ProjectCatalogStatus>,
    qa: () => <QAQueue state={state} actor={actor} projects={qaProjects} selected={route.id} onSelect={id => go("qa", id)} changed={changed} openTask={openTask} />,
    portal: () => <Portal state={state} actor={actor} ticketId={route.id} selectTicket={id => setRoute({ page: "portal", id })} changed={changed} openTask={openTask} />,
    access: () => <Access key={route.id || "all"} state={state} actor={actor} changed={changed} confirm={confirm} initialProject={route.id} />,
    setup: () => <>
      <Tabs active={setupTab} choices={setupPages} onChange={id => go("setup", id)} label="Workspace Setup sections" />
      {setupTab === "clients" && <Clients state={state} actor={actor} changed={changed} />}
      {setupTab === "staff" && <Staff state={state} actor={actor} changed={changed} />}
      {setupTab === "projects" && (route.id?.startsWith("qa:")
        ? <Configuration key={route.id} state={state} actor={actor} changed={changed} initialProject={route.id.slice(3)} back={() => go("setup", "projects")} />
        : <Projects state={state} actor={actor} changed={changed} openTeam={id => go("access", id)} openQASettings={id => go("setup", `qa:${id}`)} />)}
    </>,
    "roles-access": () => <>
      <Tabs active={accessTab} choices={accessPages} onChange={id => go("roles-access", id)} label="Roles and Access sections" />
      {accessTab === "roles" ? <RoleRules state={state} actor={actor} changed={changed} /> : <Grants state={state} actor={actor} changed={changed} confirm={confirm} />}
    </>,
    notification: () => <NotificationConfig state={state} actor={actor} changed={changed} confirm={confirm} tab={notifTab}
      tabs={notificationPages} onTabChange={id => go("notification", id)} />,
    audit: () => <Audit state={state} />,
    inbox: () => <Notifications notices={notices} openTask={openTask} changed={changed} />,
    review: () => <ReviewGuide />,
    task: () => task && TMS.can(state, actor, "view", task.project) ?
      <TaskView key={task.id} state={state} actor={actor} task={task} project={taskProject} changed={changed}
        back={() => { setRoute(route.back || { page: "board" }); window.scrollTo(0, 0); }} canQA={TMS.can(state, actor, "view QA queue", task.project)}
        edit={() => setModal({ type: "editor", project: taskProject, task })}
        remove={() => confirm(`Delete ${task.id}?`, "The task and its linked QA work will be removed. The action is audited.", () => {
          TMS.removeTask(state, actor, task); go("board"); changed("Task deleted.");
        })}
        openQA={id => go("qa", id)} openPortal={hasPortal && (admin || TMS.canPostPortalUpdate(state, actor, task)) ? id => go("portal", id) : null} /> :
      <Heading title="Task unavailable" description="This task no longer exists or is outside your access." />
  };
  const renderNav = list => list.map(([id, label, icon]) => {
    const active = page === id || (page === "task" && id === "board");
    return <button key={id} className={`nav ${active ? "active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => go(id)}>
      <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
    </button>;
  });
  const unread = notices.filter(n => !n.read).length;
  return <div id="app" className="react-workspace">
    <aside id="workspace-menu" className={`sidebar ${mobileMenu ? "menu-open" : ""}`} onKeyDown={event => {
      if (event.key === "Escape" && mobileMenu) { setMobileMenu(false); document.getElementById("menu-toggle")?.focus(); }
    }}>
      <div className="brand"><span className="brand-mark" aria-hidden="true">P</span><div><strong>Penril TMS</strong><small>Task management</small></div></div>
      <div className="sidebar-content"><span className="caption">Workspace</span><nav aria-label="Workspace">{renderNav(pages)}</nav>
        {adminPages.length > 0 && <><span className="caption">Administration</span><nav aria-label="Administration">{renderNav(adminPages)}</nav></>}
      </div>
      <footer className="sidebar-footer"><label htmlFor="change-user">Change demo user</label><div className="footer-user-controls">
        <Select id="change-user" values={availableStaff(state).map(id => [id, userLabel(id)])} value={actor} onChange={event => chooseUser(event.target.value)} />
      </div><div className="sidebar-footer-actions"><button onClick={() => go("review")}>Review guide</button><button onClick={() => chooseUser(null)}>Sign out</button></div></footer>
    </aside>
    <header className="topbar">
      <div className="topbar-start"><button id="menu-toggle" className="menu-toggle" aria-controls="workspace-menu" aria-expanded={mobileMenu}
        onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? "Close menu" : "Menu"}</button>
        <div className="crumb"><span>{adminPages.some(([id]) => id === page) ? "Administration" : "Workspace"}</span><span aria-hidden="true">/</span><strong>{navigation.find(([id]) => id === page)?.[1] || "Task details"}</strong></div>
      </div>
      <div className="topbar-actions"><button className="inbox-button" aria-current={page === "inbox" ? "page" : undefined} onClick={() => go("inbox")}>Inbox{unread > 0 && <span className="nav-count" aria-label={`${unread} unread`}>{unread}</span>}</button>
        <div className="identity"><Avatar id={actor} /><strong>{userLabel(actor)}</strong></div>
      </div>
    </header>
    <div className="workspace">
      <main>
        {(page === "board" || (page === "task" && taskListRoute?.page === "board")) && <div hidden={page !== "board"}>{views.board()}</div>}
        {page !== "board" && views[page]()}
      </main>
    </div>
    {message && <div className="workspace-toast" role="status"><span>{message}</span><button aria-label="Dismiss message" onClick={() => setMessage("")}>×</button></div>}
    {modal?.type === "choose-project" && <Dialog title="Choose a project for the new task" onClose={close}>
      <ActionForm submit="Continue" cancel={close} onSave={({ target }) => {
        TMS.requireAccess(state, actor, "create", target);
        setModal({ type: "editor", project: projects.find(item => item.id === target) });
      }}><label>Project<Select name="target" required values={[["", "Select a project"], ...projects.filter(item => item.active !== false && TMS.can(state, actor, "create", item.id))
        .map(item => [item.id, `${item.customer} · ${item.name}`])]} /></label></ActionForm>
    </Dialog>}
    {modal?.type === "editor" && <TaskEditor state={state} actor={actor} project={modal.project} task={modal.task} close={close} changed={(text, id) => { close(); changed(text); openTask(id); }} />}
    {modal?.type === "denied" && <Dialog title="403 · Access denied" onClose={close}><p>{modal.message}</p><p>The denied request was recorded in the audit trail.</p><button onClick={close}>Dismiss</button></Dialog>}
    {modal?.type === "confirm" && <Dialog title={modal.title} onClose={close}><ActionForm submit="Confirm" cancel={close} onSave={() => { modal.action(); close(); }}><p>{modal.text}</p></ActionForm></Dialog>}
  </div>;
}

function ProjectCatalogStatus({ title, catalog, children }) {
  if (!catalog.loading && !catalog.error) return children;
  return <><Heading title={title} />
    <Panel>
      {catalog.loading ? <p role="status">Loading projects…</p> : <>
        <p role="alert">{catalog.error}</p>
        <button onClick={catalog.retry}>Retry</button>
      </>}
    </Panel>
  </>;
}

function projectCounts(tasks) {
  const open = tasks.filter(task => task.status !== "Done");
  return [tasks.length, open.length, open.filter(task => task.status === "In QA" || TMS.childOf(state, task)?.outcome === "Pending").length,
    open.filter(task => task.due && task.due < state.date).length];
}
function AdminOverview({ projects, go, openProject }) {
  const tasks = state.tasks.filter(task => !task.parent);
  const counts = projectCounts(tasks);
  const labels = ["Total tasks", "Open tasks", "Under QA", "Overdue"];
  return <><Heading title="Overview" description="Track workload across all customers and projects.">
    <button className="primary" onClick={() => go("setup")}>Workspace Setup</button>
  </Heading>
    <div className="metrics">{labels.map((label, index) => <div className="metric" key={label}>
      <span className={`metric-icon ${["violet", "blue", "amber", "rose"][index]}`} aria-hidden="true">{["▦", "↗", "◇", "!"][index]}</span>
      <div><span>{label}</span><strong>{counts[index]}</strong></div>
    </div>)}</div>
    <div className="admin-overview-grid">
      <Panel title="Workload by project" className="workload"><Table columns={["Project", "Total", "Open", "Under QA", "Overdue"]} rows={projects.map(project => [project.id,
        <button className="link task-title-link" onClick={() => openProject(project.id)}>{project.name}<small>{project.customer}</small></button>,
        ...projectCounts(tasks.filter(task => task.project === project.id))])} /></Panel>
      <div>
        <Panel title="Quick actions" className="quick-links">
          {setupPages.map(([id, label]) => <button key={id} onClick={() => go("setup", id)}>{label}<span aria-hidden="true">→</span></button>)}
        </Panel>
        <Panel title="Recent activity">
          {state.audit.length ? <ol className="overview-activity">{state.audit.slice(0, 5).map((entry, i) => <li key={i}>
            <strong>{entry.action}</strong><span>{entry.target} · {nameOf(entry.actor)}</span><time dateTime={entry.at}>{formatTime(entry.at)}</time>
          </li>)}</ol> : <p>No activity recorded yet.</p>}
          <button className="link" onClick={() => go("audit")}>Open Audit Trail</button>
        </Panel>
      </div>
    </div>
  </>;
}
function ProjectBrowser({ projects, actor, openProject, openTeam }) {
  const [search, setSearch] = useState("");
  const visible = projects.filter(project => `${project.name} ${project.customer} ${project.id}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <><Heading title="Projects" description="Find a project by name, customer, or code." />
    <label className="select-control project-search">Search projects<input type="search" placeholder="Project, customer or code" value={search} onChange={event => setSearch(event.target.value)} /></label>
    {!visible.length && <p className="empty">{projects.length ? "No matching projects." : "You do not have access to any projects yet."}</p>}
    <div className="overview-actions project-cards">{visible.map(project => {
      const active = state.tasks.filter(task => task.project === project.id && !task.parent && task.status !== "Done");
      const members = Object.keys(TMS.people).filter(id => TMS.scoped(state, id, project.id));
      return <Panel key={project.id}><div className="project-card-heading"><p>{project.customer} · {project.code || project.id}</p>
        <h2>{project.name}</h2>{!TMS.projectActive(state, project) && <Badge>Inactive</Badge>}</div>
        <dl className="project-numbers"><div><dt>Open</dt><dd>{active.length}</dd></div>
          <div><dt>My tasks</dt><dd>{active.filter(task => task.assignee === actor).length}</dd></div>
          <div><dt>Team</dt><dd>{members.length}</dd></div></dl>
        <div className="project-admin-actions"><button className="primary" onClick={() => openProject(project.id)}>View tasks</button>
          {TMS.can(state, actor, "manage team", project.id) && <button onClick={() => openTeam(project.id)}>View team</button>}</div>
      </Panel>;
    })}</div>
  </>;
}
function Overview({ actor, isPM, qa, hasPortal, projects, go, openProject }) {
  const position = TMS.people[actor].position;
  const priorities = qa && ["QA", "Senior QA"].includes(position) ? [
    ["qa", "Testing Queue", "Claim unassigned work, test cases, or submit an outcome."],
    ["board", "My tasks", "Find your assignments across projects.", "mine"]
  ] : [
    ["board", "My tasks", "Find your assignments across projects.", "mine"],
    ["browse", "Projects", "See the projects you can access."],
    ...(isPM ? [["access", "Project Team", "Manage staff and roles on projects you lead."]] : []),
    ...(hasPortal ? [["portal", "Post a customer update", "Open an assigned ticket to update the customer and sync to TMS."]] : [])
  ];
  return <><Heading title={`Welcome, ${nameOf(actor)}`} description={position} />
    <div className="overview-actions role-shortcuts">{priorities.map(([page, title, explanation, id]) =>
      <button key={page} onClick={() => go(page, id)}><strong>{title}</strong><span>{explanation}</span><span className="shortcut-arrow" aria-hidden="true">→</span></button>)}</div>
    <Panel title="Projects you can view">
      <Table columns={["Client", "Project", "Access"]} rows={projects.map(p => [p.id, p.customer, <button className="link" onClick={() => openProject(p.id)}>{p.name}</button>,
        <Badge>{TMS.roleFor(state, actor, p.id) || "Read only"}</Badge>])} empty="Ask a project manager for membership or an Admin for access." />
    </Panel>
  </>;
}
function Notifications({ notices, openTask, changed }) {
  return <><Heading title="Notification inbox" description="Preview internal assignments, changes, and due-date reminders.">
    <button onClick={() => { TMS.reminders(state); changed("Due-date check completed."); }}>Run due-date check</button>
    <button onClick={() => { state.date = TMS.plus(state.date, 1); TMS.reminders(state); changed("Advanced the simulation date."); }}>Advance 1 day</button>
  </Heading><p className="callout">Simulation date {state.date}. Email and push delivery are simulated.</p>
  <Table columns={["Notification", "Task", "Delivery", "Date", "State"]} rows={notices.map(n => [n.id, <><strong>{n.wording}</strong><div className="muted">{n.detail}</div></>,
    <button className="link" onClick={() => openTask(n.task)}>{n.task}</button>, n.channels.join(" + ") + " · " + n.mode, n.date,
    n.read ? "Read" : <button onClick={() => { n.read = true; TMS.save(state); changed(); }}>Mark read</button>
  ])} /></>;
}
function ReviewGuide() {
  return <><Heading title="Prototype review guide" description="Use the demo user menu to try each workflow. Record where the next action is unclear or requires extra navigation." />
    <Table columns={["Try as", "Scenario", "Expected result"]} rows={[
      ["pm", "Ali · Project Manager", "Open Project Team, choose a managed project and add an existing person.", "Only managed teams are editable."],
      ["engineer", "Abu · Assigned engineer", "Open DEMO-7820 in Support Portal and post a customer update. Open the linked task and save an internal note.", "The customer update appears in both views. The internal note stays in TMS."],
      ["qa", "Hong · QA", "Open Testing Queue and select Task Management Rollout. Import cases, mark results, and record an outcome.", "A failed outcome reopens the parent and notifies its assignee."],
      ["viewer", "Keevan · Viewer", "Open Tasks and try the 403 preview.", "Read access does not show task mutation controls. A denied request is audited."],
      ["admin", "Raju · Super Admin", "Open the overview. Add a client and project, set a default assignee, then link a message template to a notification rule.", "The project appears in the overview. The linked template supplies notification wording."]
    ]} />
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
