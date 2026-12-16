import React, { useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import TMS from "../model.js";
import { Access, Audit, Clients, Configuration, NotificationConfig, Projects, Staff } from "./admin.jsx";
import { Portal } from "./portal.jsx";
import { QAQueue } from "./qa.jsx";
import { Assignments, Board, TaskEditor, TaskView } from "./tasks.jsx";
import { ActionForm, Avatar, Badge, Dialog, Heading, Panel, ProjectSelect, Select, Table, availableStaff, formatTime, nameOf, userLabel } from "./ui.jsx";
import "../styles.css";
import "./react.css";

const sessionKey = "tms-prototype-session";
const state = TMS.load();
TMS.reminders(state);

function savedActor() {
  try {
    const id = sessionStorage.getItem(sessionKey);
    return TMS.activeStaff(state, id) ? id : null;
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
  const [modal, setModal] = useState(null);
  const [message, setMessage] = useState("");
  const [, refresh] = useReducer(value => value + 1, 0);
  const admin = actor && TMS.can(state, actor, "configure");
  const canTeams = actor && TMS.can(state, actor, "access teams");
  const projects = state.projects.filter(p => actor && TMS.can(state, actor, "view", p.id));
  const qaProjects = projects.filter(p => TMS.can(state, actor, "view QA queue", p.id));
  const project = projects.find(p => p.id === projectId) || projects[0];
  const hasPortal = admin || (actor && state.portal.tickets.some(link => {
    const task = state.tasks.find(t => t.id === link.task);
    return task && TMS.canPostPortalUpdate(state, actor, task);
  }));

  function chooseUser(id) {
    if (id && !TMS.activeStaff(state, id)) return;
    storeActor(id); setActor(id); setRoute({ page: "home" }); setProject(""); setModal(null); setMessage("");
  }
  function go(page, id = null) {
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
      else setRoute({ page: "task", id, back: route.page === "task" ? route.back : route });
    });
  }
  function openProject(id) {
    guarded(() => { TMS.requireAccess(state, actor, "view", id); setProject(id); go("board"); });
  }
  const close = () => setModal(null);
  const confirm = (title, text, action) => setModal({ type: "confirm", title, text, action });

  if (!actor) return <Login signIn={chooseUser} />;
  const pages = [
    ["home", "Overview", "⌂"], ["browse", "Browse projects", "▧"], ["board", "Project board", "▦"], ["assignments", "My assignments", "✓"],
    ...(qaProjects.length ? [["qa", "QA Queue", "◇"]] : []), ...(hasPortal ? [["portal", "Support Portal", "◫"]] : []),
    ["inbox", "Notifications", "♧"], ["review", "Review guide", "☷"]
  ];
  const adminPages = [
    ...(admin ? [["clients", "Clients", "◈"], ["projects", "Manage projects", "▧"]] : []),
    ...(canTeams ? [["access", "Project teams", "♙"]] : []),
    ...(admin ? [["staff", "Staff access", "◉"], ["notification-settings", "Notification settings", "♧"], ["settings", "QA settings", "⚙"], ["audit", "Audit trail", "▤"]] : [])
  ];
  const notices = state.outbox.filter(n => {
    if (n.recipient !== actor) return false;
    const task = state.tasks.find(t => t.id === n.task);
    const scope = n.project ?? task?.project ?? n.task.slice(0, n.task.lastIndexOf("-"));
    return (TMS.scoped(state, actor, scope) || TMS.explicitRead(state, actor, scope)) &&
      (!task?.parent || TMS.can(state, actor, "view QA queue", scope));
  });
  const page = route.page === "task" || [...pages, ...adminPages].some(([id]) => id === route.page) ? route.page : "home";
  const task = page === "task" && state.tasks.find(t => t.id === route.id);
  const taskProject = task && state.projects.find(p => p.id === task.project);
  const resetBoardProject = id => { setProject(id); go("board"); };
  const views = {
    home: () => admin ? <AdminOverview projects={projects} go={go} openProject={openProject} /> :
      <Overview actor={actor} isPM={canTeams} qa={qaProjects.length} hasPortal={hasPortal} projects={projects} go={go} openProject={openProject} />,
    browse: () => <ProjectBrowser projects={projects} actor={actor} openProject={openProject} openTeam={id => go("access", id)} />,
    board: () => <Board key={project?.id} state={state} actor={actor} project={project} openTask={openTask}
      onNew={() => guarded(() => { TMS.requireAccess(state, actor, "create", project.id); setModal({ type: "editor", project }); })}
      onDenied={() => guarded(() => TMS.requireAccess(state, actor, "view", state.projects.find(p => !TMS.can(state, actor, "view", p.id))?.id || "DEMO-RESTRICTED"))} />,
    assignments: () => <Assignments state={state} actor={actor} projects={projects} openTask={openTask} openProject={openProject} />,
    qa: () => <QAQueue state={state} actor={actor} projects={qaProjects} selected={route.id} onSelect={id => go("qa", id)} changed={changed} openTask={openTask} />,
    portal: () => <Portal state={state} actor={actor} ticketId={route.id} selectTicket={id => setRoute({ page: "portal", id })} changed={changed} openTask={openTask} />,
    access: () => <Access key={route.id || "all"} state={state} actor={actor} changed={changed} confirm={confirm} initialProject={route.id} />,
    clients: () => <Clients state={state} actor={actor} changed={changed} />,
    projects: () => <Projects state={state} actor={actor} changed={changed} openTeam={id => go("access", id)} openQASettings={id => go("settings", id)} />,
    staff: () => <Staff state={state} actor={actor} changed={changed} />,
    settings: () => <Configuration key={route.id || "all"} state={state} actor={actor} changed={changed} initialProject={route.id} />,
    "notification-settings": () => <NotificationConfig state={state} actor={actor} changed={changed} confirm={confirm} />,
    audit: () => <Audit state={state} />,
    inbox: () => <Notifications notices={notices} openTask={openTask} changed={changed} />,
    review: () => <ReviewGuide />,
    task: () => task && TMS.can(state, actor, "view", task.project) ?
      <TaskView key={task.id} state={state} actor={actor} task={task} project={taskProject} changed={changed}
        back={() => setRoute(route.back || { page: "board" })} canQA={TMS.can(state, actor, "view QA queue", task.project)}
        edit={() => setModal({ type: "editor", project: taskProject, task })}
        remove={() => confirm(`Delete ${task.id}?`, "The task and its linked QA work will be removed. The action is audited.", () => {
          TMS.removeTask(state, actor, task); go("board"); changed("Task deleted.");
        })}
        openQA={id => go("qa", id)} openPortal={hasPortal && (admin || TMS.canPostPortalUpdate(state, actor, task)) ? id => go("portal", id) : null} /> :
      <Heading title="Task unavailable" description="This task no longer exists or is outside your access." />
  };
  const renderNav = list => list.map(([id, label, icon]) => <button key={id} className={`nav ${page === id ? "active" : ""}`} aria-current={page === id ? "page" : undefined} onClick={() => go(id)}>
    <span className="nav-icon" aria-hidden="true">{icon}</span>{label}{id === "inbox" && notices.some(n => !n.read) && <span className="nav-count">{notices.filter(n => !n.read).length}</span>}
  </button>);
  return <div id="app" className="react-workspace">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">✓</span><div><strong>TMS</strong><small>Penril workspace</small></div></div>
      <div className="sidebar-content"><span className="caption">WORKSPACE</span><nav aria-label="Workspace">{renderNav(pages)}</nav>
        {adminPages.length > 0 && <><span className="caption">ADMINISTRATION</span><nav aria-label="Administration">{renderNav(adminPages)}</nav></>}
      </div>
      <footer className="sidebar-footer"><label htmlFor="change-user">Change demo user</label><div className="footer-user-controls">
        <Select id="change-user" values={availableStaff(state).map(id => [id, userLabel(id)])} value={actor} onChange={event => chooseUser(event.target.value)} />
        <button className="footer-sign-out" onClick={() => chooseUser(null)}>Sign out</button>
      </div></footer>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="crumb">Workspace <span>/</span> <strong>{[...pages, ...adminPages].find(([id]) => id === page)?.[1] || "Task details"}</strong></div>
        <div className="identity"><Avatar id={actor} /><strong>{userLabel(actor)}</strong></div></header>
      <main>
        {page === "board" && project && <label className="select-control board-project-picker">Project<ProjectSelect projects={projects} value={project.id} onChange={event => resetBoardProject(event.target.value)} /></label>}
        {views[page]()}
      </main>
    </div>
    {message && <div className="workspace-toast" role="status"><span>{message}</span><button aria-label="Dismiss message" onClick={() => setMessage("")}>×</button></div>}
    {modal?.type === "editor" && <TaskEditor state={state} actor={actor} project={modal.project} task={modal.task} close={close} changed={(text, id) => { close(); changed(text); openTask(id); }} />}
    {modal?.type === "denied" && <Dialog title="403 · Access denied" onClose={close}><p>{modal.message}</p><p>The denied request was recorded in the audit trail.</p><button onClick={close}>Dismiss</button></Dialog>}
    {modal?.type === "confirm" && <Dialog title={modal.title} onClose={close}><ActionForm submit="Confirm" cancel={close} onSave={() => { modal.action(); close(); }}><p>{modal.text}</p></ActionForm></Dialog>}
  </div>;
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
  return <><Heading title="Super Admin overview" description="Check workload and overdue tasks across projects." />
    <div className="metrics">{labels.map((label, index) => <div className="metric" key={label}><div><span>{label}</span><strong>{counts[index]}</strong></div></div>)}</div>
    <Panel title="Quick actions"><div className="project-admin-actions">
      {[["clients", "Manage clients"], ["projects", "Manage projects"], ["staff", "Manage staff"], ["access", "Manage teams"], ["notification-settings", "Notification settings"]].map(([page, label]) =>
        <button key={page} onClick={() => go(page)}>{label}</button>)}
    </div></Panel>
    <Panel title="Workload by project"><Table columns={["Project", ...labels]} rows={projects.map(project => [project.id,
      <button className="link" onClick={() => openProject(project.id)}>{project.name}</button>, ...projectCounts(tasks.filter(task => task.project === project.id))])} /></Panel>
    <Panel title="Recent activity"><Table columns={["Time", "Actor", "Action", "Target"]} rows={state.audit.slice(0, 5).map((entry, i) =>
      [i, formatTime(entry.at), nameOf(entry.actor), entry.action, entry.target])} />
      <button onClick={() => go("audit")}>Open audit trail</button></Panel>
  </>;
}
function ProjectBrowser({ projects, actor, openProject, openTeam }) {
  return <><Heading title="Browse projects" description="Open a project’s tasks or manage its team." />
    <div className="overview-actions">{projects.map(project => {
      const active = state.tasks.filter(task => task.project === project.id && !task.parent && task.status !== "Done");
      const members = Object.keys(TMS.people).filter(id => TMS.scoped(state, id, project.id));
      return <Panel key={project.id} title={project.name}><p>{project.customer} · {project.id}</p>
        <p>{active.length} open · {active.filter(task => task.assignee === actor).length} assigned to you · {members.length} team members</p>
        {!TMS.projectActive(state, project) && <Badge>Inactive</Badge>}
        <div className="project-admin-actions"><button className="primary" onClick={() => openProject(project.id)}>View tasks</button>
          {TMS.can(state, actor, "manage team", project.id) && <button onClick={() => openTeam(project.id)}>View team</button>}</div>
      </Panel>;
    })}</div>
  </>;
}
function Overview({ actor, isPM, qa, hasPortal, projects, go, openProject }) {
  const position = TMS.people[actor].position;
  const priorities = qa && ["QA", "Senior QA"].includes(position) ? [
    ["qa", "Open QA Queue", "Claim unassigned work, test each case, or submit an outcome."],
    ["assignments", "Review my assignments", "Find your work across clients and projects."]
  ] : [
    ["assignments", "Review my assignments", "Find your work across clients and projects."],
    ["board", "Open a project board", "See current tasks, owners and progress."],
    ...(isPM ? [["access", "Manage project teams", "Add existing staff or change roles on projects you lead."]] : []),
    ...(hasPortal ? [["portal", "Post a customer update", "Open an assigned ticket to update the customer and sync to TMS."]] : [])
  ];
  return <><Heading title={`Welcome, ${nameOf(actor)}`} description={position} />
    <div className="overview-actions">{priorities.map(([page, title, explanation]) => <Panel key={page} title={title}><p>{explanation}</p><button className="primary" onClick={() => go(page)}>{title}</button></Panel>)}</div>
    <Panel title="Projects you can view">
      <Table columns={["Client", "Project", "Access"]} rows={projects.map(p => [p.id, p.customer, <button className="link" onClick={() => openProject(p.id)}>{p.name}</button>,
        <Badge>{TMS.roleFor(state, actor, p.id) || "Read only"}</Badge>])} empty="Ask a project manager for membership or an Admin for access." />
    </Panel>
  </>;
}
function Notifications({ notices, openTask, changed }) {
  return <><Heading title="Notifications" description="Preview internal assignments, changes, and due-date reminders.">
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
      ["pm", "Ali · Project Manager", "Open Project teams, choose a managed project and add an existing person.", "Only managed teams are editable."],
      ["engineer", "Abu · Assigned engineer", "Open DEMO-7820 in Support Portal and post a customer update. Open the linked task and save an internal note.", "The customer update appears in both views. The internal note stays in TMS."],
      ["qa", "Hong · QA", "Open the Task Management Rollout QA queue. Import cases, mark results, and record an outcome.", "A failed outcome reopens the parent and notifies its assignee."],
      ["viewer", "Keevan · Viewer", "Open the project board and try 403 preview.", "Read access does not show task mutation controls. A denied request is audited."],
      ["admin", "Raju · Super Admin", "Open the overview. Add a client and project, set a default assignee, then link a message template to a notification rule.", "The project appears in the overview. The linked template supplies notification wording."]
    ]} />
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
