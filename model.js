"use strict";

const TMS = (() => {
  const people = {
    ali: { name: "Ali", position: "Project Manager", initials: "AL", color: "blue" },
    abu: { name: "Abu", position: "Senior Developer", initials: "AB", color: "rose" },
    hong: { name: "Hong", position: "QA", initials: "HO", color: "violet" },
    keevan: { name: "Keevan", position: "Developer", initials: "KE", color: "green" },
    raju: { name: "Raju", position: "Admin", initials: "RA", color: "amber" },
    hajar: { name: "Hajar", position: "Senior QA", initials: "HA", color: "green" }
  };
  const legacyStaffIds = new Map([
    ["danial", "ali"], ["aina", "abu"], ["sara", "hong"], ["imran", "keevan"], ["admin", "raju"], ["gabby", "hajar"]
  ]);
  const currentStaffId = id => legacyStaffIds.get(id) ?? id;
  const positionRoles = {
    Admin: ["Admin"],
    "Project Manager": ["PM", "Viewer"],
    "Senior Developer": ["Member", "PM", "Viewer"],
    Developer: ["Member", "Viewer"],
    "Senior QA": ["QA", "PM", "Viewer"],
    QA: ["QA", "Viewer"]
  };
  const allowedRoles = (actor, state) => [...(positionRoles[people[actor]?.position] || []),
    ...Object.entries(state?.customRoles || {}).filter(([, positions]) => positions.includes(people[actor]?.position)).map(([role]) => role)];
  const legacyQaRoutes = new Map([
    ["ali", "Danial", "Person 1"], ["abu", "Aina", "Person 2"], ["hong", "Sara", "Person 3"],
    ["keevan", "Imran", "Person 4"], ["raju", "Alex", "Person 5"], ["hajar", "Gabby", "Person 6"]
  ].flatMap(([id, ...labels]) => labels.map(label => ["Routed to " + label, "Routed to " + people[id].name])));
  const projects = [
    { id: "TMS", name: "Project 1", customer: "Penril Internal", color: "violet" },
    { id: "MOB", name: "Project 2", customer: "Penril Internal", color: "blue" },
    { id: "OPS", name: "Project 3", customer: "Northstar Labs", color: "amber" }
  ];
  const clientNames = ["Maybank Malaysia", "Maybank Indonesia", "BSN", "Agro", "Al Rajhi", "HFH", "EPF"];
  const sampleProjects = [
    { id: "MBB", name: "Project 4", customer: "Maybank Malaysia", color: "rose" },
    { id: "CAS", name: "Project 5", customer: "Penril Internal", color: "violet" },
    { id: "BSN", name: "Project 6", customer: "BSN", color: "blue" },
    { id: "AGRO", name: "Project 7", customer: "Agro", color: "green" }
  ];
  const demoProjects = [...projects, ...sampleProjects];
  const statuses = ["To do", "In progress", "In QA", "Done"];
  const priorities = ["Low", "Medium", "High", "Critical"];
  const day = 86400000;
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format();
  const plus = (date, days) => new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
  const daysUntil = (due, date) => Math.round((Date.parse(due) - Date.parse(date)) / day);
  const key = "tms-review-v1";

  function seed() {
    const date = today();
    const examples = [
      [101, "Design mobile notification inbox", "To do", "Medium", "ali", 5],
      [102, "Define project scope permissions", "To do", "High", "abu", 2],
      [103, "Build task board filters", "In progress", "High", "ali", 1],
      [104, "Review admin console layout", "In progress", "Medium", "ali", -1],
      [105, "Validate task closure workflow", "In QA", "High", "abu", 3, true],
      [106, "Set up shared design tokens", "Done", "Low", "ali", -3],
      [107, "Map assignment notification events", "Done", "Medium", "abu", -2]
    ];
    const tasks = examples.map(([n, title, status, priority, assignee, offset, testing]) => ({
      id: "TMS-" + n, project: "TMS", title, status, priority, assignee, due: plus(date, offset),
      testing: !!testing, description: testing ? "Verify that the parent task cannot close until the linked QA work is resolved." : ""
    }));
    tasks.push(
      { id: "TMS-108", project: "TMS", title: "QA: Validate task closure workflow", status: "To do", priority: "High", assignee: "hong", due: plus(date, 3), parent: "TMS-105", outcome: "Pending", description: "" },
      { id: "MOB-109", project: "MOB", title: "Review navigation on mobile", status: "To do", priority: "Medium", assignee: "abu", due: plus(date, 4), description: "" },
      { id: "OPS-110", project: "OPS", title: "Review operations dashboard", status: "To do", priority: "Medium", assignee: "raju", due: plus(date, 6), description: "" }
    );
    return {
      tasks, next: 111, date, audit: [], outbox: [], reminded: {}, staffIdVersion: 1,
      grants: {
        ali: ["TMS"], abu: ["customer:Penril Internal"], hong: ["TMS"], keevan: ["TMS"], raju: ["customer:Penril Internal", "OPS"]
      },
      permissions: { Admin: ["create", "edit", "delete"], PM: ["create", "edit", "delete"], Member: ["create", "edit"], QA: [], Viewer: [] },
      settings: Object.fromEntries(projects.map(p => [p.id, { gate: true, qa: p.id === "TMS" ? "hong" : "" }])),
      rules: {
        assignment: { audience: "assignee", email: true, push: true, wording: "Task assigned" },
        update: { audience: "project", email: true, push: true, digest: false, wording: "Task updated" },
        due: { audience: "assignee", email: true, push: true, threshold: 3, wording: "Due date reminder" }
      }
    };
  }

  function load() {
    let state;
    try { state = JSON.parse(localStorage.getItem(key)); }
    catch { /* Use a clean demo when stored data is unavailable. */ }
    state ??= seed();
    migrateStaffIds(state);
    for (const entry of state.audit) {
      if (entry.action === "QA subtask created" && legacyQaRoutes.has(entry.detail)) entry.detail = legacyQaRoutes.get(entry.detail);
    }
    if (state.projects) {
      return migrateTeams(state);
    }
    state.projects = demoProjects.map(project => ({ ...project }));
    state.clients = [...new Set([...state.projects.map(p => p.customer), ...clientNames])];
    state.grants.hajar = [];
    state.projectRoles = {
      TMS: { keevan: "Viewer" },
      MBB: { ali: "PM", abu: "Member", hajar: "PM" },
      CAS: { ali: "PM", abu: "Member", hajar: "Viewer" },
      BSN: { abu: "Member" },
      AGRO: { abu: "Member" }
    };
    for (const p of sampleProjects) state.settings[p.id] = { gate: true, qa: "" };
    for (const [project, title, assignee] of [
      ["MBB", "Review the monthly service report", "ali"], ["CAS", "Triage assigned CAS case", "ali"],
      ["MBB", "Prepare the team’s weekly review", "hajar"], ["BSN", "Review open support items", "abu"],
      ["AGRO", "Follow up on the support handover", "abu"], ["CAS", "Confirm case ownership", "abu"]
    ]) {
      state.tasks.push({ id: project + "-" + state.next++, project, title, assignee, status: "To do", priority: "Medium", due: plus(state.date, 4), description: "" });
    }
    return migrateTeams(state);
  }
  function migrateStaffIds(state) {
    if (state.staffIdVersion === 1) return;
    const renameKeys = record => Object.fromEntries(
      Object.entries(record).map(([id, value]) => [currentStaffId(id), value])
    );
    if (state.grants) state.grants = renameKeys(state.grants);
    if (state.addedStaff) state.addedStaff = renameKeys(state.addedStaff);
    for (const [project, team] of Object.entries(state.projectRoles ?? {})) state.projectRoles[project] = renameKeys(team);
    if (state.disabledStaff) state.disabledStaff = state.disabledStaff.map(currentStaffId);

    for (const grant of state.readGrants ?? []) grant.person = currentStaffId(grant.person);
    for (const settings of Object.values(state.settings ?? {})) {
      settings.qa = currentStaffId(settings.qa);
      if (Object.hasOwn(settings, "assignee")) settings.assignee = currentStaffId(settings.assignee);
    }
    for (const task of state.tasks) {
      task.assignee = currentStaffId(task.assignee);
      for (const update of task.progressUpdates ?? []) update.actor = currentStaffId(update.actor);
    }
    for (const notice of state.outbox) notice.recipient = currentStaffId(notice.recipient);
    for (const entry of state.audit) {
      entry.actor = currentStaffId(entry.actor);
      if (["Staff name updated", "Staff access enabled", "Staff access disabled"].includes(entry.action)) {
        entry.target = currentStaffId(entry.target);
      }
    }
    state.staffIdVersion = 1;
  }
  function migrateTeams(state) {
    state.addedStaff ??= {};
    Object.assign(people, state.addedStaff);
    state.readGrants ??= [];
    state.clientDetails ??= state.clients.map((name, index) => ({ id: index + 1, name, code: "C" + String(index + 1).padStart(3, "0"), active: true }));
    state.customRoles ??= {};
    state.notificationTemplates ??= [];
    state.disabledStaff ??= [];
    state.portal ??= { approved: ["TMS", "MBB"], tickets: [] };
    addSupportDemo(state);
    if (!state.needsTestingPermissionReady) {
      for (const actions of Object.values(state.permissions)) {
        if (actions.includes("create") || actions.includes("edit")) actions.push("needs testing");
      }
      state.needsTestingPermissionReady = true;
    }
    if (state.teamVersion === 1) return state;
    for (const project of state.projects) {
      const previous = state.projectRoles[project.id] || {};
      const team = {};
      for (const actor of Object.keys(people)) {
        const priorRole = previous[actor];
        const granted = state.grants[actor]?.some(value => value === project.id || value === "customer:" + project.customer);
        if (priorRole === "none" || (!priorRole && !granted)) continue;
        const roles = allowedRoles(actor, state);
        team[actor] = roles.includes(priorRole) ? priorRole : roles[0];
      }
      state.projectRoles[project.id] = team;
    }
    state.teamVersion = 1;
    return state;
  }
  function addSupportDemo(state) {
    if (state.supportDemoReady) return;
    const sample = {
      TMS: "Task Management Rollout", MOB: "Mobile Approvals", OPS: "Operations Reporting",
      MBB: "Payment Operations Support", CAS: "CAS Application Support", BSN: "Reconciliation Support", AGRO: "Core Banking Support"
    };
    for (const project of state.projects) {
      if (sample[project.id] && /^Project \d+$/.test(project.name)) project.name = sample[project.id];
    }
    const project = "MBB";
    const assignee = "abu";
    if (state.projects.some(p => p.id === project) && roleFor(state, assignee, project) && !state.portal.tickets.some(link => link.ticket === "DEMO-7820")) {
      const task = {
        id: project + "-" + state.next++, project, assignee, title: "Investigate delayed DuitNow settlement reconciliation",
        status: "In progress", priority: "High", due: plus(state.date, 1), testing: false,
        description: "Illustrative support case. The operations team reports that completed transfers are missing from the daily reconciliation view."
      };
      state.tasks.push(task);
      state.portal.tickets.push({ ticket: "DEMO-7820", project, task: task.id, closed: false, severity: "High" });
    }
    state.supportDemoReady = true;
  }
  function save(state) { localStorage.setItem(key, JSON.stringify(state)); }
  function roleFor(state, actor, projectId) {
    return state.projectRoles?.[projectId]?.[actor] || null;
  }
  const scoped = (state, actor, projectId) => !!roleFor(state, actor, projectId);
  const activeStaff = (state, actor) => Object.hasOwn(people, actor) && !state.disabledStaff.includes(actor);
  const projectActive = (state, project) => project.active !== false && state.clientDetails.find(client => client.name === project.customer)?.active !== false;
  const staffEmail = id => people[id].email || people[id].name + "@penril.net";
  function explicitRead(state, actor, projectId) {
    const project = state.projects.find(item => item.id === projectId);
    return !!project && state.readGrants.some(grant => grant.person === actor &&
      (grant.scope === "project" ? grant.target === project.id : grant.target === project.customer));
  }
  const isPM = (state, actor) => state.projects.some(project => roleFor(state, actor, project.id) === "PM");
  function can(state, actor, action, project) {
    if (!activeStaff(state, actor)) return false;
    const admin = people[actor]?.position === "Admin";
    if (action === "configure") return admin;
    if (action === "access teams") return admin || isPM(state, actor);
    const record = state.projects.find(item => item.id === project);
    if (!record) return false;
    const role = roleFor(state, actor, project);
    if (action === "manage team") return admin || role === "PM";
    if (action === "view") return admin || !!role || isPM(state, actor) || explicitRead(state, actor, project);
    if (action === "view QA queue") return admin || role === "QA" || role === "PM";
    if (!projectActive(state, record)) return false;
    if (action === "qa") return role === "QA";
    return (state.permissions[admin ? "Admin" : role] || []).includes(action);
  }
  function log(state, actor, action, target, detail, result = "OK") {
    state.audit.unshift({ at: new Date().toISOString(), actor, action, target, detail, result });
  }
  function requireAccess(state, actor, action, project, target = project) {
    if (can(state, actor, action, project)) return;
    log(state, actor, action, target, "Role or scope does not allow this action.", "403");
    save(state);
    throw new Error("403 · Access denied. Your role and project scope must allow this action.");
  }
  function saveClient(state, actor, { name: value, code: inputCode, active }, previous = null) {
    requireAccess(state, actor, "configure", "", "Clients");
    const name = String(value || "").trim();
    if (!name || name.length > 80 || state.clients.some(client => client !== previous && client.toLowerCase() === name.toLowerCase())) {
      throw new Error("Enter a unique client name of up to 80 characters.");
    }
    const code = String(inputCode || "").trim().toUpperCase();
    const record = state.clientDetails.find(client => client.name === previous);
    if (!/^[A-Z0-9-]{2,16}$/.test(code) || state.clientDetails.some(client => client !== record && client.code === code)) throw new Error("Enter a unique client code of 2 to 16 letters, numbers, or hyphens.");
    if (previous === null) {
      state.clients.push(name);
      state.clientDetails.push({ id: Math.max(0, ...state.clientDetails.map(client => client.id)) + 1, name, code, active: !!active });
    }
    else {
      const index = state.clients.indexOf(previous);
      if (index === -1 || !record) throw new Error("This client no longer exists.");
      state.clients[index] = name;
      Object.assign(record, { name, code, active: !!active });
      for (const project of state.projects) if (project.customer === previous) project.customer = name;
      for (const grant of state.readGrants) if (grant.scope === "customer" && grant.target === previous) grant.target = name;
    }
    log(state, actor, previous === null ? "Client added" : "Client renamed", name, previous || "");
    save(state);
  }
  function saveProject(state, actor, values, existingId = null) {
    requireAccess(state, actor, "configure", "", "Projects");
    const name = String(values.name || "").trim();
    if (!name || name.length > 80) throw new Error("Enter a project name of up to 80 characters.");
    if (existingId !== null) {
      const project = state.projects.find(item => item.id === existingId);
      if (!project) throw new Error("This project no longer exists.");
      Object.assign(project, { name, active: !!values.active });
      log(state, actor, "Project renamed", existingId, name);
    } else {
      const id = String(values.code || "").trim().toUpperCase();
      if (!state.clientDetails.some(client => client.name === values.customer && client.active) || !/^[A-Z0-9]{2,12}$/.test(id) || state.projects.some(item => item.id === id)) {
        throw new Error("Choose a client and enter a unique project code of 2 to 12 letters or numbers.");
      }
      state.projects.push({ id, name, customer: values.customer, color: "violet", active: !!values.active });
      state.settings[id] = { gate: true, qa: "" };
      log(state, actor, "Project added", id, name);
    }
    save(state);
  }
  function saveNotificationRule(state, actor, event, values) {
    requireAccess(state, actor, "configure", "", "Notification rules");
    if (!Object.hasOwn(state.rules, event) || !["assignee", "project"].includes(values.audience) || !String(values.wording || "").trim()) {
      throw new Error("Choose a valid event and recipient, and enter message wording.");
    }
    const next = { ...state.rules[event], audience: values.audience, wording: values.wording.trim(), email: !!values.email, push: !!values.push };
    if (values.template && !state.notificationTemplates.some(template => template.id === values.template)) throw new Error("Choose an existing template.");
    next.template = values.template || "";
    if (event === "update") next.digest = !!values.digest;
    if (event === "due") {
      const days = Number(values.threshold);
      if (String(values.threshold ?? "").trim() === "" || !Number.isInteger(days) || days < 0 || days > 30) throw new Error("Enter a whole number from 0 to 30 warning days.");
      next.threshold = days;
    }
    state.rules[event] = next;
    log(state, actor, "Notification rule saved", event, next.wording);
    save(state);
  }
  function saveNotificationTemplate(state, actor, values, id = null) {
    requireAccess(state, actor, "configure", "", "Notification templates");
    const name = values.name.trim();
    const wording = values.wording.trim();
    if (!name || !wording || state.notificationTemplates.some(template => template.id !== id && template.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("Enter unique template name and message wording.");
    }
    const existing = state.notificationTemplates.find(template => template.id === id);
    if (id && !existing) throw new Error("Template no longer exists.");
    if (existing) Object.assign(existing, { name, wording });
    else state.notificationTemplates.push({ id: crypto.randomUUID(), name, wording });
    log(state, actor, "Notification template saved", name, ""); save(state);
  }
  function removeNotificationTemplate(state, actor, id) {
    requireAccess(state, actor, "configure", "", "Notification templates");
    if (Object.values(state.rules).some(rule => rule.template === id)) throw new Error("Detach this template from its notification rules before deleting it.");
    state.notificationTemplates = state.notificationTemplates.filter(template => template.id !== id);
    log(state, actor, "Notification template deleted", id, ""); save(state);
  }
  function addCustomRole(state, actor, value, positions) {
    requireAccess(state, actor, "configure", "", "Role permissions");
    const role = String(value || "").trim();
    const eligible = [...new Set(positions.filter(position => position !== "Admin" && Object.hasOwn(positionRoles, position)))];
    if (!/^[\p{L}][\p{L}\p{N} -]{1,39}$/u.test(role) || !eligible.length ||
      Object.keys(state.permissions).some(name => name.toLowerCase() === role.toLowerCase()) || Object.hasOwn(Object.prototype, role)) {
      throw new Error("Enter a unique role name and choose at least one eligible position.");
    }
    state.customRoles[role] = eligible;
    state.permissions[role] = [];
    log(state, actor, "Project role added", role, eligible.join(", ")); save(state);
  }
  function defaultAssignee(state, project) {
    const member = state.settings[project]?.assignee;
    return scopedAssignee(state, member, project) ? member : "";
  }
  function saveDefaultAssignee(state, actor, project, member) {
    requireAccess(state, actor, "manage team", project);
    if (member && !scopedAssignee(state, member, project)) throw new Error("Choose an active project member.");
    state.settings[project].assignee = member || "";
    log(state, actor, "Default assignee updated", project, people[member]?.name || "None"); save(state);
  }
  function renameStaff(state, actor, id, value) {
    requireAccess(state, actor, "configure", "", "Staff access");
    const name = String(value || "").trim();
    if (!Object.hasOwn(people, id) || !name || name.length > 80) throw new Error("Enter a staff name of up to 80 characters.");
    const person = { ...people[id], email: staffEmail(id), name };
    people[id] = person; state.addedStaff[id] = person;
    log(state, actor, "Staff name updated", id, name); save(state);
  }
  function addTeamMember(state, actor, project, member) {
    requireAccess(state, actor, "manage team", project);
    if (!activeStaff(state, member)) throw new Error("Choose an active Penril staff member.");
    if (scoped(state, member, project)) throw new Error("This person is already on the project team.");
    const team = state.projectRoles[project] ??= {};
    team[member] = allowedRoles(member)[0];
    log(state, actor, "Team member added", project, people[member].name + " · " + team[member]);
    save(state);
  }
  function changeStaffAccess(state, actor, member, enabled) {
    requireAccess(state, actor, "configure", "", "Staff access");
    if (!Object.hasOwn(people, member) || member === actor) throw new Error("Choose another staff account.");
    state.disabledStaff = state.disabledStaff.filter(id => id !== member);
    if (!enabled) state.disabledStaff.push(member);
    log(state, actor, enabled ? "Staff access enabled" : "Staff access disabled", member, people[member].name);
    save(state);
  }
  function addStaff(state, actor, { email, displayName, position, active = true }) {
    requireAccess(state, actor, "configure", "", "Add User");
    const address = String(email || "").trim().toLowerCase();
    const name = String(displayName || "").trim();
    if (!/^[^\s@]+@penril\.net$/i.test(address) || address.length > 254) throw new Error("Enter a valid Penril email ending in @penril.net.");
    if (!name || name.length > 80 || !Object.hasOwn(positionRoles, position)) throw new Error("Enter a display name and choose a valid position.");
    if (Object.keys(people).some(id => staffEmail(id).toLowerCase() === address)) throw new Error("A user with this Penril email already exists.");
    const id = "staff-" + crypto.randomUUID();
    const words = name.split(/\s+/);
    const initials = (words.length > 1 ? words[0][0] + words.at(-1)[0] : name.slice(0, 2)).toUpperCase();
    const person = { name, email: address, position, initials, color: "violet" };
    state.addedStaff[id] = person;
    people[id] = person;
    if (!active) state.disabledStaff.push(id);
    log(state, actor, "Staff user added", address, name + " · " + position + (active ? " · Active" : " · Inactive"));
    try { save(state); }
    catch (error) {
      delete state.addedStaff[id];
      delete people[id];
      if (!active) state.disabledStaff.pop();
      state.audit.shift();
      throw error;
    }
    return id;
  }
  function changeReadGrant(state, actor, person, scope, target, granted) {
    requireAccess(state, actor, "configure", "", "Scope grants");
    if (!Object.hasOwn(people, person) || !((scope === "project" && state.projects.some(p => p.id === target)) ||
      (scope === "customer" && state.clients.includes(target)))) throw new Error("Choose a person and a valid customer or project.");
    state.readGrants = state.readGrants.filter(grant => grant.person !== person || grant.scope !== scope || grant.target !== target);
    if (granted) state.readGrants.push({ person, scope, target });
    log(state, actor, granted ? "Read grant added" : "Read grant revoked", target, people[person].name + " · " + scope);
    save(state);
  }
  function removeTeamMember(state, actor, project, member) {
    requireAccess(state, actor, "manage team", project);
    const role = roleFor(state, member, project);
    if (!role) throw new Error("This person is no longer on the project team.");
    const settings = state.settings[project];
    const previousQa = settings.qa;
    const previousDefault = settings.assignee;
    delete state.projectRoles[project][member];
    if (previousQa === member) settings.qa = "";
    if (previousDefault === member) settings.assignee = "";
    log(state, actor, "Team member removed", project, people[member].name + " · " + role);
    try { save(state); }
    catch (error) {
      state.projectRoles[project][member] = role;
      settings.qa = previousQa;
      settings.assignee = previousDefault;
      state.audit.shift();
      throw error;
    }
  }
  function saveTeamRoles(state, actor, project, changes) {
    requireAccess(state, actor, "manage team", project);
    const team = state.projectRoles[project] || {};
    for (const [member, role] of Object.entries(changes)) {
      if (!scoped(state, member, project) || !allowedRoles(member, state).includes(role)) {
        log(state, actor, "manage team", project, "The member or role is not eligible for this project.", "403");
        save(state);
        throw new Error("403 · Choose an existing team member and a role allowed by their position.");
      }
    }
    if (!Object.keys(changes).length) return;
    Object.assign(team, changes);
    log(state, actor, "Project roles saved", project, Object.keys(changes).length + " roles submitted");
    save(state);
  }
  function send(state, type, task, actor, detail, forcedRecipient, excludedRecipient) {
    const rule = state.rules[type];
    const channels = ["email", "push"].filter(channel => rule[channel]);
    if (!channels.length) return;
    let recipients = rule.audience === "project" ? Object.keys(people) : [task.assignee];
    if (forcedRecipient) recipients = [forcedRecipient];
    const projectAudience = rule.audience === "project" && !forcedRecipient;
    recipients = recipients.filter(id => activeStaff(state, id) && id !== excludedRecipient &&
      (scoped(state, id, task.project) || (projectAudience && explicitRead(state, id, task.project) && !task.parent)) &&
      !(type === "update" && !forcedRecipient && id === actor));
    for (const recipient of recipients) {
      state.outbox.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36), recipient, task: task.id, project: task.project, type, channels,
        mode: type === "update" && rule.digest && !forcedRecipient ? "Digest" : "Immediate", wording: state.notificationTemplates.find(template => template.id === rule.template)?.wording || rule.wording, detail, date: state.date, read: false });
    }
  }
  const childOf = (state, task) => state.tasks.find(item => item.parent === task.id);
  function createChild(state, actor, task) {
    const existing = childOf(state, task);
    if (existing) return existing;
    const qa = state.settings[task.project].qa;
    const child = { id: task.project + "-" + state.next++, title: "QA: " + task.title, project: task.project, parent: task.id, status: "To do",
      priority: task.priority, assignee: qa && can(state, qa, "qa", task.project) ? qa : "", due: task.due, description: "", outcome: "Pending" };
    state.tasks.push(child);
    log(state, actor, "QA subtask created", child.id, child.assignee ? "Routed to " + people[child.assignee].name : "Routed to project QA queue");
    if (child.assignee) send(state, "assignment", child, actor, "QA subtask assigned", child.assignee);
    return child;
  }
  function putTask(state, actor, project, values, existing) {
    const { title, description, assignee, due, status, priority, testing } = values;
    if (existing?.parent) throw new Error("Use QA actions to update the linked subtask.");
    if (!title.trim() || !scopedAssignee(state, assignee, project) || !due || !statuses.includes(status) || !priorities.includes(priority)) {
      throw new Error("Enter a title, a scoped assignee, a due date, and valid task details.");
    }
    const linked = existing && childOf(state, existing);
    if (status === "Done") enforceClosure(state, project, linked, testing);
    const task = { ...existing, id: existing?.id || project + "-" + state.next++, project, title: title.trim(), description, assignee, due, status, priority, testing };
    if (existing) Object.assign(existing, task);
    else state.tasks.push(task);
    log(state, actor, existing ? "Task updated" : "Task created", task.id, task.title + " · " + task.status);
    if (testing) createChild(state, actor, task);
    return task;
  }
  function scopedAssignee(state, assignee, project) {
    return activeStaff(state, assignee) && scoped(state, assignee, project);
  }
  function enforceClosure(state, project, linked, testing) {
    if (state.settings[project].gate && (linked ? linked.outcome !== "Pass" : testing)) {
      const error = new Error("QA closure rule · Record a passing QA outcome before closing this task.");
      error.code = "QA_PENDING";
      throw error;
    }
  }
  function claimQA(state, actor, task) {
    requireAccess(state, actor, "qa", task.project, task.id);
    if (!task.parent || task.outcome !== "Pending" || (task.assignee && can(state, task.assignee, "qa", task.project))) {
      throw new Error("Only open, unassigned QA work can be claimed.");
    }
    task.assignee = actor;
    task.status = "In progress";
    log(state, actor, "QA subtask claimed", task.id, task.title);
    send(state, "assignment", task, actor, task.title);
    save(state);
  }
  function savePortalScope(state, actor, projectIds) {
    requireAccess(state, actor, "configure", "", "Support Portal scope");
    state.portal.approved = [...new Set(projectIds)].filter(id => state.projects.some(p => p.id === id));
    log(state, actor, "Support Portal scope saved", "Support Portal", state.portal.approved.join(", "));
    save(state);
  }
  function requirePortalScope(state, action, project) {
    if (state.portal.approved.includes(project) && state.projects.some(p => p.id === project && projectActive(state, p))) return;
    log(state, "support-portal", action, project, "Project is outside the service scope.", "403");
    save(state);
    throw new Error("403 · Support Portal is not approved for this project.");
  }
  function createPortalTask(state, actor, values) {
    requireAccess(state, actor, "configure", "", "Support Portal preview");
    const project = values.project;
    requirePortalScope(state, "Portal create task", project);
    const ticket = String(values.ticket || "").trim();
    if (!ticket) throw new Error("Enter a stable ticket ID.");
    const existing = state.portal.tickets.find(link => link.ticket === ticket);
    if (existing) {
      if (existing.project !== project) throw new Error("That ticket already belongs to a different project.");
      if (!state.tasks.some(task => task.id === existing.task)) throw new Error("The linked task was deleted. Review the ticket link before retrying.");
      return { link: existing, replay: true };
    }
    const task = putTask(state, "support-portal", project, { ...values, assignee: values.assignee || defaultAssignee(state, project), status: "To do", priority: "Medium" });
    const link = { ticket, project, task: task.id, closed: false };
    state.portal.tickets.push(link);
    send(state, "assignment", task, "support-portal", task.title);
    log(state, "support-portal", "Portal ticket linked", task.id, ticket);
    save(state);
    return { link, replay: false };
  }
  function closePortalTask(state, actor, ticket) {
    requireAccess(state, actor, "configure", "", "Support Portal preview");
    const link = state.portal.tickets.find(item => item.ticket === String(ticket || "").trim());
    if (!link) throw new Error("No task is linked to that ticket.");
    requirePortalScope(state, "Portal close task", link.project);
    if (link.closed) return { link, replay: true };
    const task = state.tasks.find(item => item.id === link.task);
    if (!task) throw new Error("The linked task was deleted.");
    enforceClosure(state, task.project, childOf(state, task), task.testing);
    task.status = "Done";
    link.closed = true;
    log(state, "support-portal", "Portal task closed", task.id, link.ticket);
    send(state, "update", task, "support-portal", task.title);
    save(state);
    return { link, replay: false };
  }
  const portalUpdateTypes = ["First reply", "Request information", "Investigation update", "Findings / RCA", "Final resolution", "Closure follow-up"];
  const canPostPortalUpdate = (state, actor, task) => task.assignee === actor && can(state, actor, "edit", task.project) &&
    ["Developer", "Senior Developer"].includes(people[actor]?.position);
  function addProgressUpdate(state, actor, taskId, { channel, progress, message, type }) {
    const task = state.tasks.find(item => item.id === taskId && !item.parent);
    if (!task) throw new Error("The task is no longer available.");
    if (!["internal", "portal"].includes(channel)) throw new Error("Choose an update channel.");
    const portal = channel === "portal";
    requireAccess(state, actor, "edit", task.project, task.id);
    if (portal && !canPostPortalUpdate(state, actor, task)) {
      log(state, actor, "Portal progress update", task.id, "Only the assigned support engineer can post a customer update.", "403");
      save(state);
      throw new Error("403 · Only the assigned support engineer can post a customer update.");
    }
    if (portal) {
      if (!state.portal.tickets.some(link => link.task === task.id)) throw new Error("This task has no linked Portal ticket.");
      requirePortalScope(state, "Portal progress update", task.project);
      if (!portalUpdateTypes.includes(type)) throw new Error("Choose a Portal update type.");
    }
    const note = String(message ?? "").trim();
    const percent = Number(progress);
    if (!note || String(progress ?? "").trim() === "" || !Number.isInteger(percent) || percent < 0 || percent > 100) {
      throw new Error("Enter a progress value from 0 to 100 and an update note.");
    }
    const update = { id: crypto.randomUUID(), at: new Date().toISOString(), actor, progress: percent, message: note, channel, type: portal ? type : "Internal progress" };
    (task.progressUpdates ??= []).unshift(update);
    log(state, actor, portal ? "Portal progress synced" : "Internal progress saved", task.id, percent + "% · " + update.type);
    send(state, "update", task, actor, portal ? "Customer update synced from Support Portal" : "Internal progress updated");
    save(state);
    return update;
  }
  function saveTask(state, actor, project, values, existing) {
    requireAccess(state, actor, existing ? "edit" : "create", project, existing?.id);
    if (!!values.testing !== !!existing?.testing) requireAccess(state, actor, "needs testing", project, existing?.id);
    const before = existing?.assignee;
    const task = putTask(state, actor, project, values, existing);
    if (before !== task.assignee) send(state, "assignment", task, actor, task.title);
    if (existing) send(state, "update", task, actor, task.title);
    save(state);
    return task;
  }
  function testCaseSummary(task) {
    const cases = task.testCases || [];
    const passed = cases.filter(item => item.result === "Pass").length;
    const failed = cases.filter(item => item.result === "Fail").length;
    return { total: cases.length, passed, failed, pending: cases.length - passed - failed };
  }
  function recordTestCaseResult(state, actor, task, index, result) {
    requireAccess(state, actor, "qa", task.project, task.id);
    const testCase = task.parent && task.testCases?.[index];
    if (!testCase || !["Pending", "Pass", "Fail"].includes(result)) throw new Error("Choose a valid test case result.");
    if (task.outcome !== "Pending") throw new Error("Request a retest before changing case results.");
    const previous = testCase.result || "Pending";
    if (previous === result) return;
    testCase.result = result;
    log(state, actor, "Test case result recorded", task.id, "Case " + (index + 1) + " · " + previous + " → " + result);
    try { save(state); }
    catch (error) {
      testCase.result = previous;
      state.audit.shift();
      throw error;
    }
  }
  function recordQA(state, actor, task, outcome, details = {}) {
    requireAccess(state, actor, "qa", task.project, task.id);
    if (!task.parent || !["Pass", "Fail", "Pending"].includes(outcome)) throw new Error("Choose a valid QA outcome.");
    const parent = state.tasks.find(item => item.id === task.parent);
    if (outcome === "Pending") {
      if (task.outcome === "Pending") throw new Error("This QA run is already pending.");
      for (const testCase of task.testCases || []) testCase.result = "Pending";
    } else {
      if (task.outcome !== "Pending") throw new Error("Request a retest before recording another outcome.");
      const summary = testCaseSummary(task);
      if (!summary.total || summary.pending) throw new Error("Upload test cases and mark each case Pass or Fail before recording the overall outcome.");
      if (outcome !== (summary.failed ? "Fail" : "Pass")) throw new Error("Choose Fail if any case failed, or Pass if all cases passed.");
      const report = Object.fromEntries(["rootCause", "solution", "comment"].map(field => [field, String(details[field] ?? "").trim()]));
      if (Object.values(report).some(value => !value)) throw new Error("Enter a root cause, solution, and comment.");
      task.qaReport = { ...report, outcome };
    }
    task.outcome = outcome;
    task.status = outcome === "Pending" ? "To do" : "Done";
    log(state, actor, "QA " + (outcome === "Pending" ? "retest requested" : outcome.toLowerCase()), task.id, outcome === "Pending" ? parent.title : task.qaReport.comment);
    const reopens = outcome === "Fail" || (outcome === "Pending" && state.settings[parent.project].gate && parent.status === "Done");
    if (reopens) {
      parent.status = "In progress";
      log(state, actor, "Parent reopened", parent.id, "QA " + outcome.toLowerCase());
      send(state, "update", parent, actor, "QA " + outcome.toLowerCase() + " · Parent reopened", parent.assignee);
    }
    send(state, "update", parent, actor, "QA " + outcome.toLowerCase() + " · " + parent.title, undefined, reopens ? parent.assignee : undefined);
    save(state);
  }
  function parseTestCases(csv) {
    const rows = [];
    let row = [], cell = "", quoted = false, closedQuote = false;
    const endCell = () => { row.push(cell.trim()); cell = ""; closedQuote = false; };
    const endRow = () => {
      endCell();
      if (row.some(Boolean)) rows.push(row);
      row = [];
    };
    csv = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    for (let i = 0; i < csv.length; i++) {
      const char = csv[i];
      if (quoted) {
        if (char === '"' && csv[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') { quoted = false; closedQuote = true; }
        else cell += char;
      } else if (char === ",") endCell();
      else if (char === "\n") endRow();
      else if (char === '"' && !cell && !closedQuote) quoted = true;
      else if (char === '"' || closedQuote) throw new Error("Check the CSV for misplaced quotation marks.");
      else cell += char;
    }
    if (quoted) throw new Error("A quoted CSV field is missing its closing quotation mark.");
    endRow();
    const headers = rows.shift()?.map(value => value.toLowerCase()) || [];
    const fields = ["title", "steps", "expected_result"];
    if (!headers.includes("title") || headers.some(h => !fields.includes(h)) || new Set(headers).size !== headers.length) {
      throw new Error("Use the CSV template with a title column and optional steps and expected_result columns.");
    }
    if (!rows.length) throw new Error("Add at least one test case below the header.");
    return rows.map((values, i) => {
      if (values.length !== headers.length || !values[headers.indexOf("title")]) {
        throw new Error("Test case row " + (i + 2) + " needs a title and the same number of columns as the header.");
      }
      const fieldsByName = Object.fromEntries(headers.map((h, index) => [h, values[index]]));
      return { title: fieldsByName.title, steps: fieldsByName.steps || "", expected: fieldsByName.expected_result || "" };
    });
  }
  function importTestCases(state, actor, taskId, csv) {
    const task = state.tasks.find(item => item.id === taskId && item.parent);
    if (!task) throw new Error("The QA task is no longer available.");
    requireAccess(state, actor, "qa", task.project, task.id);
    if (task.outcome !== "Pending") throw new Error("Request a retest to upload more test cases.");
    const cases = parseTestCases(csv);
    const originalCases = task.testCases;
    task.testCases = [...(originalCases || []), ...cases];
    log(state, actor, "Test cases imported", task.id, cases.length + " test cases added");
    try { save(state); }
    catch {
      task.testCases = originalCases;
      state.audit.shift();
      throw new Error("The browser could not save this upload. Check available browser storage.");
    }
    return cases.length;
  }
  function removeTask(state, actor, task) {
    requireAccess(state, actor, "delete", task.project, task.id);
    if (task.parent) throw new Error("Delete the parent task to remove its QA subtask.");
    const child = childOf(state, task);
    state.tasks = state.tasks.filter(item => item.id !== task.id && item.id !== child?.id);
    log(state, actor, "Task deleted", task.id, task.title);
    if (child) log(state, actor, "QA subtask deleted", child.id, "Parent task deleted");
    send(state, "update", task, actor, "Task deleted · " + task.title);
    save(state);
  }
  function reminders(state) {
    for (const task of state.tasks.filter(item => item.status !== "Done" && item.due)) {
      const remaining = daysUntil(task.due, state.date);
      if (remaining > state.rules.due.threshold) continue;
      const event = task.id + "|" + task.due + "|" + (remaining < 0 ? state.date : "near");
      if (state.reminded[event]) continue;
      state.reminded[event] = true;
      send(state, "due", task, null, (remaining < 0 ? "Overdue" : remaining === 0 ? "Due today" : "Due in " + remaining + " days") + " · " + task.title);
    }
    save(state);
  }
  return { people, positionRoles, allowedRoles, statuses, priorities, portalUpdateTypes, today, plus, daysUntil, seed, load, save, roleFor, scoped, activeStaff, currentStaffId, projectActive, staffEmail, explicitRead, can, log, requireAccess, saveClient, saveProject, saveNotificationRule, saveNotificationTemplate, removeNotificationTemplate, addCustomRole, defaultAssignee, saveDefaultAssignee, renameStaff, addTeamMember, addStaff, changeStaffAccess, changeReadGrant, removeTeamMember, saveTeamRoles, childOf, saveTask, claimQA, savePortalScope, createPortalTask, closePortalTask, canPostPortalUpdate, addProgressUpdate, testCaseSummary, recordTestCaseResult, recordQA, importTestCases, removeTask, reminders };
})();

export default TMS;
