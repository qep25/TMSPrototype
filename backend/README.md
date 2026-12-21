# TMS mock project and task API

This local Spring Boot app serves `GET /projects` and `GET /projects/{projectId}/tasks` using in-memory fixtures. React uses the first endpoint for **Projects** and the project dropdown. Selecting a project in **Tasks** loads its read-only task list from the second endpoint. **All accessible projects** still opens the local demo tasks and their editable workflows.

## Run on Windows

Open two PowerShell terminals at the project root. Use Java 21 and Maven for the backend.

Terminal 1

```powershell
mvn.cmd -f backend/pom.xml spring-boot:run '-Dspring-boot.run.profiles=mock'
```

If Maven is available only through IntelliJ IDEA, run this project's `spring-boot:run` Maven goal from IntelliJ with the parameter `-Dspring-boot.run.profiles=mock`. Alternatively, run the packaged JAR after building it with Maven.

```powershell
java -jar backend/target/tms-mock-api-0.1.0-SNAPSHOT.jar --spring.profiles.active=mock
```

Terminal 2

```powershell
npm.cmd ci
npm.cmd run dev:api
```

Open the local Vite URL, normally `http://127.0.0.1:5173/`. Sign in with the demo passkey. Raju sees seven projects and Hong sees Task Management Rollout. The same project scope applies in the Tasks dropdown. Use `npm.cmd run dev` or open the offline HTML for the local-data prototype.

The prototype backend listens on port 8081 and Vite uses that port by default. If you run the backend on a different port, set `TMS_API_PORT` to that port in the Vite terminal before starting `npm.cmd run dev:api`.

## Try the endpoint directly

```powershell
curl.exe -i -H "X-TMS-Demo-User: hong" http://127.0.0.1:8081/projects
curl.exe -i -H "X-TMS-Demo-User: no-projects" http://127.0.0.1:8081/projects
curl.exe -i http://127.0.0.1:8081/projects
```

These requests return Hong's project, an empty array, and HTTP 401 respectively. The response fields are `id`, `code`, `name`, `customerName`, and `active`. Identifiers match the frontend seed data for this trial.

Use the lowercase display name as the seeded demo staff ID. The IDs are `ali`, `abu`, `hong`, `keevan`, `raju`, and `hajar`. A task assigned to Ali returns `assigneeId: "ali"` and `assigneeName: "Ali"`.

## List tasks for one project

```powershell
curl.exe -i -H "X-TMS-Demo-User: hong" "http://127.0.0.1:8081/projects/TMS/tasks?page=0&size=5"
curl.exe -i -H "X-TMS-Demo-User: raju" "http://127.0.0.1:8081/projects/TMS/tasks?status=In%20progress&assignee=ali"
curl.exe -i -H "X-TMS-Demo-User: hong" http://127.0.0.1:8081/projects/MBB/tasks
```

The response contains `items`, zero-based `page`, `size`, `totalItems`, and `totalPages`. The default page size is 20 and the maximum is 100. Optional filters are `status`, `assignee` (demo staff ID), `priority`, and `search`. Tasks sort by descending priority, earliest due date, then ID. An empty result returns HTTP 200 with an empty `items` array.

The server returns HTTP 401 for missing or unrecognized demo identities. A request outside the caller's project scope returns HTTP 403 and writes a mock audit entry to the Spring Boot log. Unknown project IDs also return HTTP 403. Each endpoint runs on loopback in the `mock` profile. `X-TMS-Demo-User` selects a fictional identity. A production backend must derive identity from the authenticated staff session before applying project scope.
