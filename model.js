"use strict";

const TMS = (() => {
  const people = {
    danial: { name: "Danial", role: "Member", initials: "DA", color: "blue" },
    aina: { name: "Aina", role: "PM", initials: "AI", color: "rose" },
    sara: { name: "Sara", role: "QA", initials: "SA", color: "violet" },
    imran: { name: "Imran", role: "Viewer", initials: "IM", color: "green" },
    admin: { name: "Alex", role: "Admin", initials: "AL", color: "amber" }
  };
  const projects = [
    { id: "TMS", name: "Tasks Management System", customer: "Penril Internal", color: "violet" },
    { id: "MOB", name: "Mobile Workspace", customer: "Penril Internal", color: "blue" },
    { id: "OPS", name: "Operations Portal", customer: "Northstar Labs", color: "amber" }
  ];
  const statuses = ["To do", "In progress", "In QA", "Done"];
  const priorities = ["Low", "Medium", "High"];
  const day = 86400000;
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format();
  const plus = (date, days) => new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
  const daysUntil = (due, date) => Math.round((Date.parse(due) - Date.parse(date)) / day);
  const key = "tms-review-v1";

  function seed() {
    const date = today();
    const examples = [
      [101, "Design mobile notification inbox", "To do", "Medium", "danial", 5],
      [102, "Define project scope permissions", "To do", "High", "aina", 2],
      [103, "Build task board filters", "In progress", "High", "danial", 1],
      [104, "Review admin console layout", "In progress", "Medium", "danial", -1],
      [105, "Validate task closure workflow", "In QA", "High", "aina", 3, true],
      [106, "Set up shared design tokens", "Done", "Low", "danial", -3],
      [107, "Map assignment notification events", "Done", "Medium", "aina", -2]
    ];
    const tasks = examples.map(([n, title, status, priority, assignee, offset, testing]) => ({
      id: "TMS-" + n, project: "TMS", title, status, priority, assignee, due: plus(date, offset),
      testing: !!testing, description: testing ? "Verify that the parent task cannot close until the linked QA work is resolved." : ""
    }));
    tasks.push(
      { id: "TMS-108", project: "TMS", title: "QA: Validate task closure workflow", status: "To do", priority: "High", assignee: "sara", due: plus(date, 3), parent: "TMS-105", outcome: "Pending", description: "" },
      { id: "MOB-109", project: "MOB", title: "Review navigation on mobile", status: "To do", priority: "Medium", assignee: "aina", due: plus(date, 4), description: "" },
      { id: "OPS-110", project: "OPS", title: "Review operations dashboard", status: "To do", priority: "Medium", assignee: "admin", due: plus(date, 6), description: "" }
    );
    return {
      tasks, next: 111, date, audit: [], outbox: [], reminded: {},
      grants: {
        danial: ["TMS"], aina: ["customer:Penril Internal"], sara: ["TMS"], imran: ["TMS"], admin: ["customer:Penril Internal", "OPS"]
      },
      permissions: { Admin: ["create", "edit", "delete"], PM: ["create", "edit", "delete"], Member: ["create", "edit"], QA: [], Viewer: [] },
      settings: Object.fromEntries(projects.map(p => [p.id, { gate: true, qa: p.id === "TMS" ? "sara" : "" }])),
      rules: {
        assignment: { audience: "assignee", email: true, push: true, wording: "Task assigned" },
        update: { audience: "project", email: true, push: true, digest: false, wording: "Task updated" },
        due: { audience: "assignee", email: true, push: true, threshold: 3, wording: "Due date reminder" }
      }
    };
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(key)) || seed(); }
    catch { return seed(); }
  }
  function save(state) { localStorage.setItem(key, JSON.stringify(state)); }
  function scoped(state, actor, projectId) {
    const project = projects.find(p => p.id === projectId);
    return !!project && state.grants[actor].some(grant => grant === project.id || grant === "customer:" + project.customer);
  }
  function can(state, actor, action, project) {
    const role = people[actor].role;
    if (action === "configure") return role === "Admin";
    if (!scoped(state, actor, project)) return false;
    if (action === "view") return true;
    if (action === "qa") return role === "QA";
    return state.permissions[role].includes(action);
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
  function send(state, type, task, actor, detail, forcedRecipient, excludedRecipient) {
    const rule = state.rules[type];
    const channels = ["email", "push"].filter(channel => rule[channel]);
    if (!channels.length) return;
    let recipients = rule.audience === "project" ? Object.keys(people) : [task.assignee];
    if (forcedRecipient) recipients = [forcedRecipient];
    recipients = recipients.filter(id => id && id !== excludedRecipient && scoped(state, id, task.project) && !(type === "update" && !forcedRecipient && id === actor));
    for (const recipient of recipients) {
      state.outbox.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36), recipient, task: task.id, type, channels,
        mode: type === "update" && rule.digest && !forcedRecipient ? "Digest" : "Immediate", wording: rule.wording, detail, date: state.date, read: false });
    }
  }
  const childOf = (state, task) => state.tasks.find(item => item.parent === task.id);
  function createChild(state, actor, task) {
    const existing = childOf(state, task);
    if (existing) return existing;
    const qa = state.settings[task.project].qa;
    const child = { id: task.project + "-" + state.next++, title: "QA: " + task.title, project: task.project, parent: task.id, status: "To do",
      priority: task.priority, assignee: qa && scoped(state, qa, task.project) ? qa : "", due: task.due, description: "", outcome: "Pending" };
    state.tasks.push(child);
    log(state, actor, "QA subtask created", child.id, child.assignee ? "Routed to " + people[child.assignee].name : "Routed to project QA queue");
    if (child.assignee) send(state, "assignment", child, actor, "QA subtask assigned", child.assignee);
    return child;
  }
  function putTask(state, actor, project, values, existing) {
    requireAccess(state, actor, existing ? "edit" : "create", project, existing?.id);
    const { title, description, assignee, due, status, priority, testing } = values;
    if (existing?.parent) throw new Error("Use QA actions to update the linked subtask.");
    if (!title.trim() || !scopedAssignee(state, assignee, project) || !due || !statuses.includes(status) || !priorities.includes(priority)) {
      throw new Error("Enter a title, a scoped assignee, a due date, and valid task details.");
    }
    const linked = existing && childOf(state, existing);
    if (status === "Done" && state.settings[project].gate && ((linked && linked.outcome !== "Pass") || (testing && !linked))) {
      throw new Error("QA closure rule · Record a passing QA outcome before closing this task.");
    }
    const task = { ...existing, id: existing?.id || project + "-" + state.next++, project, title: title.trim(), description, assignee, due, status, priority, testing };
    if (existing) Object.assign(existing, task);
    else state.tasks.push(task);
    log(state, actor, existing ? "Task updated" : "Task created", task.id, task.title + " · " + task.status);
    if (testing) createChild(state, actor, task);
    return task;
  }
  function scopedAssignee(state, assignee, project) {
    return !!people[assignee] && scoped(state, assignee, project);
  }
  function saveTask(state, actor, project, values, existing) {
    const before = existing?.assignee;
    const task = putTask(state, actor, project, values, existing);
    if (before !== task.assignee) send(state, "assignment", task, actor, task.title);
    if (existing) send(state, "update", task, actor, task.title);
    save(state);
    return task;
  }
  function recordQA(state, actor, task, outcome, notes) {
    requireAccess(state, actor, "qa", task.project, task.id);
    if (!task.parent || !["Pass", "Fail", "Pending"].includes(outcome)) throw new Error("Choose a valid QA outcome.");
    const parent = state.tasks.find(item => item.id === task.parent);
    task.outcome = outcome;
    task.notes = notes;
    task.status = outcome === "Pending" ? "To do" : "Done";
    log(state, actor, "QA " + (outcome === "Pending" ? "retest requested" : outcome.toLowerCase()), task.id, notes || parent.title);
    const reopens = outcome === "Fail" || (outcome === "Pending" && state.settings[parent.project].gate && parent.status === "Done");
    if (reopens) {
      parent.status = "In progress";
      log(state, actor, "Parent reopened", parent.id, "QA " + outcome.toLowerCase());
      send(state, "update", parent, actor, "QA " + outcome.toLowerCase() + " · Parent reopened", parent.assignee);
    }
    send(state, "update", parent, actor, "QA " + outcome.toLowerCase() + " · " + parent.title, undefined, reopens ? parent.assignee : undefined);
    save(state);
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
  return { people, projects, statuses, priorities, today, plus, daysUntil, seed, load, save, scoped, can, log, requireAccess, childOf, saveTask, recordQA, removeTask, reminders };
})();
