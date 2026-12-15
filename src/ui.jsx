import React, { useEffect, useRef, useState } from "react";
import TMS from "../model.js";

export const nameOf = id => id === "support-portal" ? "Support Portal" : TMS.people[id]?.name || "Unassigned";
export const userLabel = id => `${nameOf(id)} (${TMS.people[id].position})`;
export const availableStaff = state => Object.keys(TMS.people).filter(id => TMS.activeStaff(state, id));
export const formatDate = value => value ? new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(value)) : "—";
export const formatTime = value => new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(value));

export function Heading({ title, description, children }) {
  return <div className="heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="heading-actions">{children}</div>}</div>;
}
export function Panel({ title, children, className = "" }) {
  return <section className={`panel ${className}`}>{title && <h2>{title}</h2>}{children}</section>;
}
export function Tabs({ active, choices, onChange, label }) {
  return <div className="tabs flow-tabs" aria-label={label}>{choices.map(([id, title]) =>
    <button key={id} type="button" className={id === active ? "selected" : ""} aria-pressed={id === active} onClick={() => onChange(id)}>{title}</button>
  )}</div>;
}
export function Badge({ children, tone = "" }) { return <span className={`badge ${tone}`}>{children}</span>; }
export function Status({ value }) {
  const tones = { Done: "green", Pass: "green", Fail: "high", "In progress": "blue", "In QA": "amber", Pending: "amber" };
  return <Badge tone={tones[value] || ""}>{value}</Badge>;
}
export function Avatar({ id }) {
  const user = TMS.people[id];
  return <span className={`avatar ${user?.color || "neutral"}`} title={nameOf(id)}>{user?.initials || "–"}</span>;
}
export function Table({ columns, rows, empty = "Nothing to show yet." }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
    <tbody>{rows.map(([key, ...cells]) => <tr key={key}>{cells.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody>
  </table></div>;
}
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const modal = ref.current;
    modal.showModal();
    return () => { if (modal.open) modal.close(); };
  }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id="dialog-title">{title}</h2><button className="close" aria-label="Close dialog" onClick={onClose}>×</button></header>
    <div className="dialog-body">{children}</div>
  </dialog>;
}
export function ActionForm({ onSave, children, submit, className, cancel }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function handle(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setBusy(true);
    try {
      await onSave(Object.fromEntries(data), data);
    } catch (err) {
      setError(err.code ? `${err.code} · ${err.message}` : err.message);
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={handle} className={className}>
    {children}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions">{cancel && <button type="button" onClick={cancel}>Cancel</button>}<button className="primary" disabled={busy}>{busy ? "Saving…" : submit}</button></div>
  </form>;
}
export function Select({ values, ...props }) {
  return <select {...props}>{values.map(value => {
    const [id, text] = Array.isArray(value) ? value : [value, value];
    return <option value={id} key={id}>{text}</option>;
  })}</select>;
}
export function ProjectSelect({ projects, ...props }) {
  return <Select values={projects.map(p => [p.id, `${p.customer} · ${p.name}`])} {...props} />;
}
export function AssigneeSelect({ state, project, ...props }) {
  return <Select values={[["", "Choose an eligible assignee"], ...availableStaff(state).filter(id => TMS.scoped(state, id, project)).map(id => [id, userLabel(id)])]} {...props} />;
}
