package net.penril.tms.mock;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

final class MockTasks {
    private static final LocalDate DEMO_DATE = LocalDate.now(ZoneId.of("Asia/Kuala_Lumpur"));
    private static final Map<String, String> STAFF = Map.of(
        "ali", "Ali", "abu", "Abu", "hong", "Hong", "keevan", "Keevan", "raju", "Raju", "hajar", "Hajar"
    );
    private static final List<String> PRIORITIES = List.of("Low", "Medium", "High", "Critical");
    private static final List<Task> TASKS = List.of(
        task("TMS-101", "TMS", "Design mobile notification inbox template", "To do", "Medium", "ali", 5),
        task("TMS-102", "TMS", "Define project scope permissions", "To do", "High", "abu", 2),
        task("TMS-103", "TMS", "Build task board filters", "In progress", "High", "ali", 1),
        task("TMS-104", "TMS", "Review admin console layout", "In progress", "Medium", "ali", -1),
        task("TMS-105", "TMS", "Validate task closure workflow", "In QA", "High", "abu", 3),
        task("TMS-106", "TMS", "Set up shared design tokens", "Done", "Low", "ali", -3),
        task("TMS-107", "TMS", "Map assignment notification events", "Done", "Medium", "abu", -2),
        task("MOB-109", "MOB", "Review navigation on mobile", "To do", "Medium", "abu", 4),
        task("OPS-110", "OPS", "Review operations dashboard", "To do", "Medium", "raju", 6),
        task("MBB-111", "MBB", "Review the monthly service report", "To do", "Medium", "ali", 4),
        task("CAS-112", "CAS", "Triage assigned CAS case", "To do", "Medium", "ali", 4),
        task("MBB-113", "MBB", "Prepare the team's weekly review", "To do", "Medium", "hajar", 4),
        task("BSN-114", "BSN", "Review open support items", "To do", "Medium", "abu", 4),
        task("AGRO-115", "AGRO", "Follow up on the support handover", "To do", "Medium", "abu", 4),
        task("CAS-116", "CAS", "Confirm case ownership", "To do", "Medium", "abu", 4),
        task("MBB-117", "MBB", "Investigate delayed DuitNow settlement reconciliation", "In progress", "High", "abu", 1)
    );

    static Page list(ProjectsController.Project project, int page, int size, String status, String assignee, String priority, String search) {
        String query = search.strip().toLowerCase(Locale.ROOT);
        var matches = TASKS.stream()
            .filter(task -> task.projectId().equals(project.id()))
            .filter(task -> status.isEmpty() || task.status().equalsIgnoreCase(status))
            .filter(task -> assignee.isEmpty() || task.assigneeId().equals(assignee))
            .filter(task -> priority.isEmpty() || task.priority().equalsIgnoreCase(priority))
            .filter(task -> String.join(" ", task.id(), task.title(), task.assigneeName(), project.customerName(), project.name())
                .toLowerCase(Locale.ROOT).contains(query))
            .sorted(Comparator.comparingInt((Task task) -> PRIORITIES.indexOf(task.priority())).reversed()
                .thenComparing(Task::dueDate).thenComparing(Task::id))
            .toList();
        int start = (int) Math.min((long) page * size, matches.size());
        int end = Math.min(start + size, matches.size());
        return new Page(matches.subList(start, end), page, size, matches.size(), (matches.size() + size - 1) / size);
    }

    private static Task task(String id, String projectId, String title, String status, String priority, String assigneeId, int dueOffset) {
        return new Task(id, projectId, title, status, priority, assigneeId, STAFF.get(assigneeId), DEMO_DATE.plusDays(dueOffset));
    }

    record Task(String id, String projectId, String title, String status, String priority, String assigneeId, String assigneeName, LocalDate dueDate) {}
    record Page(List<Task> items, int page, int size, int totalItems, int totalPages) {}
}
