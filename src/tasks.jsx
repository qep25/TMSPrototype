import React, { useState } from "react";
import TMS from "../model.js";
import { projectApiEnabled, useProjectTasks } from "./projects-api.js";
import { ActionForm, AssigneeSelect, Avatar, Badge, Dialog, Heading, Panel, Select, Status, Table, Tabs, formatDate, formatTime, nameOf } from "./ui.jsx";

export function Board({ state, actor, projects, project, onProjectChange, initialMine, openTask, onNew, onDenied }) {
  const [layout, setLayout] = useState("list");
  const [search, setSearch] = useState("");
  const [ownership, setOwnership] = useState(initialMine ? "mine" : "all");
  const [priority, setPriority] = useState("");
  const [mobileLane, setMobileLane] = useState("To do");
  const [taskStatus, setTaskStatus] = useState("");
  const [page, setPage] = useState(0);
  const [taskPreview, setTaskPreview] = useState(null);
  const live = projectApiEnabled && !!project;
  const taskPage = useProjectTasks(actor, project?.id, {
    page, status: taskStatus, assignee: ownership === "mine" ? actor : "", priority, search: search.trim(),
  });
  if (!projects.length) return <Heading title="Tasks" description="Ask your project manager for access to a project." />;
  const projectById = new Map(projects.map(item => [item.id, item]));
  const query = search.trim().toLowerCase();
  const filtered = live ? (taskPage.data?.items ?? []).map(task => ({
    ...task, project: task.projectId, assignee: task.assigneeId, due: task.dueDate,
  })) : state.tasks.filter(task => {
    const context = projectById.get(task.project);
    return context && (!project || task.project === project.id) && (!priority || task.priority === priority) &&
      (ownership === "mine" ? task.assignee === actor && (!task.parent || TMS.can(state, actor, "view QA queue", task.project)) : !task.parent) &&
      [task.id, task.title, nameOf(task.assignee), context.customer, context.name].join(" ").toLowerCase().includes(query);
  }).sort((a, b) => TMS.priorities.indexOf(b.priority) - TMS.priorities.indexOf(a.priority) || (a.due || "").localeCompare(b.due || ""));
  const creatable = projects.filter(item => item.active !== false && TMS.can(state, actor, "create", item.id));
  const canCreate = !live && (project ? creatable.some(item => item.id === project.id) : creatable.length > 0);
  const total = live ? taskPage.data?.totalItems : filtered.length;
  const chooseTask = task => live ? setTaskPreview(task) : openTask(task.id);
  const assigneeName = task => live ? task.assigneeName || "Unassigned" : nameOf(task.assignee);
  const activeLane = live && taskStatus ? taskStatus : mobileLane;
  return <>
    <Heading title="Tasks" description={project && !TMS.projectActive(state, project) ? "Inactive project · Tasks are available for review." : "Find and track work across your projects."}>
      {canCreate && <button className="primary" onClick={() => onNew(project)}>New task</button>}
    </Heading>
    <div className="task-controls">
      <label className="select-control">Project<Select values={[["", "All accessible projects"], ...projects.map(item => [item.id, item.customer + " · " + item.name])]}
        value={project?.id || ""} onChange={event => { onProjectChange(event.target.value); setPage(0); }} /></label>
      <label className="select-control">Search tasks<input type="search" placeholder="Title, ID or assignee" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} /></label>
      <label className="select-control">Priority<Select values={[["", "All priorities"], ...TMS.priorities]} value={priority} onChange={event => { setPriority(event.target.value); setPage(0); }} /></label>
      {live && <label className="select-control">Status filter<Select values={[["", "All statuses"], ...TMS.statuses]} value={taskStatus}
        onChange={event => { setTaskStatus(event.target.value); setPage(0); }} /></label>}
    </div>
    {projectApiEnabled && <p className="task-api-note muted">{live
      ? "Read-only tasks from the mock API. Choose All accessible projects for the local demo workflows."
      : "Showing local demo tasks. Select a project to load its tasks from the mock API."}</p>}
    <div className="toolbar task-toolbar">
      <Tabs active={ownership} choices={[["all", "All tasks"], ["mine", "My tasks"]]} onChange={value => { setOwnership(value); setPage(0); }} label="Task ownership" />
      <span className="task-result-count" role="status">{total != null && `${total} ${total === 1 ? "task" : "tasks"}`}</span>
      <Tabs active={layout} choices={[["list", "List"], ["board", "Board"]]} onChange={setLayout} label="Task layout" />
    </div>
    {live && taskPage.loading ? <p className="empty" role="status">Loading tasks…</p> : live && taskPage.error ? <Panel>
      <p role="alert">{taskPage.error}</p><button onClick={taskPage.retry}>Retry</button>
    </Panel> : <>
    {layout === "board" && (!live || !taskStatus) && <label className="select-control mobile-lane-picker">Task status
      <Select values={TMS.statuses.map(status => [status, status + " (" + filtered.filter(task => task.status === status).length + ")"])}
        value={mobileLane} onChange={event => setMobileLane(event.target.value)} />
    </label>}
    {layout === "list" ? <Table columns={["Task", "Project", "Priority", "Assignee", "Status", "Due"]} rows={filtered.map(task => [
      task.id, <button className="link task-title-link" onClick={() => chooseTask(task)}><small>{task.id}</small>{task.title}</button>,
      <div className="table-project">{projectById.get(task.project).name}<small>{projectById.get(task.project).customer}</small></div>,
      <Badge tone={task.priority.toLowerCase()}>{task.priority}</Badge>, assigneeName(task), <Status value={task.status} />, formatDate(task.due)
    ])} empty="No matching tasks." /> : !filtered.length && live ? <p className="empty">No matching tasks.</p> : <div className="board">
      {TMS.statuses.map((status, index) => {
        const items = filtered.filter(task => task.status === status);
        return <section className={"lane" + (status === activeLane ? " mobile-lane-active" : "")} key={status}>
          <header><span className={"status-dot status-" + index} /><h2>{status}</h2><span className="lane-count">{items.length}</span></header>
          {items.length ? items.map(task => {
            const qa = live ? null : TMS.childOf(state, task);
            return <button className="task-card" key={task.id} onClick={() => chooseTask(task)}>
              <span className="card-top"><span className="task-id">{task.id}</span><Badge tone={task.priority.toLowerCase()}>{task.priority}</Badge></span>
              <strong className="task-title">{task.title}</strong>
              {!project && <small className="task-project">{projectById.get(task.project).name}</small>}
              {qa && <span className="qa-tag">QA {qa.outcome.toLowerCase()}</span>}
              <span className="card-footer"><span>{formatDate(task.due)}</span><Avatar id={task.assignee} /></span>
            </button>;
          }) : <p className="empty">No tasks</p>}
        </section>;
      })}
    </div>}
    {live && taskPage.data?.totalPages > 1 && <div className="pagination">
      <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</button>
      <span>Page {page + 1} of {taskPage.data.totalPages}</span>
      <button disabled={page + 1 >= taskPage.data.totalPages} onClick={() => setPage(page + 1)}>Next page</button>
    </div>}
    </>}
    {taskPreview && <Dialog title={taskPreview.title} onClose={() => setTaskPreview(null)}>
      <p>{taskPreview.id} · {project?.name}</p>
      <dl>
        <div><dt>Status</dt><dd><Status value={taskPreview.status} /></dd></div>
        <div><dt>Priority</dt><dd>{taskPreview.priority}</dd></div>
        <div><dt>Assignee</dt><dd>{assigneeName(taskPreview)}</dd></div>
        <div><dt>Due date</dt><dd>{formatDate(taskPreview.due)}</dd></div>
      </dl>
    </Dialog>}
    <div className="minor-actions"><button className="link" onClick={onDenied}>Try 403 preview</button></div>
  </>;
}

