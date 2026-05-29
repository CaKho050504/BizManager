using BizManager.Infrastructure.Data;
using BizManager.Infrastructure.Data.Legacy;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/projects")]
[Authorize]
public class ProjectController(AppDbContext db, LegacyDbContext legacy) : ControllerBase
{
    private static string MapProjectStatus(int status) => status switch
    {
        0 => "Planning",
        1 => "InProgress",
        2 => "Completed",
        3 => "OnHold",
        4 => "Cancelled",
        _ => "Planning",
    };

    // ── GET: Danh sách nhân viên (from legacy TEmployee) ───────────────────────
    [HttpGet("employees")]
    public async Task<IActionResult> GetEmployees()
    {
        var items = await legacy.TEmployees
            .AsNoTracking()
            .Where(e => e.Status == 1)
            .OrderBy(e => e.EmpName)
            .Select(e => new
            {
                id         = e.EmpID,
                fullName   = e.EmpName,
                empCode    = e.EmpCode,
                phone      = e.Phone,
            })
            .ToListAsync();

        return Ok(items);
    }

    // ── GET: Danh sách dự án ───────────────────────────────────────────────────
    [HttpGet]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? customerId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = legacy.TProjects.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(p => p.Name.Contains(s));
        }

        if (!string.IsNullOrWhiteSpace(status) && int.TryParse(status, out var statusInt))
            q = q.Where(p => p.Status == statusInt);

        if (customerId.HasValue)
            q = q.Where(p => p.CustomerID == customerId.Value);

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(p => p.RegDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                id          = p.ProjectID,
                name        = p.Name,
                customerId  = p.CustomerID,
                startDate   = p.StartDate,
                endDate     = p.EndDate,
                domain      = p.Domain,
                employeeId  = p.EmployeeID,
                note        = p.Note,
                regDate     = p.RegDate,
                statusInt   = p.Status,
            })
            .ToListAsync();

        var mapped = items.Select(p => new
        {
            p.id, p.name, p.customerId, p.startDate, p.endDate,
            p.domain, p.employeeId, p.note, p.regDate,
            status = MapProjectStatus(p.statusInt),
        });

        return Ok(new { total, page, pageSize, items = mapped });
    }

    // ── GET: Chi tiết dự án (kèm tasks) ──────────────────────────────────────
    [HttpGet("{id:int}")]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetById(int id)
    {
        var p = await legacy.TProjects.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ProjectID == id);

        if (p == null) return NotFound();

        // Load customer name
        var customer = p.CustomerID.HasValue
            ? await legacy.TCustomers.AsNoTracking()
                .Where(c => c.CustomerID == p.CustomerID.Value)
                .Select(c => new { c.CustomerName })
                .FirstOrDefaultAsync()
            : null;

        // Load tasks from AppDbContext linked via LegacyProjectId
        var tasks = await db.ProjectTasks
            .AsNoTracking()
            .Where(t => t.LegacyProjectId == id)
            .OrderBy(t => t.CreatedAt)
            .Select(t => new
            {
                id          = t.Id,
                title       = t.Title,
                description = t.Description,
                dueDate     = t.DueDate,
                status      = t.Status.ToString(),
                visibleToCustomer = t.VisibleToCustomer,
                createdAt   = t.CreatedAt,
            })
            .ToListAsync();

        var done = tasks.Count(t => t.status == "Done");
        var progress = tasks.Count > 0 ? (int)Math.Round((double)done / tasks.Count * 100) : 0;

        return Ok(new
        {
            id           = p.ProjectID,
            name         = p.Name,
            customerName = customer?.CustomerName ?? "",
            customerId   = p.CustomerID,
            startDate    = p.StartDate ?? DateTime.UtcNow,
            endDate      = p.EndDate ?? DateTime.UtcNow.AddMonths(1),
            domain       = p.Domain,
            employeeId   = p.EmployeeID,
            note         = p.Note,
            regDate      = p.RegDate,
            status       = MapProjectStatus(p.Status),
            progress,
            tasks,
        });
    }

    // ── POST: Tạo task ────────────────────────────────────────────────────────
    [HttpPost("{id:int}/tasks")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> CreateTask(int id, [FromBody] ProjectTaskUpsertDto dto)
    {
        var projectExists = await legacy.TProjects.AnyAsync(p => p.ProjectID == id);
        if (!projectExists) return NotFound();

        var task = new BizManager.Domain.Entities.ProjectTask
        {
            LegacyProjectId   = id,
            Title             = dto.Title.Trim(),
            Description       = dto.Description?.Trim(),
            DueDate           = dto.DueDate,
            Status            = Enum.TryParse<BizManager.Domain.Entities.ProjectTaskStatus>(dto.Status, out var s) ? s : BizManager.Domain.Entities.ProjectTaskStatus.Todo,
            VisibleToCustomer = dto.VisibleToCustomer ?? true,
            CreatedBy         = User.Identity?.Name ?? "admin",
        };

        db.ProjectTasks.Add(task);
        await db.SaveChangesAsync();

        return Ok(new { id = task.Id, task.Title, status = task.Status.ToString() });
    }

    // ── PUT: Sửa task ─────────────────────────────────────────────────────────
    [HttpPut("{id:int}/tasks/{taskId:guid}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> UpdateTask(int id, Guid taskId, [FromBody] ProjectTaskUpsertDto dto)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.LegacyProjectId == id);
        if (task == null) return NotFound();

        task.Title             = dto.Title.Trim();
        task.Description       = dto.Description?.Trim();
        task.DueDate           = dto.DueDate;
        task.Status            = Enum.TryParse<BizManager.Domain.Entities.ProjectTaskStatus>(dto.Status, out var s) ? s : task.Status;
        task.VisibleToCustomer = dto.VisibleToCustomer ?? task.VisibleToCustomer;
        task.ModifiedAt        = DateTime.UtcNow;
        task.ModifiedBy        = User.Identity?.Name ?? "admin";

        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── PATCH: Đổi status task ────────────────────────────────────────────────
    [HttpPatch("{id:int}/tasks/{taskId:guid}/status")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> PatchTaskStatus(int id, Guid taskId, [FromBody] TaskStatusDto dto)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.LegacyProjectId == id);
        if (task == null) return NotFound();

        if (Enum.TryParse<BizManager.Domain.Entities.ProjectTaskStatus>(dto.Status, out var s))
        {
            task.Status     = s;
            task.ModifiedAt = DateTime.UtcNow;
            task.ModifiedBy = User.Identity?.Name ?? "admin";
            await db.SaveChangesAsync();
        }

        return Ok(new { id = task.Id, status = task.Status.ToString() });
    }

    // ── DELETE: Xóa task ──────────────────────────────────────────────────────
    [HttpDelete("{id:int}/tasks/{taskId:guid}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> DeleteTask(int id, Guid taskId)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.LegacyProjectId == id);
        if (task == null) return NotFound();

        db.ProjectTasks.Remove(task);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── POST: Tạo dự án ───────────────────────────────────────────────────────
    [HttpPost]
    [RequirePermission("project.create")]
    public async Task<IActionResult> Create([FromBody] LegacyProjectUpsertDto dto)
    {
        var project = new TProject
        {
            Name           = dto.Name.Trim(),
            CustomerID     = dto.CustomerId,
            StartDate      = dto.StartDate,
            EndDate        = dto.EndDate,
            Domain         = dto.Domain?.Trim(),
            EmployeeID     = dto.EmployeeId,
            Note           = dto.Note?.Trim(),
            Status         = dto.StatusInt,
            RegDate        = DateTime.UtcNow,
        };

        legacy.TProjects.Add(project);
        await legacy.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = project.ProjectID },
            new { id = project.ProjectID, name = project.Name });
    }

    // ── PUT: Cập nhật dự án ───────────────────────────────────────────────────
    [HttpPut("{id:int}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> Update(int id, [FromBody] LegacyProjectUpsertDto dto)
    {
        var project = await legacy.TProjects.FindAsync(id);
        if (project == null) return NotFound();

        project.Name       = dto.Name.Trim();
        project.CustomerID = dto.CustomerId;
        project.StartDate  = dto.StartDate;
        project.EndDate    = dto.EndDate;
        project.Domain     = dto.Domain?.Trim();
        project.EmployeeID = dto.EmployeeId;
        project.Note       = dto.Note?.Trim();
        project.Status     = dto.StatusInt;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    // ── DELETE: Xóa dự án ─────────────────────────────────────────────────────
    [HttpDelete("{id:int}")]
    [RequirePermission("project.delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var project = await legacy.TProjects.FindAsync(id);
        if (project == null) return NotFound();

        legacy.TProjects.Remove(project);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    // ── Customer portal views (scoped by username lookup in AppDbContext) ──────

    [HttpGet("/api/portal/projects")]
    public async Task<IActionResult> GetPortalList()
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrEmpty(username)) return Forbid();

        var user = await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username == username);
        if (user?.CustomerId == null) return Forbid();

        // Portal projects are in AppDbContext (BizManager-owned)
        var items = await db.Projects
            .Where(p => p.CustomerId == user.CustomerId)
            .OrderByDescending(p => p.CreatedAt)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                p.StartDate,
                p.EndDate,
                p.Progress,
                status    = p.Status.ToString(),
                p.CreatedAt
            })
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("/api/portal/projects/{id:guid}")]
    public async Task<IActionResult> GetPortalById(Guid id)
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrEmpty(username)) return Forbid();

        var user = await db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username == username);
        if (user?.CustomerId == null) return Forbid();

        var project = await db.Projects
            .Include(p => p.Tasks.Where(t => t.VisibleToCustomer == true).OrderBy(t => t.CreatedAt))
                .ThenInclude(t => t.AssignedEmployee)
            .Where(p => p.Id == id && p.CustomerId == user.CustomerId)
            .FirstOrDefaultAsync();

        if (project == null) return NotFound();

        return Ok(new
        {
            project.Id,
            project.Name,
            project.Description,
            project.StartDate,
            project.EndDate,
            project.Progress,
            status = project.Status.ToString(),
            project.CreatedAt,
            tasks = project.Tasks.Select(t => new
            {
                t.Id,
                t.Title,
                t.Description,
                assignedEmployeeName = t.AssignedEmployee != null ? t.AssignedEmployee.FullName : null,
                t.DueDate,
                status = t.Status.ToString(),
                t.CreatedAt
            })
        });
    }
}

// ── DTOs ───────────────────────────────────────────────────────────────────────

public record ProjectTaskUpsertDto(
    string Title,
    string? Description,
    string? Status,
    DateTime? DueDate,
    bool? VisibleToCustomer
);

public record TaskStatusDto(string Status);

public record LegacyProjectUpsertDto(
    string Name,
    int? CustomerId,
    DateTime? StartDate,
    DateTime? EndDate,
    string? Domain,
    int? EmployeeId,
    string? Note,
    int StatusInt
);
