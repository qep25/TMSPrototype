import assert from "node:assert/strict";
import test from "node:test";
import TMS from "../model.js";

let saved;
globalThis.localStorage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
function freshState() {
  saved = null;
  return TMS.load();
}

test("Saved prototype data keeps assignments and access when demo staff IDs change", () => {
  const state = freshState();
  delete state.staffIdVersion;
  const task = state.tasks.find(item => item.id === "TMS-101");
  task.assignee = "danial";
  task.progressUpdates = [{ actor: "danial", message: "Original note" }];
  state.projectRoles.TMS = { danial: "PM", sara: "QA" };
  state.grants.danial = ["TMS"];
  delete state.grants.ali;
  state.settings.TMS = { gate: true, qa: "sara", assignee: "danial" };
  state.readGrants = [{ person: "imran", scope: "project", target: "MBB" }];
  state.disabledStaff = ["gabby"];
  state.outbox = [{ recipient: "danial", task: task.id }];
  state.audit = [{ actor: "admin", action: "Staff access disabled", target: "gabby" }];
  TMS.save(state);

  const migrated = TMS.load();
  const savedTask = migrated.tasks.find(item => item.id === task.id);
  assert.deepEqual(migrated.projectRoles.TMS, { ali: "PM", hong: "QA" });
  assert.deepEqual(migrated.settings.TMS, { gate: true, qa: "hong", assignee: "ali" });
  assert.equal(savedTask.assignee, "ali");
  assert.deepEqual(savedTask.progressUpdates, [{ actor: "ali", message: "Original note" }]);
  assert.deepEqual(migrated.grants.ali, ["TMS"]);
  assert.equal(TMS.can(migrated, "keevan", "view", "MBB"), true);
  assert.equal(TMS.activeStaff(migrated, "hajar"), false);
  assert.equal(migrated.outbox[0].recipient, "ali");
  assert.deepEqual(migrated.audit[0], { actor: "raju", action: "Staff access disabled", target: "hajar" });
  assert.equal(TMS.currentStaffId("danial"), "ali");
  assert.equal(TMS.currentStaffId("staff-custom"), "staff-custom");
});

test("Portal progress mirrors into TMS while internal progress has a separate audience", () => {
  const state = freshState();
  const link = state.portal.tickets.find(ticket => ticket.ticket === "DEMO-7820");
  const task = state.tasks.find(task => task.id === link.task);
  assert.equal(TMS.canPostPortalUpdate(state, "abu", task), true);
  assert.equal(TMS.canPostPortalUpdate(state, "hajar", task), false);
  assert.throws(() => TMS.addProgressUpdate(state, "hajar", task.id, {
    channel: "portal", type: "First reply", progress: 25, message: "Rejected"
  }), /403/);
  TMS.addProgressUpdate(state, "abu", task.id, { channel: "portal", type: "First reply", progress: 25, message: "We are investigating." });
  TMS.addProgressUpdate(state, "abu", task.id, { channel: "internal", progress: 45, message: "Check staging job logs." });
  const persisted = TMS.load().tasks.find(item => item.id === task.id);
  assert.deepEqual(persisted.progressUpdates.filter(update => update.channel === "portal").map(update => [update.progress, update.message]), [[25, "We are investigating."]]);
  assert.equal(persisted.progressUpdates[0].channel, "internal");
  assert.ok(state.outbox.some(event => event.detail === "Internal progress updated"));
  assert.equal(state.outbox.some(event => event.detail === "Check staging job logs."), false);
  TMS.savePortalScope(state, "raju", ["TMS"]);
  assert.throws(() => TMS.addProgressUpdate(state, "abu", task.id, { channel: "portal", type: "First reply", progress: 30, message: "Another note" }), /403/);
});

test("Support Portal links a create once, blocks close before QA, and replays a close", () => {
  const state = freshState();
  const create = { ticket: "DEMO-9001", project: "TMS", title: "Reconciliation exception", assignee: "abu", due: state.date, testing: true };
  const { link } = TMS.createPortalTask(state, "raju", create);
  assert.deepEqual(TMS.createPortalTask(state, "raju", create), { link, replay: true });
  assert.throws(() => TMS.closePortalTask(state, "raju", create.ticket), { code: "QA_PENDING" });
  const task = state.tasks.find(item => item.id === link.task);
  const qa = TMS.childOf(state, task);
  const csv = "title,steps,expected_result\n" + Array.from({ length: 150 }, (_, i) => `Case ${i + 1},Run comparison,Totals match`).join("\n");
  assert.equal(TMS.importTestCases(state, "hong", qa.id, csv), 150);
  for (let i = 0; i < 150; i++) TMS.recordTestCaseResult(state, "hong", qa, i, "Pass");
  TMS.recordQA(state, "hong", qa, "Pass", { rootCause: "None observed", solution: "Verified totals", comment: "Ready for closure" });
  assert.equal(TMS.closePortalTask(state, "raju", create.ticket).replay, false);
  assert.equal(task.status, "Done");
  assert.equal(TMS.closePortalTask(state, "raju", create.ticket).replay, true);
  assert.equal(state.audit.filter(entry => entry.action === "Portal task closed").length, 1);
});

