# Tasks Management System · Design and workflow

This document combines the team's use cases and requirements with the current Penril TMS web prototype. Sections 1–6 describe what the prototype does today. Sections 7–8 capture the team's findings, proposed Support Portal behavior, and decisions to resolve before API development. Prototype controls use simulated identities and browser-local data.

- Entry point · [TMS prototype](index.html)
- QA upload example · [Sample test cases](sample-test-cases.csv)

## 1. Sign in and choose a workspace user

1. Open the sign-in page. Select a demo user to fill their Penril email, such as `Ali@penril.net`, or enter a recognized demo address directly.
2. Select **Passkey** inside the email field, then confirm the simulated passkey prompt. Cancel returns to the email form.
3. The workspace opens with that user's projects and actions. Refreshing the same tab keeps the selected user.
4. Use the sidebar footer's **Change user** dropdown to switch demo identities immediately. If the new user cannot access the current page, the prototype returns to the project board. **Sign out** returns to the login page.

**Production boundary.** The prototype does not authenticate real passkeys. Production should establish the identity from a server-verified sign-in and session. The footer switcher is a demo control.

### Add a staff user manually

1. As Admin, open **Administration → Access Control → + Add User**.
2. Enter a unique `@penril.net` email and display name. Choose the staff position. **Active** starts checked, following the AMS add-user behavior. Clear it to save the account without enabling sign-in.
3. Save the account. An active user can use their registered email in the demo passkey flow. Assign the user to a team or add a read grant separately for project access.

## 2. Roles and project access

A **position** determines the default and allowed project roles. A **project membership** determines a person's role on a specific project. One person can hold different roles on different projects.

| Position | Default project role | Allowed project roles | Demo user |
| --- | --- | --- | --- |
| Admin | Admin | Admin | Raju |
| Project Manager | PM | PM, Viewer | Ali |
| Senior Developer | Member | PM, Member, Viewer | Abu |
| Developer | Member | Member, Viewer | Keevan |
| Senior QA | QA | PM, QA, Viewer | Hajar |
| QA | QA | QA, Viewer | Hong |

| Operation | Access rule |
| --- | --- |
| View a project board or a regular task | Admins and anyone with a PM role on at least one project can view all project boards in the prototype. Other users need project membership or an explicit customer or project read grant. A read grant does not give team, write, or QA access. |
| Create, edit, or delete regular tasks | Governed by the task permission matrix. The initial rules let Admin and project PMs create, edit, and delete. Members can create and edit. QA and Viewers have read access unless permissions are configured differently. |
| Open Roles & access | Admins see all administration sections. PMs see only **Project teams**, limited to projects they manage. |
| Create clients and projects | Admin only. |
| Add existing staff to a project | Admin or the project's PM. Adding someone assigns the default role for their position. |
| Change roles or remove existing team members | Admin or PM on that project. Role choices are limited by each person's position. |
| View QA Queue, test cases, QA reports, or QA subtask detail | QA and PM on the specific project. Global board visibility does not grant QA Queue access. |
| Claim unassigned QA work, upload cases, record results and overall outcomes, or request retests | QA on the specific project. PMs can review. |
| Change system configuration or view Audit trail | Admin only. |

**Example.** Hajar is a PM on Project 4 and a Viewer on Project 5. Hajar can manage Project 4's team and review its QA Queue. On Project 5, Hajar can read the board. Raju can open both boards and manage either team through Admin access.

## 3. Set up clients, projects, and teams

1. As an Admin, open **Roles & access → Clients and projects**. Choose an existing client, or add one. Create a project with a name and a unique project code.
2. As Admin or the project's PM, use **Add a team member** at the top of **Roles & access**. Select a project you manage and an active staff member, then select **Add to project**. A person can have only one membership per project.
3. Open the project under **Project teams**. Assigned people appear under **PM**, **Member**, **QA**, and **Viewer**. Empty groups show **Unassigned**. An Admin group appears when a system Admin is explicitly assigned to the team.
4. As Admin or the project's PM, choose a permitted role for an existing member and select **Save roles**. The person moves to the new role group.
5. To remove a member, select **Remove** beside their name and confirm. The project role ends and the change is audited. Existing tasks stay in the project for reassignment. If the person was the default QA assignee, future QA work routes to the queue until a QA assignee is configured.

