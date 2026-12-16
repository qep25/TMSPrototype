import React, { useState } from "react";
import TMS from "../model.js";
import { ActionForm, AssigneeSelect, Badge, Heading, Panel, ProjectSelect, Status, Table, Tabs, nameOf } from "./ui.jsx";
import { ProgressEditor, ProgressHistory } from "./tasks.jsx";

export const sla = {
  Critical: ["15 minutes", "2 hours"],
  High: ["30 minutes", "8 hours"],
  Medium: ["5 hours", "2 business days"],
  Low: ["1 business day", "5 business days"]
};

export function Portal({ state, actor, ticketId, selectTicket, changed, openTask }) {
  const admin = TMS.can(state, actor, "configure");
  const tasks = new Map(state.tasks.map(task => [task.id, task]));
  const tickets = state.portal.tickets.filter(link => admin || (tasks.has(link.task) && TMS.canPostPortalUpdate(state, actor, tasks.get(link.task))));
  const [tab, setTab] = useState("tickets");
  const selected = tickets.find(link => link.ticket === ticketId);
  return <>
    <Heading title="Support Portal demo" description="Review linked tickets and simulate updates customers would receive." />
    <Tabs active={tab} onChange={setTab} label="Support Portal views" choices={[
      ["tickets", "Tickets"], ["workflow", "Process & SLA"], ...(admin ? [["requests", "Service requests"]] : [])
    ]} />
    {tab === "tickets" && (selected ?
      <Ticket key={selected.ticket} state={state} actor={actor} link={selected} task={tasks.get(selected.task)} changed={changed} openTask={openTask} goBack={() => selectTicket(null)} /> :
      <Panel title={admin ? "Linked tickets" : "My linked tickets"}><Table columns={["Ticket", "Customer and project", "Issue", "TMS status"]} rows={tickets.map(link => {
        const task = tasks.get(link.task);
        const project = state.projects.find(p => p.id === link.project);
        return [link.ticket, <button className="link" onClick={() => selectTicket(link.ticket)}>{link.ticket}</button>,
          `${project?.customer} / ${project?.name}`, task?.title || "Linked task deleted", task ? <Status value={task.status} /> : "Unavailable"];
      })} empty={admin ? "Create a linked task under Service requests." : "No tickets are linked to tasks assigned to you."} /></Panel>)}
    {tab === "workflow" && <Workflow />}
    {tab === "requests" && admin && <ServiceRequests state={state} actor={actor} changed={changed} openTask={openTask} />}
  </>;
}
function Ticket({ state, actor, link, task, changed, openTask, goBack }) {
  const [revision, reset] = useState(0);
  if (!task) return <Panel title="Linked task unavailable"><p>The task linked to {link.ticket} was deleted.</p><button onClick={goBack}>Back to tickets</button></Panel>;
  const project = state.projects.find(p => p.id === task.project);
  const updates = (task.progressUpdates || []).filter(update => update.channel === "portal");
  const severity = link.severity || "Medium";
  const [response, resolution] = sla[severity];
  return <><button className="link back-link" onClick={goBack}>Back to tickets</button>
    <Panel title={task.title}>
      <p>{project.customer} · {link.ticket}</p>
      <div className="case-summary"><Badge>{severity} severity</Badge><Badge>Respond in {response}</Badge><Badge>Resolve in {resolution}</Badge><span>Illustrative SLA targets</span></div>
      <p>Assigned engineer · {nameOf(task.assignee)}</p>
      <button onClick={() => openTask(task.id)}>Open linked TMS task</button>
    </Panel>
    <Panel title="Customer conversation">
      <p className="audience customer">Customer-facing · posts here also appear on the linked TMS task</p>
      {TMS.canPostPortalUpdate(state, actor, task) && state.portal.approved.includes(task.project) &&
        <ProgressEditor key={revision} state={state} actor={actor} task={task} channel="portal" changed={message => { changed(message); reset(value => value + 1); }} />}
      {TMS.canPostPortalUpdate(state, actor, task) && !state.portal.approved.includes(task.project) && <p>Ask an Admin to approve this project for the Portal demo before posting.</p>}
      <ProgressHistory updates={updates} empty="No customer-facing messages have been posted." />
    </Panel>
  </>;
}
function Workflow() {
  return <><Panel title="Ticket handling">
    <ol className="workflow-steps">
      <li><strong>Triage and assign.</strong> Support links the customer ticket to a TMS task and assigns an engineer.</li>
      <li><strong>Send the first reply.</strong> The engineer responds in Support Portal within SLA. Request information if needed.</li>
      <li><strong>Investigate and keep both audiences informed.</strong> Send customer updates from Support Portal. Use TMS for internal notes, QA, and handover.</li>
      <li><strong>Send the final resolution.</strong> Share the confirmed findings and resolution with the customer. Follow up before requesting closure.</li>
      <li><strong>Close the linked task.</strong> TMS checks the project QA rule when a close request arrives. If QA blocks closure, the task stays open.</li>
    </ol>
  </Panel><Panel title="Response and resolution targets">
    <Table columns={["Severity", "First response", "Resolution"]} rows={Object.entries(sla).map(([severity, [response, resolution]]) => [severity, severity, response, resolution])} />
    <p>Targets are shown for review. The demo does not run an SLA timer or calculate business days.</p>
  </Panel></>;
}
function ServiceRequests({ state, actor, changed, openTask }) {
  const [project, setProject] = useState(state.projects[0]?.id);
  const [response, setResponse] = useState("");
  const [formVersion, reset] = useState(0);
  const announce = (result, verb) => {
    const message = result.replay ? `Replay succeeded · ${result.link.task}` : `${result.link.task} ${verb}.`;
    setResponse(message); changed(message);
  };
  const replay = (link, close) => {
    try { announce(close ? TMS.closePortalTask(state, actor, link.ticket) : TMS.createPortalTask(state, actor, link), close ? "closed" : "linked"); }
    catch (error) { setResponse(error.message); changed(); }
  };
  return <>
    <Panel title="Simulate create and close"><p>These requests use a local service simulation. Create replays use the existing ticket link, and a blocked close leaves the task open.</p>
      {response && <p className="callout" role="status">{response}</p>}
      <div className="form-grid">
        <ActionForm key={formVersion} submit="Send create request" onSave={(values, data) => {
          announce(TMS.createPortalTask(state, actor, { ...values, testing: data.has("testing") }), "created and linked"); reset(v => v + 1);
        }}>
          <h3>Create linked task</h3>
          <label>Ticket ID<input name="ticket" placeholder="DEMO-9001" required maxLength={80} /></label>
          <label>Project<ProjectSelect name="project" value={project} projects={state.projects} onChange={event => setProject(event.target.value)} /></label>
          <label>Task title<input name="title" maxLength={120} required /></label>
          <label>Description<textarea name="description" rows={2} /></label>
          <label>Assignee<AssigneeSelect key={project} name="assignee" state={state} project={project} defaultValue={TMS.defaultAssignee(state, project)} /></label>
          <label>Due date<input type="date" name="due" defaultValue={state.date} required /></label>
          <label className="check"><input type="checkbox" name="testing" /> Needs testing</label>
        </ActionForm>
        <ActionForm submit="Send close request" onSave={({ ticket }) => announce(TMS.closePortalTask(state, actor, ticket), "closed")}>
          <h3>Close linked task</h3><label>Ticket ID<input name="ticket" placeholder="DEMO-9001" required maxLength={80} /></label>
          <p>TMS validates the ticket’s project scope and current QA result.</p>
        </ActionForm>
      </div>
    </Panel>
    <Panel title="Saved ticket links"><Table columns={["Ticket", "TMS task", "Close request", "Replay"]} rows={state.portal.tickets.map(link => [
      link.ticket, link.ticket, <button className="link" onClick={() => openTask(link.task)}>{link.task}</button>, link.closed ? "Succeeded" : "Open",
      <div className="inline"><button onClick={() => replay(link, false)}>Replay create</button>{link.closed && <button onClick={() => replay(link, true)}>Replay close</button>}</div>
    ])} /></Panel>
    <Panel title="Service scope"><ActionForm submit="Save approved projects" onSave={(_, data) => {
      TMS.savePortalScope(state, actor, data.getAll("approved")); changed("Portal project scope saved.");
    }}><div className="form-grid">{state.projects.map(p => <label key={p.id} className="check"><input type="checkbox" name="approved" value={p.id} defaultChecked={state.portal.approved.includes(p.id)} /> {p.customer} · {p.name}</label>)}</div></ActionForm></Panel>
  </>;
}
