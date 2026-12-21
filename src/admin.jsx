import React, { useState } from "react";
import TMS from "../model.js";
import { ActionForm, Badge, Dialog, Heading, Panel, ProjectSelect, Select, Table, Tabs, availableStaff, formatTime, nameOf, userLabel } from "./ui.jsx";

export function Access({ state, actor, changed, confirm, initialProject }) {
  const managed = state.projects.filter(p => TMS.can(state, actor, "manage team", p.id));
  const [editor, setEditor] = useState(null);
  const [selected, setSelected] = useState(initialProject || managed[0]?.id || "");
  const project = managed.find(p => p.id === selected) || managed[0];
  const members = Object.keys(TMS.people).filter(id => project && TMS.scoped(state, id, project.id));
  const eligible = availableStaff(state).filter(id => !members.includes(id));
  const close = () => setEditor(null);
  return <><Heading title="Project Team" description="Manage team members, project roles, and the default task assignee.">
    {project && <button className="primary" onClick={() => setEditor("member")} disabled={!eligible.length}>Add a team member</button>}
  </Heading>
    {!project && <p className="empty">There are no projects you can manage.</p>}
    {project && <>
      <Panel className="team-context"><label className="select-control">Project<ProjectSelect projects={managed} value={project.id} onChange={event => setSelected(event.target.value)} /></label>
        <div><span className="muted">Default task assignee</span><strong>{nameOf(TMS.defaultAssignee(state, project.id))}</strong></div>
        <button onClick={() => setEditor("assignee")}>Change assignee</button>
      </Panel>
      {editor === "member" && <Dialog title="Add a team member" onClose={close}>
        <ActionForm submit="Add to project" cancel={close} onSave={values => { TMS.addTeamMember(state, actor, project.id, values.member); close(); changed("Team member added."); }}>
          <p>{project.customer} · {project.name}</p>
          <label>Existing Penril staff<Select name="member" required values={[["", eligible.length ? "Select a person" : "No eligible staff available"], ...eligible.map(id => [id, userLabel(id)])]} /></label>
          <p>New members receive the default role for their position.</p>
        </ActionForm>
      </Dialog>}
      {editor === "assignee" && <Dialog title="Default task assignee" onClose={close}>
        <ActionForm submit="Save default assignee" cancel={close} onSave={values => {
          TMS.saveDefaultAssignee(state, actor, project.id, values.assignee); close(); changed("Default assignee saved.");
        }}>
          <label>Default assignee<Select name="assignee" defaultValue={TMS.defaultAssignee(state, project.id)} values={[["", "No default"], ...members.filter(id => TMS.activeStaff(state, id)).map(id => [id, userLabel(id)])]} /></label>
        </ActionForm>
      </Dialog>}
      <Panel title={`${project.name} team`}>
        <ActionForm key={project.id + members.join(":")} submit="Save roles" onSave={values => { TMS.saveTeamRoles(state, actor, project.id, values); changed("Team roles saved."); }}>
          <div className="project-role-groups">{["PM", "Member", "QA", "Viewer", "Admin", ...Object.keys(state.customRoles)].filter(role =>
            ["PM", "Member", "QA", "Viewer"].includes(role) || members.some(id => TMS.roleFor(state, id, project.id) === role)
          ).map(role => {
            const group = members.filter(id => TMS.roleFor(state, id, project.id) === role);
            return <fieldset className="project-role-group" key={role}><legend>{role}</legend>
              {group.length ? group.map(id => <div key={id} className="project-role-member">
                <span><strong>{nameOf(id)}</strong><small>{TMS.people[id].position}</small></span>
                <Select key={role} name={id} aria-label={`Project role for ${nameOf(id)}`} values={TMS.allowedRoles(id, state)} defaultValue={role} />
                <button type="button" className="danger" onClick={() => confirm(`Remove ${nameOf(id)}?`, "This removes project membership. Existing tasks remain available for reassignment.", () => {
                  TMS.removeTeamMember(state, actor, project.id, id); changed("Team member removed.");
                })}>Remove</button>
              </div>) : <span className="muted">Unassigned</span>}
            </fieldset>;
          })}</div>
        </ActionForm>
      </Panel>
    </>}
  </>;
}
export function Clients({ state, actor, changed }) {
  const [editor, setEditor] = useState(null);
  const close = () => setEditor(null);
  return <>
    <Heading title="Customers" description="Manage client records and their active status."><button className="primary" onClick={() => setEditor({})}>Add client</button></Heading>
    <Table columns={["Customer", "Code", "Projects", "Status", "Action"]} rows={state.clientDetails.map(client => [
      client.id, client.name, client.code, state.projects.filter(project => project.customer === client.name).length, <Badge>{client.active ? "Active" : "Inactive"}</Badge>,
      <button aria-label={`Edit ${client.name}`} onClick={() => setEditor(client)}>Edit</button>,
    ])} />
    {editor && <Dialog title={editor.name ? "Edit client" : "Add client"} onClose={close}>
      <ActionForm submit={editor.name ? "Save client" : "Add client"} cancel={close} onSave={(values, data) => {
        TMS.saveClient(state, actor, { ...values, active: data.has("active") }, editor.name ?? null);
        close(); changed(editor.name ? "Client updated." : "Client added.");
      }}><label>Client name<input name="name" defaultValue={editor.name} maxLength={80} required autoFocus /></label>
        <label>Client code<input name="code" defaultValue={editor.code} maxLength={16} required /></label>
        <label className="check"><input name="active" type="checkbox" defaultChecked={editor.active ?? true} /> Active</label>
        <p>Inactive clients and their projects remain available for review.</p>
      </ActionForm>
    </Dialog>}
  </>;
}
export function Projects({ state, actor, changed, openTeam, openQASettings }) {
  const [client, setClient] = useState("");
  const [editor, setEditor] = useState(null);
  const close = () => setEditor(null);
  const projects = client ? state.projects.filter(project => project.customer === client) : state.projects;
  return <>
    <Heading title="Projects" description="Set up projects under a client, then configure their teams and QA policy.">
      <button className="primary" onClick={() => setEditor({})}>Add project</button>
    </Heading>
    <Panel><label className="select-control">Client<Select values={[["", "All clients"], ...state.clients]} value={client} onChange={event => setClient(event.target.value)} /></label>
      <Table columns={["Project", "Client", "Code", "Status", "Actions"]} rows={projects.map(project => [
        project.id, project.name, project.customer, project.id, <Badge>{TMS.projectActive(state, project) ? "Active" : "Inactive"}</Badge>,
        <div className="project-admin-actions"><button onClick={() => setEditor(project)}>Edit</button>
          <button onClick={() => openTeam(project.id)}>Manage team</button>
          <button onClick={() => openQASettings(project.id)}>QA settings</button></div>,
      ])} empty="There are no projects for this client." />
    </Panel>
    {editor && <Dialog title={editor.id ? "Edit project" : "Add project"} onClose={close}>
      <ActionForm submit={editor.id ? "Save project" : "Add project"} cancel={close} onSave={(values, data) => {
        TMS.saveProject(state, actor, { ...values, active: data.has("active") }, editor.id ?? null);
        close(); changed(editor.id ? "Project updated." : "Project added.");
      }}>
        {editor.id ? <p>{editor.customer} · {editor.id}</p> : <label>Client<Select name="customer" values={state.clientDetails.filter(item => item.active).map(item => item.name)} defaultValue={client || undefined} /></label>}
        <label>Project name<input name="name" defaultValue={editor.name} maxLength={80} required autoFocus /></label>
        {!editor.id && <label>Project code<input name="code" maxLength={12} required /></label>}
        <label className="check"><input name="active" type="checkbox" defaultChecked={editor.active ?? true} /> Active</label>
      </ActionForm>
    </Dialog>}
  </>;
}
export function Grants({ state, actor, changed, confirm }) {
  const [projectId, setProject] = useState(state.projects[0]?.id);
  return <><Heading title="Access" description="Review project membership and customer or project read grants." /><Panel title="Access by project">
    <label className="select-control">Project<ProjectSelect projects={state.projects} value={projectId} onChange={event => setProject(event.target.value)} /></label>
    <Table columns={["Staff", "Effective access", "Membership"]} rows={Object.keys(TMS.people).map(id => {
      const role = TMS.roleFor(state, id, projectId);
      const canView = TMS.can(state, id, "view", projectId);
      return [id, userLabel(id), !canView ? "No access" : role || (TMS.can(state, id, "configure") ? "Admin" : "Read only"),
        role ? <button className="danger" onClick={() => confirm(`Remove ${nameOf(id)} from this project?`, "Their team role ends. Separately granted or global read access may still apply.", () => {
          TMS.removeTeamMember(state, actor, projectId, id); changed("Membership revoked.");
        })}>Revoke membership</button> : "—"];
    })} />
  </Panel><Panel title="Customer and project read grants">
    <p>Grant view access separately from team membership. These grants do not permit edits or QA access.</p>
    <ActionForm submit="Grant read access" onSave={({ person, target }) => {
      const split = target.indexOf(":");
      TMS.changeReadGrant(state, actor, person, target.slice(0, split), target.slice(split + 1), true); changed("Read access granted.");
    }}><div className="form-grid"><label>Staff<Select name="person" values={availableStaff(state).map(id => [id, userLabel(id)])} /></label>
      <label>Scope<select name="target"><optgroup label="Customers">{state.clients.map(name => <option key={name} value={"customer:" + name}>{name}</option>)}</optgroup>
        <optgroup label="Projects">{state.projects.map(p => <option key={p.id} value={"project:" + p.id}>{p.customer} · {p.name}</option>)}</optgroup></select></label></div>
    </ActionForm>
    <Table columns={["Staff", "Scope", "Action"]} rows={state.readGrants.map(grant => [
      `${grant.person}:${grant.scope}:${grant.target}`, nameOf(grant.person), grant.target, <button className="danger" onClick={() => {
        TMS.changeReadGrant(state, actor, grant.person, grant.scope, grant.target, false); changed("Grant revoked.");
      }}>Revoke</button>
    ])} empty="There are no extra read grants." />
  </Panel></>;
}
export function RoleRules({ state, actor, changed }) {
  const [adding, setAdding] = useState(false);
  const actions = ["create", "edit", "delete", "needs testing"];
  return <><Heading title="Roles" description="Review position rules and configure project role permissions.">
    <button className="primary" onClick={() => setAdding(true)}>Add role</button>
  </Heading>
    {adding && <Dialog title="Add a project role" onClose={() => setAdding(false)}><ActionForm submit="Add role" cancel={() => setAdding(false)} onSave={(values, data) => {
    TMS.addCustomRole(state, actor, values.role, data.getAll("position")); setAdding(false); changed("Role added. Set its task permissions below.");
  }}><label>Role name<input name="role" required maxLength={40} /></label>
    <fieldset><legend>Eligible staff positions</legend>{Object.keys(TMS.positionRoles).filter(position => position !== "Admin").map(position => <label key={position} className="check"><input type="checkbox" name="position" value={position} /> {position}</label>)}</fieldset>
  </ActionForm></Dialog>}
    <Panel title="Position rules"><Table columns={["Position", "Default role", "Allowed roles"]} rows={Object.entries(TMS.positionRoles).map(([position, roles]) => [position, position, roles[0],
      [...roles, ...Object.keys(state.customRoles).filter(role => state.customRoles[role].includes(position))].join(", ")])} /></Panel>
    <Panel title="Task permissions"><ActionForm submit="Save permissions" onSave={(_, data) => {
      TMS.requireAccess(state, actor, "configure", "", "Task permissions");
      for (const role of Object.keys(state.permissions)) state.permissions[role] = data.getAll(role).filter(action => actions.includes(action));
      TMS.log(state, actor, "Task permissions changed", "Role matrix", ""); TMS.save(state); changed("Task permissions saved.");
    }}><Table columns={["Role", "Create", "Edit", "Delete", "Needs testing"]} rows={Object.entries(state.permissions).map(([role, allowed]) => [role, role, ...actions.map(action =>
      <input type="checkbox" name={role} value={action} aria-label={`${role} ${action}`} defaultChecked={allowed.includes(action)} />)])} /></ActionForm></Panel></>;
}
export function Staff({ state, actor, changed }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  return <><Heading title="Penril Staff" description="Manage staff accounts and their sign-in status."><button className="primary" onClick={() => setAdding(true)}>Add User</button></Heading>
    <Table columns={["Name", "Email", "Position", "Status", "Access"]} rows={Object.keys(TMS.people).map(id => {
      const active = TMS.activeStaff(state, id);
      return [id, nameOf(id), TMS.staffEmail(id), TMS.people[id].position, <Badge tone={active ? "green" : ""}>{active ? "Active" : "Inactive"}</Badge>,
        <div className="project-admin-actions"><button onClick={() => setEditing(id)}>Edit name</button>
          {id !== actor && <button onClick={() => { TMS.changeStaffAccess(state, actor, id, !active); changed(active ? "Staff access disabled." : "Staff access enabled."); }}>{active ? "Disable" : "Enable"}</button>}</div>];
    })} />
    {adding && <Dialog title="Add User" onClose={() => setAdding(false)}><ActionForm submit="Add user" cancel={() => setAdding(false)} onSave={(values, data) => {
      const id = TMS.addStaff(state, actor, { ...values, active: data.has("active") }); setAdding(false); changed(`${nameOf(id)} added.`);
    }}><label>Email<input type="email" name="email" placeholder="name@penril.net" required autoFocus /></label>
      <label>Display name<input name="displayName" maxLength={80} required /></label>
      <label>Position<Select name="position" values={Object.keys(TMS.positionRoles)} defaultValue="Developer" /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked /> Active</label>
      <p>Project access is assigned separately in Roles & access.</p>
    </ActionForm></Dialog>}
    {editing && <Dialog title="Edit staff name" onClose={() => setEditing(null)}><ActionForm submit="Save name" cancel={() => setEditing(null)} onSave={({ name }) => {
      TMS.renameStaff(state, actor, editing, name); setEditing(null); changed("Staff name saved.");
    }}><label>Display name<input name="name" defaultValue={nameOf(editing)} maxLength={80} required autoFocus /></label></ActionForm></Dialog>}
  </>;
}
export function Configuration({ state, actor, changed, initialProject, back }) {
  const [projectId, setProject] = useState(initialProject || state.projects[0]?.id);
  return <><button className="link back-link" onClick={back}>Back to projects</button><Heading title="QA settings" description="Set the closure rule and QA routing per project." />
    <Panel title="QA closure and routing"><label className="select-control">Project<ProjectSelect projects={state.projects} value={projectId} onChange={event => setProject(event.target.value)} /></label>
    <ActionForm key={projectId} submit="Save QA settings" onSave={(values, data) => {
      TMS.requireAccess(state, actor, "configure", "", "QA settings");
      Object.assign(state.settings[projectId], { gate: data.has("gate"), qa: values.qa });
      TMS.log(state, actor, "QA settings saved", projectId, ""); TMS.save(state); changed("QA settings saved.");
    }}>
      <label className="check"><input type="checkbox" name="gate" defaultChecked={state.settings[projectId].gate} /> Require QA pass</label>
      <label>Route QA to<Select name="qa" defaultValue={state.settings[projectId].qa} values={[["", "Unassigned queue"], ...availableStaff(state).filter(id => TMS.can(state, id, "qa", projectId)).map(id => [id, nameOf(id)])]} /></label>
    </ActionForm></Panel>
  </>;
}
export function NotificationConfig({ state, actor, changed, confirm, tab, tabs, onTabChange }) {
  const [event, setEvent] = useState("assignment");
  const [editor, setEditor] = useState(null);
  const rule = state.rules[event];
  const labels = { assignment: "Task assignment", update: "Task update", due: "Due date" };
  const close = () => setEditor(null);
  return <><Tabs active={tab} onChange={onTabChange} label="Notification sections" choices={tabs} />
    <Heading title={tabs.find(([id]) => id === tab)[1]} description={{ rules: "Choose who gets notified, when, and how.", templates: "Manage reusable notification messages.", delivery: "Review queued messages. Email and push delivery are simulated." }[tab]}>
      {tab === "templates" && <button className="primary" onClick={() => setEditor({})}>Add template</button>}
    </Heading>
    {tab === "rules" && <Panel className="settings-form">
      <label className="select-control">Event<Select values={Object.entries(labels)} value={event} onChange={change => setEvent(change.target.value)} /></label>
      <ActionForm key={event} submit="Save notification rule" onSave={(values, data) => {
        TMS.saveNotificationRule(state, actor, event, { ...values, email: data.has("email"), push: data.has("push"), digest: data.has("digest") });
        changed("Notification rule saved.");
      }}><label>Recipients<Select name="audience" defaultValue={rule.audience} values={[["assignee", "Assignee"], ["project", "Project audience"]]} /></label>
        <label>Message template<Select name="template" defaultValue={rule.template || ""} values={[["", "Use fallback wording"], ...state.notificationTemplates.map(template => [template.id, template.name])]} /></label>
        <label>Fallback wording<input name="wording" defaultValue={rule.wording} required /></label>
        <label className="check"><input type="checkbox" name="email" defaultChecked={rule.email} /> Email</label>
        <label className="check"><input type="checkbox" name="push" defaultChecked={rule.push} /> Push</label>
        {event === "update" && <label className="check"><input type="checkbox" name="digest" defaultChecked={rule.digest} /> Group as a digest</label>}
        {event === "due" && <label>Warning days<input type="number" name="threshold" min={0} max={30} defaultValue={rule.threshold} required /></label>}
      </ActionForm>
    </Panel>}
    {tab === "templates" &&
      <Table columns={["Template", "Message", "Actions"]} rows={state.notificationTemplates.map(template => [template.id, template.name, template.wording,
        <div className="project-admin-actions"><button onClick={() => setEditor(template)}>Edit</button>
          <button className="danger" onClick={() => confirm(`Delete ${template.name}?`, "A template assigned to a notification rule cannot be deleted.", () => {
            TMS.removeNotificationTemplate(state, actor, template.id); changed("Template deleted.");
          })}>Delete</button></div>])} />}
    {tab === "delivery" &&
      <Table columns={["Date", "Event", "Recipient", "Channels", "Task", "Delivery status"]} rows={state.outbox.map(item => [
        item.id, item.date, labels[item.type] || item.type, nameOf(item.recipient), item.channels.join(", "), item.task, <Badge>Queued · {item.mode}</Badge>,
      ])} />}
    {editor && <Dialog title={editor.id ? "Edit template" : "Add template"} onClose={close}>
      <ActionForm submit="Save template" cancel={close} onSave={values => {
        TMS.saveNotificationTemplate(state, actor, values, editor.id ?? null); close(); changed("Template saved.");
      }}><label>Name<input name="name" defaultValue={editor.name} maxLength={80} required /></label><label>Message<textarea name="wording" defaultValue={editor.wording} required /></label></ActionForm>
    </Dialog>}
  </>;
}
export function Audit({ state }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [selected, setSelected] = useState(null);
  const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" });
  const items = state.audit.filter(entry => {
    const day = dateKey.format(new Date(entry.at));
    return (!type || entry.action === type) && (!start || day >= start) && (!end || day <= end) &&
      [nameOf(entry.actor), entry.action, entry.target, entry.detail, entry.result].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  }).slice(0, 100);
  return <><Heading title="Audit Trail" description="Search the latest 100 matching events. Dates and times use Malaysia time." />
    <Panel><div className="form-grid audit-filters">
      <label>Search<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Activity type<Select values={[["", "All activity"], ...new Set(state.audit.map(entry => entry.action))]} value={type} onChange={event => setType(event.target.value)} /></label>
      <label>From<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
      <label>To<input type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
    </div><Table columns={["Time", "Actor", "Action", "Target", "Result"]} rows={items.map((entry, i) => [
      i, formatTime(entry.at), nameOf(entry.actor), <button className="link" onClick={() => setSelected(entry)}>{entry.action}</button>, entry.target, <Badge tone={entry.result === "403" ? "high" : "green"}>{entry.result}</Badge>,
    ])} empty="No matching audit entries." /></Panel>
    {selected && <Dialog title={selected.action} onClose={() => setSelected(null)}><p>{formatTime(selected.at)} · {nameOf(selected.actor)} · {selected.result}</p><p>Target {selected.target}</p><p>{selected.detail || "No additional details."}</p></Dialog>}
  </>;
}