Project boards show the client, project code, and effective role. A client's projects can have different teams.

Admins can manage individual staff accounts in **Access Control**. Under **Roles & access**, they can grant and revoke read access to a whole customer or individual project separately from team membership.

## 4. Find, assign, and track tasks

- **Project board** shows tasks in **To do**, **In progress**, **In QA**, and **Done**. Switch between **Board** and **List**, search by task title, ID, or assignee, or select **My tasks** to filter the current project.
- **My assignments** shows the signed-in user's tasks across accessible projects, grouped by client and project. Open a task or jump to the corresponding board.
- **New task** collects a title, optional description, team assignee, due date, status, priority, and **Needs testing**. Assignees must be active team members. Setting or clearing **Needs testing** requires its own role permission.
- **Task details** shows the client, project, current assignee, due date, status, and any linked QA outcome. Edit, reassignment, and deletion depend on permissions. Confirmed deletion removes the parent and its linked QA subtask and records them in the audit trail.

### Task and QA lifecycle

```mermaid
flowchart TD
    A["Create or edit a task"] --> B{"Needs testing enabled?"}
    B -->|No| C["Continue through the project board"]
    B -->|Yes| D["Create or reuse one linked QA subtask"]
    D --> E["QA uploads cases and marks each Pass or Fail"]
    E --> F["QA records overall outcome and report"]
    F -->|Pass| G["Task editor can move parent to Done"]
    F -->|Fail| H["Parent returns to In progress"]
    H --> I["Assignee receives reopen notification"]
    I --> J["QA requests a retest after the fix"]
    J --> E
```

**Closure rule.** The default project setting requires a linked QA outcome of **Pass** before the parent can move to **Done**. A pass enables closure without closing the parent automatically. The Admin can turn the setting off per project. Clearing **Needs testing** on a task that already has a QA subtask does not remove that QA work or its closure requirement.

## 5. Run QA and record the outcome

The queue is organized as **Project → Task → Test cases**. Each task shows its overall outcome and the numbers of passed, failed, and pending cases.

1. As the project's QA, open the task in **QA Queue**. Use **Claim QA work** to pick up an unassigned item. Use **Upload test cases** or download the CSV template.
2. Upload a CSV of up to 1 MB. Each data row represents one test case. The header is `title,steps,expected_result`. A title is required, and steps and expected result are optional. A successful upload appends cases to the current task. The prototype has been checked with 150 cases in one upload.
3. Expand a case to review its steps and expected result. Choose **Pass** or **Fail** beside each case. Case changes save individually while the run is pending.
4. Select **Record overall outcome**. Enter **Root cause**, **Solution**, and **Comment**, then save. At least one test case is required and all must be marked. The overall outcome is **Pass** when every case passed and **Fail** when any case failed.
5. Review the report in the queue or QA details. PMs see the case results and report in read-only form.
6. After finalization, case results and uploads are locked. QA can use **Request retest** to reset all case results to **Pending**. The previous report remains available during the retest. On a new final outcome, the displayed report is replaced. Requesting a retest also reopens an already closed parent when the closure rule applies.

An overall **Fail** reopens the parent as **In progress** and queues a notification for the assignee according to the configured channels. A normal project member can see the linked QA outcome on the parent without opening test cases or QA details.

## 6. Notifications and audit

| Event | Default behavior |
| --- | --- |
| Task assigned or reassigned | Queue immediate email and push events for the assignee. |
| Task updated | Queue email and push events for eligible project members, excluding the editor. Admin can mark project updates for digest delivery. |
| Task due soon or overdue | Warn within the configured threshold, initially three days. Overdue reminders can repeat daily until the task is closed. **Advance 1 day** demonstrates this in the prototype. |
| QA failure | Reopen the parent and queue an immediate update for its assignee, using configured update channels. |
| Request denied | Show **403 · Access denied** and write an audit entry with actor, action, target, and result. |

