import { useEffect, useState } from "react";

export const projectApiEnabled = import.meta.env.DEV && import.meta.env.MODE === "api";

function useMockApi(actor, path, resource) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!projectApiEnabled || !actor || !path) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(path, {
          headers: { Accept: "application/json", "X-TMS-Demo-User": actor },
          signal: controller.signal,
        });
        if (response.status === 401) throw new Error("This user is unavailable in the mock API. Choose a seeded demo user.");
        if (response.status === 403) throw new Error(`You do not have access to these ${resource}.`);
        if (!response.ok) throw new Error(`Could not load ${resource} (HTTP ${response.status}). Check that the mock backend is running.`);
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ actor, attempt, path, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ actor, attempt, path, error: error instanceof TypeError
          ? `Could not load ${resource}. Check that the mock backend is running.`
          : error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [actor, attempt, path, resource]);

  if (!projectApiEnabled || !path) return {};
  if (result?.actor !== actor || result?.attempt !== attempt || result?.path !== path) return { loading: true };
  return { data: result.data, error: result.error, retry: () => setAttempt(previous => previous + 1) };
}

export function useProjectCatalog(actor, demoProjects) {
  const result = useMockApi(actor, "/api/projects", "projects");
  if (!projectApiEnabled) return { projects: demoProjects };
  return { ...result, projects: (result.data ?? []).map(({ customerName, ...project }) => ({ ...project, customer: customerName })) };
}

export function useProjectTasks(actor, projectId, { page, status, assignee, priority, search }) {
  const query = new URLSearchParams({ page, size: 5, status, assignee, priority, search });
  const path = projectId ? `/api/projects/${encodeURIComponent(projectId)}/tasks?${query}` : null;
  return useMockApi(actor, path, "tasks");
}