test("Project PM, Viewer, QA, and Admin capabilities stay scoped", () => {
  const state = freshState();
  assert.equal(TMS.can(state, "ali", "manage team", "TMS"), true);
  assert.equal(TMS.can(state, "ali", "view", "OPS"), true);
  assert.equal(TMS.can(state, "ali", "manage team", "OPS"), false);
  assert.equal(TMS.can(state, "raju", "view", "OPS"), true);
  assert.equal(TMS.can(state, "keevan", "edit", "TMS"), false);
  assert.equal(TMS.can(state, "keevan", "view QA queue", "TMS"), false);
  assert.equal(TMS.can(state, "hong", "qa", "TMS"), true);
  assert.equal(TMS.can(state, "hong", "qa", "MBB"), false);
});

test("QA imports a CSV, records a failure, and reopens the parent with notification", () => {
  const state = freshState();
  const task = state.tasks.find(item => item.id === "TMS-105");
  const qa = TMS.childOf(state, task);
  assert.equal(TMS.importTestCases(state, "hong", qa.id, "title,steps,expected_result\nCheck rule,Try closure,Closure is blocked"), 1);
  TMS.recordTestCaseResult(state, "hong", qa, 0, "Fail");
  TMS.recordQA(state, "hong", qa, "Fail", { rootCause: "Missing rule", solution: "Apply validation", comment: "Closure was allowed" });
  assert.equal(task.status, "In progress");
  assert.equal(qa.outcome, "Fail");
  assert.ok(state.outbox.some(event => event.recipient === task.assignee && event.task === task.id && event.detail.includes("Parent reopened")));
});

test("Super Admin configures the client and project lifecycle and team defaults", () => {
  const state = freshState();
  TMS.saveClient(state, "raju", { name: "Example Bank", code: "EXB", active: true });
  TMS.saveProject(state, "raju", { name: "Payments", code: "EXP", customer: "Example Bank", active: true });
  TMS.addTeamMember(state, "raju", "EXP", "abu");
  TMS.changeReadGrant(state, "raju", "keevan", "customer", "Example Bank", true);
  TMS.saveDefaultAssignee(state, "raju", "EXP", "abu");
  assert.equal(TMS.defaultAssignee(state, "EXP"), "abu");
  TMS.saveClient(state, "raju", { name: "Example Banking", code: "EXB", active: false }, "Example Bank");
  assert.equal(state.projects.find(project => project.id === "EXP").customer, "Example Banking");
  assert.equal(TMS.can(state, "keevan", "view", "EXP"), true);
  assert.equal(TMS.can(state, "abu", "create", "EXP"), false);
  TMS.removeTeamMember(state, "raju", "EXP", "abu");
  assert.equal(TMS.defaultAssignee(state, "EXP"), "");
  assert.equal(TMS.can(state, "raju", "view QA queue", "TMS"), true);
  assert.equal(TMS.can(state, "raju", "qa", "TMS"), false);
});

test("Notification templates and custom project roles remain permission-scoped", () => {
  const state = freshState();
  TMS.saveNotificationTemplate(state, "raju", { name: "Assignment notice", wording: "Please review the assigned task." });
  const template = state.notificationTemplates[0].id;
  TMS.saveNotificationRule(state, "raju", "assignment", { audience: "assignee", wording: "Fallback", email: true, template });
  assert.throws(() => TMS.removeNotificationTemplate(state, "raju", template), /Detach/);
  TMS.addCustomRole(state, "raju", "Trainee", ["Developer"]);
  TMS.saveTeamRoles(state, "raju", "TMS", { keevan: "Trainee" });
  assert.equal(TMS.can(state, "keevan", "edit", "TMS"), false);
  assert.throws(() => TMS.saveTeamRoles(state, "raju", "TMS", { hong: "Trainee" }), /403/);
  TMS.saveTask(state, "raju", "TMS", { title: "Review", assignee: "keevan", due: state.date, status: "To do", priority: "Critical" });
  assert.equal(state.outbox[0].wording, "Please review the assigned task.");
});