export function TaskEditor({ state, actor, project, task, changed, close }) {
  const canFlag = TMS.can(state, actor, "needs testing", project.id);
  return <Dialog title={task ? "Edit " + task.id : "Create a task"} onClose={close}>
    <ActionForm submit={task ? "Save changes" : "Create task"} cancel={close} onSave={(values, data) => {
      const saved = TMS.saveTask(state, actor, project.id, { ...values, testing: canFlag ? data.has("testing") : !!task?.testing }, task);
      changed(task ? "Changes saved." : "Task created.", saved.id);
    }}>
      <p className="muted">{project.customer} · {project.name}</p>
      <label>Title<input name="title" defaultValue={task?.title} maxLength={120} required autoFocus /></label>
      <label>Description<textarea name="description" rows={3} defaultValue={task?.description} /></label>
      <div className="form-grid">
        <label>Assignee<AssigneeSelect state={state} project={project.id} name="assignee" defaultValue={task?.assignee ?? TMS.defaultAssignee(state, project.id)} required /></label>
        <label>Due date<input type="date" name="due" defaultValue={task?.due || state.date} required /></label>
        <label>Status<Select name="status" values={TMS.statuses} defaultValue={task?.status || "To do"} /></label>
        <label>Priority<Select name="priority" values={TMS.priorities} defaultValue={task?.priority || "Medium"} /></label>
      </div>
      {canFlag && <label className="check callout"><input type="checkbox" name="testing" defaultChecked={task?.testing} /> Needs testing · create one linked QA subtask</label>}
    </ActionForm>
  </Dialog>;
}
export function ProgressHistory({ updates, empty }) {
  return updates.length ? <ol className="progress-history">{updates.map(update => <li key={update.id}>
    <div className="context-row"><strong>{update.type}</strong><Badge>{update.progress}%</Badge></div>
    <small>{nameOf(update.actor)} · {formatTime(update.at)}</small>
    <p className="description">{update.message}</p>
  </li>)}</ol> : <p className="empty">{empty}</p>;
}
export function ProgressEditor({ state, actor, task, channel, changed }) {
  const current = task.progressUpdates?.find(entry => entry.channel === channel);
  const customer = channel === "portal";
  return <ActionForm className="progress-editor" submit={customer ? "Post customer update" : "Save internal update"} onSave={values => {
    TMS.addProgressUpdate(state, actor, task.id, { ...values, channel });
    changed(customer ? "Customer update posted in the demo and synced to TMS." : "Internal update saved.");
  }}>
    <label>Progress (%)<input name="progress" type="number" min={0} max={100} step={1} defaultValue={current?.progress ?? 0} required /></label>
    {customer && <label>Update type<Select name="type" values={TMS.portalUpdateTypes} /></label>}
    <label>{customer ? "Customer message" : "Internal note"}<textarea name="message" placeholder={customer ? "Explain the current status or what the customer should do next." : "Record findings, work in progress, or the next step."} rows={3} required /></label>
  </ActionForm>;
}
export function TaskView({ state, actor, task, project, canQA, back, edit, remove, openPortal, openQA, changed }) {
  const [tab, setTab] = useState("details");
  const [revision, setRevision] = useState(0);
  const ticket = state.portal.tickets.find(link => link.task === task.id);
  const child = TMS.childOf(state, task);
  const updates = task.progressUpdates || [];
  const canEdit = TMS.can(state, actor, "edit", project.id);
  return <>
    <button className="link back-link" onClick={back}>Back to tasks</button>
    <div className="project-label">{project.customer} / {project.name} · {task.id}</div>
    <Heading title={task.title} description={ticket ? `Linked to Support Portal ticket ${ticket.ticket}` : "Internal project task"}>
      {canEdit && <button className="primary" onClick={edit}>Edit task</button>}
      {TMS.can(state, actor, "delete", project.id) && <button className="danger" onClick={remove}>Delete task</button>}
    </Heading>
    <Tabs label="Task view" active={tab} onChange={setTab} choices={[["details", "Overview"], ["internal", "Internal updates"], ...(ticket ? [["portal", "Customer updates"]] : []), ...(child ? [["testing", "Testing"]] : []), ["activity", "Activity"]]} />
    {tab === "details" && <Panel title="Task details">
      <dl><div><dt>Status</dt><dd><Status value={task.status} /></dd></div><div><dt>Assignee</dt><dd>{nameOf(task.assignee)}{task.assignee && !TMS.scoped(state, task.assignee, task.project) ? " · Former team member" : ""}</dd></div><div><dt>Due date</dt><dd>{formatDate(task.due)}</dd></div><div><dt>Priority</dt><dd>{task.priority}</dd></div></dl>
      {task.description && <p className="description">{task.description}</p>}
      {child && <div className="callout">Linked QA outcome <Status value={child.outcome} /> {canQA && <button className="link" onClick={() => openQA(child.id)}>Open QA work</button>}</div>}
      {ticket && openPortal && <button onClick={() => openPortal(ticket.ticket)}>Open linked Portal ticket</button>}
    </Panel>}
    {tab === "internal" && <Panel title="Internal progress">
      <p className="audience internal">Internal only · visible to eligible Penril staff</p>
      {canEdit && <ProgressEditor key={revision} state={state} actor={actor} task={task} channel="internal" changed={message => { changed(message); setRevision(previous => previous + 1); }} />}
      <ProgressHistory updates={updates.filter(entry => entry.channel === "internal")} empty="No internal updates yet." />
    </Panel>}
    {tab === "portal" && <Panel title="Customer updates">
      <p className="audience customer">Customer-facing · synced from Support Portal</p>
      {openPortal && <button onClick={() => openPortal(ticket.ticket)}>Open Portal ticket</button>}
      <ProgressHistory updates={updates.filter(entry => entry.channel === "portal")} empty="No customer updates have been posted." />
    </Panel>}
    {tab === "testing" && child && <Panel title="Testing progress">
      <p>Overall outcome <Status value={child.outcome} /></p>
      {canQA && <><p>{TMS.testCaseSummary(child).total} test cases · {nameOf(child.assignee)}</p><button onClick={() => openQA(child.id)}>Open testing details</button></>}
    </Panel>}
    {tab === "activity" && <Panel title="Task activity">
      <Table columns={["Time", "Actor", "Action"]} rows={state.audit.filter(entry => entry.result === "OK" &&
        (entry.target === task.id || (canQA && child && entry.target === child.id))).map((entry, index) => [
        index, formatTime(entry.at), nameOf(entry.actor), entry.action,
      ])} />
    </Panel>}
  </>;
}