Admins can configure recipients, channels, message wording, and the due-date threshold. The **Notifications** inbox previews events and allows the user to mark them read. Email, push, and digest are simulated.

Use **Try 403 preview** on the project board to exercise denial. As Raju, open **Audit trail** to verify the entry. The audit also records team changes, task changes and deletions, QA imports, test case results, and overall outcomes. Audit times display in Malaysia time.

## 7. Team findings and production requirements

### Use cases by role

| Role | Use cases from the team |
| --- | --- |
| System Admin | Manage Penril staff access, register customers and projects, configure roles and permissions, and grant or revoke customer or project access. Configure QA closure and notifications. Review the audit trail, including denied requests. Whether Admin should automatically read every project's tasks is open. |
| Project Manager | Manage assigned projects and teams. Add existing Penril staff to those projects, assign project roles, and separately assign or reassign tasks. View the board, track progress, set due dates, and update tasks within permitted statuses. |
| Member, including engineers | View tasks within scope. Engineers investigate assigned issues, implement fixes, update progress where permitted, and rework failed fixes. An authorized Member can flag **Needs testing**. The stage for doing this is open. |
| QA | View scoped QA subtasks, work on an assigned test or pick up work from the queue, verify the fix, record Pass or Fail, and retest after a failure. Include test notes where required. Failure must notify the parent task's assignee. |
| Viewer | Read the board and task details within granted scope. Follow progress and read any history the project exposes to viewers. |

### Requirements and prototype gaps

| Area | Production requirement | Current prototype or gap |
| --- | --- | --- |
| Staff sign-in | Let Penril staff sign in. Complete the **HRM FIDO2 investigation** and confirm how TMS maps sign-in identities to staff records. | Demo email and simulated passkey confirmation. Admin can manually add Penril staff and enable or disable sign-in. The **Active** checkbox is checked by default. HRM-backed provisioning, verification, and revocation still need to be designed. |
| Customer, project, and team administration | Admin manages customer organizations, projects, roles, and system settings. Organize work by **customer → project → task**. A project PM can add existing Penril staff and assign roles on a managed project. | Admin and project PMs can add existing staff, change project roles, and remove members on projects they manage. Task assignment is separate. |
| Permission and scope checks | Support configurable roles and explicit customer- or project-level grants. Check both permission and scope on applicable requests, including reads. Deny by default, return audited `403` for forbidden requests from authenticated callers, and audit task changes and deletions. QA alone can record outcomes. System Admin alone can configure the system. | Task permissions are editable for the seeded roles. Explicit customer and project grants are read-only. Admin and users with a PM role on any project still have global board visibility. The 403 and audit flow is simulated locally. |
| Task and QA workflow | Let eligible staff view, assign, and update tasks, including due dates and status. **Needs testing** creates one linked QA subtask, routed to a named tester or the QA Queue. Failure reopens the parent and notifies its assignee. Parent closure is blocked while QA is open by default, configurable per project. | QA can claim unassigned work and record results. The prototype requires marked test cases plus a root cause, solution, and comment for a final result. The existing closure gate requires **Pass**. The permission for **Needs testing** is configurable. |
| Notifications | Send immediate email and push for assignment or reassignment. Notify staff with project access of changes, excluding the editor. Warn three days before the due date by default and remind daily once overdue until closure. Configure recipients, channels, thresholds, and wording without redeploying. Store pending deliveries in a **database outbox** so they survive a restart. | The local inbox previews events and simulated reminder days. By default, project updates target team members and explicit read grantees for regular tasks. Actual email and push delivery, digest processing, and a restart-safe database outbox remain backend work. Email can be the first channel demonstrated. |
| Support Portal | Allow a trusted portal service to create and close linked TMS tasks in approved projects. Preserve the ticket link and enforce the project's QA closure policy. | Raju can use **Support Portal demo** to configure approved projects, send simulated requests, inspect ticket links, and replay successful requests. Service authentication and real HTTP endpoints remain backend work. |

