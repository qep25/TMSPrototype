import React, { useState } from "react";
import TMS from "../model.js";
import { ActionForm, Badge, Dialog, Heading, Panel, ProjectSelect, Select, Table, Tabs, availableStaff, formatTime, nameOf, userLabel } from "./ui.jsx";

export function Access({ state, actor, changed, confirm }) {
  const admin = TMS.can(state, actor, "configure");
  const managed = state.projects.filter(p => TMS.can(state, actor, "manage team", p.id));
  const [tab, setTab] = useState("teams");
  const [selected, setSelected] = useState(managed[0]?.id || "");
  const project = managed.find(p => p.id === selected) || managed[0];
  const members = Object.keys(TMS.people).filter(id => project && TMS.scoped(state, id, project.id));
  const eligible = availableStaff(state).filter(id => !members.includes(id));
  return <><Heading title="Roles & access" description={admin ? "Manage project teams, scope grants, and role permissions." : "Add existing staff and manage roles on the projects you lead."} />
    {admin && <Tabs active={tab} onChange={setTab} label="Access sections" choices={[["teams", "Project teams"], ["clients", "Clients & projects"], ["grants", "Scope grants"], ["roles", "Role permissions"]]} />}
    {tab === "teams" && project && <>
      <Panel title="Add a team member">
        <ActionForm key={project.id} submit="Add to project" onSave={values => { TMS.addTeamMember(state, actor, project.id, values.member); changed("Team member added."); }}>
          <label>Project<ProjectSelect projects={managed} value={project.id} onChange={event => setSelected(event.target.value)} /></label>
          <label>Existing Penril staff<Select name="member" required values={[["", eligible.length ? "Select a person" : "No eligible staff available"], ...eligible.map(id => [id, userLabel(id)])]} /></label>
          <p>New members receive the default role for their position. Assign individual tasks from the project board.</p>
        </ActionForm>
      </Panel>
      <Panel title={`${project.name} team`}>
        <ActionForm key={project.id + members.join(":")} submit="Save roles" onSave={values => { TMS.saveTeamRoles(state, actor, project.id, values); changed("Team roles saved."); }}>
          <div className="project-role-groups">{["PM", "Member", "QA", "Viewer", "Admin"].filter(role => role !== "Admin" || members.some(id => TMS.roleFor(state, id, project.id) === role)).map(role => {
            const group = members.filter(id => TMS.roleFor(state, id, project.id) === role);
            return <fieldset className="project-role-group" key={role}><legend>{role}</legend>
              {group.length ? group.map(id => <div key={id} className="project-role-member">
                <span><strong>{nameOf(id)}</strong><small>{TMS.people[id].position}</small></span>
                <Select key={role} name={id} aria-label={`Project role for ${nameOf(id)}`} values={TMS.allowedRoles(id)} defaultValue={role} />
                <button type="button" className="danger" onClick={() => confirm(`Remove ${nameOf(id)}?`, "This removes project membership. Existing tasks remain available for reassignment.", () => {
                  TMS.removeTeamMember(state, actor, project.id, id); changed("Team member removed.");
                })}>Remove</button>
              </div>) : <span className="muted">Unassigned</span>}
            </fieldset>;
          })}</div>
        </ActionForm>
      </Panel>
    </>}
    {admin && tab === "clients" && <Clients state={state} actor={actor} changed={changed} />}
    {admin && tab === "grants" && <Grants state={state} actor={actor} changed={changed} />}
    {admin && tab === "roles" && <RoleRules state={state} actor={actor} changed={changed} />}
  </>;
}
function Clients({ state, actor, changed }) {
  const [revision, reset] = useState(0);
  return <><div className="form-grid client-setup">
    <Panel title="Add a client"><ActionForm key={revision} submit="Add client" onSave={({ customer }) => {
      TMS.requireAccess(state, actor, "configure", "", "Add client");
      const name = customer.trim();
      if (!name || state.clients.some(value => value.toLowerCase() === name.toLowerCase())) throw new Error("Enter a unique client name.");
      state.clients.push(name); TMS.log(state, actor, "Client added", name, ""); TMS.save(state); changed("Client added."); reset(n => n + 1);
    }}><label>Client name<input name="customer" maxLength={80} required /></label></ActionForm></Panel>
    <Panel title="Add a project"><ActionForm key={revision} submit="Add project" onSave={values => {
      TMS.requireAccess(state, actor, "configure", "", "Add project");
      const id = values.code.trim().toUpperCase();
      const name = values.name.trim();
      if (!name || !state.clients.includes(values.customer) || !/^[A-Z0-9]{2,12}$/.test(id) || state.projects.some(p => p.id === id)) throw new Error("Enter a project name and a unique code of 2 to 12 characters.");
      state.projects.push({ id, name, customer: values.customer, color: "violet" }); state.settings[id] = { gate: true, qa: "" };
      TMS.log(state, actor, "Project added", id, name); TMS.save(state); changed("Project added."); reset(n => n + 1);
    }}><label>Client<Select name="customer" values={state.clients} /></label><label>Project name<input name="name" maxLength={80} required /></label><label>Project code<input name="code" maxLength={12} required /></label></ActionForm></Panel>
  </div><Panel title="Projects"><Table columns={["Client", "Project", "Code"]} rows={state.projects.map(p => [p.id, p.customer, p.name, p.id])} /></Panel></>;
}
function Grants({ state, actor, changed }) {
  return <Panel title="Customer and project read grants">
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
  </Panel>;
}
function RoleRules({ state, actor, changed }) {
  const actions = ["create", "edit", "delete", "needs testing"];
  return <><Panel title="Position rules"><Table columns={["Position", "Default role", "Allowed roles"]} rows={Object.entries(TMS.positionRoles).map(([position, roles]) => [position, position, roles[0], roles.join(", ")])} /></Panel>
    <Panel title="Task permissions"><ActionForm submit="Save permissions" onSave={(_, data) => {
      TMS.requireAccess(state, actor, "configure", "", "Task permissions");
      for (const role of Object.keys(state.permissions)) state.permissions[role] = data.getAll(role).filter(action => actions.includes(action));
      TMS.log(state, actor, "Task permissions changed", "Role matrix", ""); TMS.save(state); changed("Task permissions saved.");
    }}><Table columns={["Role", "Create", "Edit", "Delete", "Needs testing"]} rows={Object.entries(state.permissions).map(([role, allowed]) => [role, role, ...actions.map(action =>
      <input type="checkbox" name={role} value={action} aria-label={`${role} ${action}`} defaultChecked={allowed.includes(action)} />)])} /></ActionForm></Panel></>;
}
export function Staff({ state, actor, changed }) {
  const [adding, setAdding] = useState(false);
  return <><Heading title="Access Control" description="Create Penril staff accounts and manage their demo sign-in access."><button className="primary" onClick={() => setAdding(true)}>+ Add User</button></Heading>
    <Table columns={["Name", "Email", "Position", "Status", "Access"]} rows={Object.keys(TMS.people).map(id => {
      const active = TMS.activeStaff(state, id);
      return [id, nameOf(id), TMS.staffEmail(id), TMS.people[id].position, <Badge tone={active ? "green" : ""}>{active ? "Active" : "Inactive"}</Badge>,
        id === actor ? "Current user" : <button onClick={() => { TMS.changeStaffAccess(state, actor, id, !active); changed(active ? "Staff access disabled." : "Staff access enabled."); }}>{active ? "Disable" : "Enable"}</button>];
    })} />
    {adding && <Dialog title="Add User" onClose={() => setAdding(false)}><ActionForm submit="Add user" cancel={() => setAdding(false)} onSave={(values, data) => {
      const id = TMS.addStaff(state, actor, { ...values, active: data.has("active") }); setAdding(false); changed(`${nameOf(id)} added.`);
    }}><label>Email<input type="email" name="email" placeholder="name@penril.net" required autoFocus /></label>
      <label>Display name<input name="displayName" maxLength={80} required /></label>
      <label>Position<Select name="position" values={Object.keys(TMS.positionRoles)} defaultValue="Developer" /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked /> Active</label>
      <p>Project access is assigned separately in Roles & access.</p>
    </ActionForm></Dialog>}
  </>;
}
export function Configuration({ state, actor, changed }) {
  const [tab, setTab] = useState("qa");
  function persist(detail) { TMS.log(state, actor, "Configuration saved", detail, ""); TMS.save(state); changed("Configuration saved."); }
  return <><Heading title="Configuration" description="Set the QA closure rule and choose who receives notifications." />
    <Tabs active={tab} onChange={setTab} label="Configuration sections" choices={[["qa", "QA rules"], ["notifications", "Notification rules"]]} />
    {tab === "qa" ? <Panel title="QA closure and routing"><ActionForm submit="Save QA settings" onSave={(values, data) => {
      TMS.requireAccess(state, actor, "configure", "", "QA settings");
      for (const p of state.projects) state.settings[p.id] = { gate: data.has(p.id + "-gate"), qa: values[p.id + "-qa"] };
      persist("QA settings");
    }}><Table columns={["Project", "Require QA pass", "Route QA to"]} rows={state.projects.map(p => [p.id, p.name,
      <input type="checkbox" name={p.id + "-gate"} aria-label={`Require QA pass for ${p.name}`} defaultChecked={state.settings[p.id].gate} />,
      <Select name={p.id + "-qa"} aria-label={`QA routing for ${p.name}`} defaultValue={state.settings[p.id].qa} values={[["", "Unassigned queue"], ...availableStaff(state).filter(id => TMS.can(state, id, "qa", p.id)).map(id => [id, nameOf(id)])]} />
    ])} /></ActionForm></Panel> : <Panel title="Notification rules"><ActionForm submit="Save notification rules" onSave={(values, data) => {
      TMS.requireAccess(state, actor, "configure", "", "Notification settings");
      for (const [id, rule] of Object.entries(state.rules)) {
        Object.assign(rule, { audience: values[id + "-audience"], wording: values[id + "-wording"], email: data.has(id + "-email"), push: data.has(id + "-push") });
        if (id === "update") rule.digest = data.has("digest");
        if (id === "due") rule.threshold = Number(values.threshold);
      }
      persist("Notification settings");
    }}><div className="rules">{Object.entries(state.rules).map(([id, rule]) => <fieldset key={id}><legend>{{ assignment: "Assignment", update: "Task updates", due: "Due dates" }[id]}</legend>
      <label>Recipients<Select name={id + "-audience"} defaultValue={rule.audience} values={[["assignee", "Assignee"], ["project", "Project audience"]]} /></label>
      <label>Message<input name={id + "-wording"} defaultValue={rule.wording} required /></label>
      <label className="check"><input type="checkbox" name={id + "-email"} defaultChecked={rule.email} /> Email</label>
      <label className="check"><input type="checkbox" name={id + "-push"} defaultChecked={rule.push} /> Push</label>
      {id === "update" && <label className="check"><input type="checkbox" name="digest" defaultChecked={rule.digest} /> Group as a digest</label>}
      {id === "due" && <label>Warning days<input type="number" name="threshold" min={0} max={30} defaultValue={rule.threshold} required /></label>}
    </fieldset>)}</div></ActionForm></Panel>}
  </>;
}
export function Audit({ state }) {
  return <><Heading title="Audit trail" description="Review changes and access denials. Times are shown in Malaysia time." />
    <Table columns={["Time", "Actor", "Action", "Target", "Result", "Details"]} rows={state.audit.map((entry, i) => [
      i, formatTime(entry.at), nameOf(entry.actor), entry.action, entry.target, <Badge tone={entry.result === "403" ? "high" : "green"}>{entry.result}</Badge>, entry.detail
    ])} empty="No audit entries yet." /></>;
}
