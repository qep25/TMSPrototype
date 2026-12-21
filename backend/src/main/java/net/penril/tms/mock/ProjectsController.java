package net.penril.tms.mock;

import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@Profile("mock")
@RestController
class ProjectsController {
    private static final Logger LOG = LoggerFactory.getLogger(ProjectsController.class);
    private static final List<Project> PROJECTS = List.of(
        new Project("TMS", "TMS", "Task Management Rollout", "Penril Internal", true),
        new Project("MOB", "MOB", "Mobile Approvals", "Penril Internal", true),
        new Project("OPS", "OPS", "Operations Reporting", "Northstar Labs", true),
        new Project("MBB", "MBB", "Payment Operations Support", "Maybank Malaysia", true),
        new Project("CAS", "CAS", "CAS Application Support", "Penril Internal", true),
        new Project("BSN", "BSN", "Reconciliation Support", "BSN", true),
        new Project("AGRO", "AGRO", "Core Banking Support", "Agro", true)
    );
    private static final Set<String> ALL_PROJECTS_USERS = Set.of("admin", "danial", "gabby");
    private static final Map<String, Set<String>> SCOPED_USERS = Map.of(
        "aina", Set.of("TMS", "MOB", "MBB", "CAS", "BSN", "AGRO"),
        "sara", Set.of("TMS"),
        "imran", Set.of("TMS"),
        "no-projects", Set.of()
    );

    @GetMapping("/projects")
    ResponseEntity<List<Project>> list(@RequestHeader(value = "X-TMS-Demo-User", required = false) String user) {
        if (!knownUser(user)) return ResponseEntity.status(401).cacheControl(CacheControl.noStore()).build();
        List<Project> visible = PROJECTS.stream().filter(project -> canView(user, project)).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(visible);
    }

    @GetMapping("/projects/{projectId}/tasks")
    ResponseEntity<MockTasks.Page> listTasks(
            @RequestHeader(value = "X-TMS-Demo-User", required = false) String user,
            @PathVariable String projectId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "") String status,
            @RequestParam(defaultValue = "") String assignee,
            @RequestParam(defaultValue = "") String priority,
            @RequestParam(defaultValue = "") String search) {
        if (!knownUser(user)) return ResponseEntity.status(401).cacheControl(CacheControl.noStore()).build();
        var project = PROJECTS.stream()
            .filter(item -> item.id().equals(projectId) && canView(user, item))
            .findFirst();
        if (project.isEmpty()) {
            LOG.info("Mock audit: project task read denied (403), actor={}", user);
            return ResponseEntity.status(403).cacheControl(CacheControl.noStore()).build();
        }
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use page >= 0 and size between 1 and 100");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(MockTasks.list(project.get(), page, size, status, assignee, priority, search));
    }

    private static boolean knownUser(String user) {
        return user != null && (ALL_PROJECTS_USERS.contains(user) || SCOPED_USERS.containsKey(user));
    }

    private static boolean canView(String user, Project project) {
        return ALL_PROJECTS_USERS.contains(user) || SCOPED_USERS.get(user).contains(project.id());
    }

    record Project(String id, String code, String name, String customerName, boolean active) {}
}