### Support Portal integration · proposed

1. The Support Portal authenticates to TMS as a service. TMS authorizes the requested operation for the target project.
2. The portal calls the **create-task API** with a stable ticket ID and the information required to route and create the task. TMS creates the task and persists the ticket-to-task link. Proposed retry behavior returns the same task for a replay of the create request.
3. When the portal calls the **close-task API**, TMS finds the linked task, checks the service's close permission for that project, and applies the project's QA closure policy. Proposed retry behavior returns success when a previously successful close is replayed.
4. Agree on the request fields, ticket ID uniqueness scope, retry guarantees, and error responses before implementation. Test repeated and concurrent creates, a blocked close, and a replayed successful close.

## 8. Backend handoff and decisions

- **Authorization.** Check role and project scope on every request. Apply the same rules to direct task and QA links, imports, result writes, and team changes. Return **403** for forbidden access and persist the denial in the audit trail.
- **Core records.** Model client, project, staff identity, position, role and permission, customer or project grant, project membership, parent task, linked QA subtask, test case, QA outcome and report, portal ticket link, notification outbox entry, and audit event. Enforce one membership per user and project, and one linked QA subtask per parent.
- **Workflow consistency.** Save related changes together where possible. A QA failure must leave the QA outcome, reopened parent, audit entry, and notification event consistent. Enforce closure and eligible assignees on the server. Validate CSV content before accepting any batch.
- **Delivery.** Persist notification events for a delivery worker, define how digests are grouped and sent, and schedule due reminders in the agreed project time zone.

| Decision | What to confirm |
| --- | --- |
| Staff identity | What will HRM FIDO2 verify, which identifier maps to a TMS staff record, and how will passkey enrollment, recovery, and staff deactivation work? |
| Global task visibility | Does a System Admin automatically have access to all task content? Should a PM's global board visibility from the prototype carry into production, or should boards follow explicit grants only? |
| Needs testing | Which status or handoff should trigger the flag, and which permissions allow a Member or engineer to set it? |
| QA closure and pickup | With the gate enabled, is a recorded Pass always required, including after a Fail? Should claiming be required before editing a case? Confirm whether all prototype report fields are mandatory for every outcome. |
| Membership and history | Should removing a team member require immediate reassignment? Must each project retain a PM? Which history may Viewers read? |
| QA runs and import | Is complete retest history required, and how should repeat uploads handle duplicate cases? |
| Portal retries | Agree on the stable ticket key, what counts as a replay if fields change, and how service credentials and project scopes are managed. |
| Notification audience | Does project-access notification include read-only global board access, or only staff with an explicit grant or membership? |

## 9. Demo walkthrough

| Try this | Expected result |
| --- | --- |
| Sign in as Ali and open **My assignments**. | Assigned work is grouped by client and project. |
| As Hajar, open Project 4 and Project 5, then open **Roles & access**. | Hajar sees PM access on Project 4 and Viewer access on Project 5. Only Project 4 is available for team management in the seeded demo. |
| As Raju, open **Roles & access** and add an eligible person to a project. Then change or remove the membership from **Project teams**. | New members get their default role. Role changes and removals are scoped to that project and audited. |
| As Hong, open **QA Queue → Project 1 → TMS-105** and upload the sample CSV. Mark all cases, then submit an overall failure with a report. | All five sample cases appear. A failed report reopens the parent. Ali can review the report as PM. |
| Request a retest as Hong. Mark all cases Pass and submit a passing report. Switch to Ali and set the parent to Done. | The retest resets the cases to Pending first. The passing run clears the QA closure rule and allows Ali to close the task. |
| Use **Try 403 preview** and switch to Raju to inspect **Audit trail**. | The denied request displays 403 and leaves an audit record. |
| As Raju, open **Support Portal demo** and create a Project 1 task for a new ticket. Select **Replay create**, then send and replay a successful close. | The same ticket stays linked to one task. Close enforces the QA closure rule. A successful close replay has no additional effect. |
