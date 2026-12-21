import React, { useState } from "react";
import TMS from "../model.js";
import { ActionForm, Badge, Heading, Panel, ProjectSelect, Select, Status, Table, Tabs, nameOf } from "./ui.jsx";

export function QAQueue({ state, actor, projects, selected, onSelect, changed, openTask }) {
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [status, setStatus] = useState("");
  const project = projects.find(item => item.id === projectId) || projects[0];
  const task = state.tasks.find(t => t.id === selected && t.parent && TMS.can(state, actor, "view QA queue", t.project));
  if (task) return <QAWork key={task.id} state={state} actor={actor} task={task} changed={changed}
    openTask={openTask} goBack={() => { setProjectId(task.project); onSelect(null); }} />;
  const tasks = state.tasks.filter(t => t.parent && t.project === project?.id && (!status || t.outcome === status));
  return <><Heading title="QA Queue" description="Choose a project and open a task to claim work, test it, or review the outcome." />
    {project && <Panel><div className="form-grid audit-filters">
      <label className="select-control">Project<ProjectSelect projects={projects} value={project.id} onChange={event => setProjectId(event.target.value)} /></label>
      <label className="select-control">Testing status<Select values={[["", "All results"], ["Pending", "Open testing"], ["Pass", "Verified"], ["Fail", "Failed"]]} value={status} onChange={event => setStatus(event.target.value)} /></label>
    </div>
      <Table columns={["Task", "QA assignee", "Outcome", "Test cases"]} rows={tasks.map(item => {
        const parent = state.tasks.find(t => t.id === item.parent);
        return [item.id, <button className="link" onClick={() => onSelect(item.id)}>{item.parent} · {parent?.title}</button>,
          item.assignee && TMS.can(state, item.assignee, "qa", item.project) ? nameOf(item.assignee) : "Unassigned",
          <Status value={item.outcome} />, TMS.testCaseSummary(item).total];
      })} empty="No testing work matches this filter." />
    </Panel>}
  </>;
}
function QAWork({ state, actor, task, changed, goBack, openTask }) {
  const parent = state.tasks.find(item => item.id === task.parent);
  const project = state.projects.find(item => item.id === task.project);
  const writable = TMS.can(state, actor, "qa", task.project);
  const pending = task.outcome === "Pending";
  const [tab, setTab] = useState(pending && writable ? "cases" : "report");
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(0);
  const [uploadVersion, setUploadVersion] = useState(0);
  const [error, setError] = useState("");
  const summary = TMS.testCaseSummary(task);
  const assigned = task.assignee && TMS.can(state, task.assignee, "qa", task.project);
  const cases = (task.testCases || []).map((item, index) => ({ item, index })).filter(({ item }) => filter === "All" || (item.result || "Pending") === filter);
  const pageCount = Math.max(1, Math.ceil(cases.length / 12));
  const pageIndex = Math.min(page, pageCount - 1);
  return <>
    <button className="link back-link" onClick={goBack}>Back to QA Queue</button>
    <div className="project-label">{project.customer} / {project.name} · {task.id}</div>
    <Heading title={parent.title} description={writable ? "Review the cases, then record the overall outcome." : "Review the case results and overall report."}>
      <Status value={task.outcome} />
      <button onClick={() => openTask(parent.id)}>Open parent task</button>
      {writable && pending && !assigned && <button className="primary" onClick={() => { TMS.claimQA(state, actor, task); changed("QA work assigned to you."); }}>Claim QA work</button>}
    </Heading>
    <div className="case-summary"><Badge>{summary.total} cases</Badge><Badge tone="green">{summary.passed} passed</Badge><Badge tone="high">{summary.failed} failed</Badge><Badge tone="amber">{summary.pending} pending</Badge><span>{assigned ? nameOf(task.assignee) : "Unassigned"}</span></div>
    <Tabs active={tab} onChange={setTab} choices={[["cases", "Test cases"], ["report", "Overall outcome"]]} label="QA task views" />
    {tab === "cases" && <Panel title="Test cases">
      {writable && pending && <details className="qa-upload" open={!summary.total || undefined}><summary>Upload test cases</summary>
        <p>Use the columns title, steps, and expected_result. Files can be up to 1 MB.</p>
        <ActionForm key={uploadVersion} submit="Import CSV" onSave={async (_, data) => {
          const file = data.get("testCases");
          if (!file?.size || !/\.csv$/i.test(file.name) || file.size > 1024 * 1024) throw new Error("Choose a CSV file of 1 MB or less.");
          const count = TMS.importTestCases(state, actor, task.id, await file.text());
          setUploadVersion(v => v + 1); setPage(0); setFilter("All"); changed(`${count} test cases imported.`);
        }}>
          <label>CSV file<input type="file" name="testCases" accept=".csv,text/csv" required /></label>
          <a download="sample-test-cases.csv" href={"data:text/csv;charset=utf-8," + encodeURIComponent("title,steps,expected_result\nValidate required field,Submit a blank form,A validation message appears\n")}>Download CSV template</a>
        </ActionForm>
      </details>}
      {summary.total > 0 && <div className="toolbar"><label className="select-control">Filter cases<Select values={["All", "Pending", "Pass", "Fail"]} value={filter} onChange={event => { setFilter(event.target.value); setPage(0); }} /></label>
        {writable && pending && <button onClick={() => setTab("report")}>Record overall outcome</button>}
      </div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {cases.length ? <ol className="qa-cases" start={pageIndex * 12 + 1}>{cases.slice(pageIndex * 12, (pageIndex + 1) * 12).map(({ item, index }) => <li key={index}><div className="qa-case-row">
        <details><summary>{item.title}</summary><div className="qa-case-body"><dl>
          <div><dt>Steps</dt><dd>{item.steps || "—"}</dd></div><div><dt>Expected result</dt><dd>{item.expected || "—"}</dd></div></dl></div></details>
        {writable && pending ? <Select aria-label={`Result for case ${index + 1}`} values={["Pending", "Pass", "Fail"]} value={item.result || "Pending"} onChange={event => {
          try { TMS.recordTestCaseResult(state, actor, task, index, event.target.value); setError(""); changed(); }
          catch (err) { setError(err.message); }
        }} /> : <Status value={item.result || "Pending"} />}
      </div></li>)}</ol> : <p className="empty">{summary.total ? "No cases match this filter." : "Upload a CSV or open the sample file to see the format."}</p>}
      {pageCount > 1 && <div className="pagination"><button disabled={pageIndex === 0} onClick={() => setPage(pageIndex - 1)}>Previous</button><span>Page {pageIndex + 1} of {pageCount}</span><button disabled={pageIndex + 1 >= pageCount} onClick={() => setPage(pageIndex + 1)}>Next</button></div>}
    </Panel>}
    {tab === "report" && <Panel title="Overall outcome">
      {task.qaReport && <dl className="report-list"><div><dt>{pending ? "Previous outcome" : "Outcome"}</dt><dd><Status value={task.qaReport.outcome} /></dd></div><div><dt>Root cause</dt><dd>{task.qaReport.rootCause}</dd></div><div><dt>Solution</dt><dd>{task.qaReport.solution}</dd></div><div><dt>Comment</dt><dd>{task.qaReport.comment}</dd></div></dl>}
      {task.notes && !task.qaReport && <p className="description">{task.notes}</p>}
      {writable && pending && (summary.total > 0 && !summary.pending ?
        <ActionForm submit="Save overall outcome" onSave={values => { TMS.recordQA(state, actor, task, values.outcome, values); changed("QA outcome saved."); }}>
          <label>Outcome<Select name="outcome" values={["Pass", "Fail"]} defaultValue={summary.failed ? "Fail" : "Pass"} /></label>
          <label>Root cause<textarea name="rootCause" rows={2} placeholder="Use No issue found when appropriate." required /></label>
          <label>Solution<textarea name="solution" rows={2} required /></label>
          <label>Comment<textarea name="comment" rows={2} required /></label>
        </ActionForm> : <div className="callout">{summary.total ? `Mark the ${summary.pending} pending cases before saving an outcome.` : "Upload at least one test case before recording an outcome."} <button className="link" onClick={() => setTab("cases")}>Go to test cases</button></div>)}
      {writable && !pending && <ActionForm submit="Request retest" onSave={() => { TMS.recordQA(state, actor, task, "Pending"); setTab("cases"); changed("Retest requested. Case results reset to Pending."); }}>
        <p>Requesting a retest resets each case to Pending and keeps the previous report visible during the run.</p>
      </ActionForm>}
      {!writable && !task.qaReport && <p>No QA report has been submitted yet.</p>}
    </Panel>}
  </>;
}
