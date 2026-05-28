using BizManager.Domain.Entities;
using BizManager.Infrastructure.Data;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/projects")]
[Authorize]
public class ProjectController(AppDbContext db) : ControllerBase
{
    // ── Helper: Lấy CustomerId của User đang đăng nhập ──────────────────────────
    private async Task<Guid?> GetCurrentCustomerId()
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrEmpty(username)) return null;

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username == username);
        return user?.CustomerId;
    }

    [HttpGet("employees")]
    public async Task<IActionResult> GetEmployees()
    {
        var items = await db.Employees
            .AsNoTracking()
            .Where(e => e.IsActive)
            .OrderBy(e => e.FullName)
            .Select(e => new
            {
                e.Id,
                fullName = e.FullName,
                position = e.Position,
                department = e.Department
            })
            .ToListAsync();

        return Ok(items);
    }

    // ==============================================================================
    // ── GÓC NHÌN NỘI BỘ (INTERNAL - CHO NHÂN VIÊN DOANH NGHIỆP) ───────────────────
    // ==============================================================================

    [HttpGet]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] Guid? customerId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.Projects.Include(p => p.Customer).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(p => p.Name.Contains(s) || p.Customer.Name.Contains(s));
        }

        if (Enum.TryParse<ProjectStatus>(status, out var statusEnum))
        {
            q = q.Where(p => p.Status == statusEnum);
        }

        if (customerId.HasValue)
        {
            q = q.Where(p => p.CustomerId == customerId);
        }

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(p => p.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                customerId = p.CustomerId,
                customerName = p.Customer.Name,
                p.ContractId,
                p.StartDate,
                p.EndDate,
                p.Progress,
                status = p.Status.ToString(),
                p.CreatedAt
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:guid}")]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var project = await db.Projects
            .Include(p => p.Customer)
            .Include(p => p.Tasks.OrderBy(t => t.CreatedAt))
                .ThenInclude(t => t.AssignedEmployee)
            .Where(p => p.Id == id)
            .FirstOrDefaultAsync();

        if (project == null) return NotFound();

        return Ok(new
        {
            project.Id,
            project.Name,
            project.Description,
            customerId = project.CustomerId,
            customerName = project.Customer.Name,
            project.ContractId,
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
                t.AssignedEmployeeId,
                assignedEmployeeName = t.AssignedEmployee != null ? t.AssignedEmployee.FullName : null,
                t.DueDate,
                status = t.Status.ToString(),
                t.VisibleToCustomer,
                t.CreatedAt
            })
        });
    }

    [HttpPost]
    [RequirePermission("project.create")]
    public async Task<IActionResult> Create([FromBody] ProjectUpsertDto dto)
    {
        if (!await db.Customers.AnyAsync(c => c.Id == dto.CustomerId))
            return BadRequest(new { message = "Khách hàng không tồn tại." });

        if (dto.ContractId.HasValue && !await db.Contracts.AnyAsync(c => c.Id == dto.ContractId))
            return BadRequest(new { message = "Hợp đồng không tồn tại." });

        if (!Enum.TryParse<ProjectStatus>(dto.Status, out var statusEnum))
            statusEnum = ProjectStatus.Planning;

        var project = new Project
        {
            Name = dto.Name.Trim(),
            Description = dto.Description?.Trim(),
            CustomerId = dto.CustomerId,
            ContractId = dto.ContractId,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            Progress = dto.Progress,
            Status = statusEnum,
            CreatedBy = User.Identity?.Name ?? "system"
        };

        db.Projects.Add(project);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = project.Id }, new { project.Id, project.Name });
    }

    [HttpPut("{id:guid}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] ProjectUpsertDto dto)
    {
        var project = await db.Projects.FindAsync(id);
        if (project == null) return NotFound();

        if (!await db.Customers.AnyAsync(c => c.Id == dto.CustomerId))
            return BadRequest(new { message = "Khách hàng không tồn tại." });

        if (!Enum.TryParse<ProjectStatus>(dto.Status, out var statusEnum))
            statusEnum = project.Status;

        project.Name = dto.Name.Trim();
        project.Description = dto.Description?.Trim();
        project.CustomerId = dto.CustomerId;
        project.ContractId = dto.ContractId;
        project.StartDate = dto.StartDate;
        project.EndDate = dto.EndDate;
        project.Progress = dto.Progress;
        project.Status = statusEnum;
        project.ModifiedAt = DateTime.UtcNow;
        project.ModifiedBy = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [RequirePermission("project.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var project = await db.Projects.FindAsync(id);
        if (project == null) return NotFound();

        db.Projects.Remove(project);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── Task Management (Nội bộ) ──────────────────────────────────────────────────

    [HttpPost("{id:guid}/tasks")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> AddTask(Guid id, [FromBody] TaskUpsertDto dto)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == id)) return NotFound();

        if (dto.AssignedEmployeeId.HasValue && !await db.Employees.AnyAsync(e => e.Id == dto.AssignedEmployeeId))
            return BadRequest(new { message = "Nhân viên phân công không tồn tại." });

        if (!Enum.TryParse<ProjectTaskStatus>(dto.Status, out var statusEnum))
            statusEnum = ProjectTaskStatus.Todo;

        var task = new ProjectTask
        {
            ProjectId = id,
            Title = dto.Title.Trim(),
            Description = dto.Description?.Trim(),
            AssignedEmployeeId = dto.AssignedEmployeeId,
            DueDate = dto.DueDate,
            Status = statusEnum,
            VisibleToCustomer = dto.VisibleToCustomer,
            CreatedBy = User.Identity?.Name ?? "system"
        };

        db.ProjectTasks.Add(task);
        await db.SaveChangesAsync();

        return Ok(new { task.Id, task.Title, status = task.Status.ToString() });
    }

    [HttpPut("{id:guid}/tasks/{taskId:guid}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> UpdateTask(Guid id, Guid taskId, [FromBody] TaskUpsertDto dto)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.ProjectId == id);
        if (task == null) return NotFound();

        if (dto.AssignedEmployeeId.HasValue && !await db.Employees.AnyAsync(e => e.Id == dto.AssignedEmployeeId))
            return BadRequest(new { message = "Nhân viên phân công không tồn tại." });

        if (!Enum.TryParse<ProjectTaskStatus>(dto.Status, out var statusEnum))
            statusEnum = task.Status;

        task.Title = dto.Title.Trim();
        task.Description = dto.Description?.Trim();
        task.AssignedEmployeeId = dto.AssignedEmployeeId;
        task.DueDate = dto.DueDate;
        task.Status = statusEnum;
        task.VisibleToCustomer = dto.VisibleToCustomer;
        task.ModifiedAt = DateTime.UtcNow;
        task.ModifiedBy = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("{id:guid}/tasks/{taskId:guid}/status")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> UpdateTaskStatus(Guid id, Guid taskId, [FromBody] TaskStatusUpdateDto dto)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.ProjectId == id);
        if (task == null) return NotFound();

        if (!Enum.TryParse<ProjectTaskStatus>(dto.Status, out var statusEnum))
            return BadRequest(new { message = "Trạng thái không hợp lệ." });

        task.Status = statusEnum;
        task.ModifiedAt = DateTime.UtcNow;
        task.ModifiedBy = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { task.Id, status = task.Status.ToString() });
    }

    [HttpDelete("{id:guid}/tasks/{taskId:guid}")]
    [RequirePermission("project.edit")]
    public async Task<IActionResult> DeleteTask(Guid id, Guid taskId)
    {
        var task = await db.ProjectTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.ProjectId == id);
        if (task == null) return NotFound();

        db.ProjectTasks.Remove(task);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ==============================================================================
    // ── GÓC NHÌN KHÁCH HÀNG (CUSTOMER PORTAL - CÓ BẢO MẬT CÁCH LY DỮ LIỆU) ──────────
    // ==============================================================================

    [HttpGet("/api/portal/projects")]
    public async Task<IActionResult> GetPortalList()
    {
        var customerId = await GetCurrentCustomerId();
        if (customerId == null) return Forbid(); // Phải là tài khoản khách hàng

        var items = await db.Projects
            .Where(p => p.CustomerId == customerId)
            .OrderByDescending(p => p.CreatedAt)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                p.StartDate,
                p.EndDate,
                p.Progress,
                status = p.Status.ToString(),
                p.CreatedAt
            })
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("/api/portal/projects/{id:guid}")]
    public async Task<IActionResult> GetPortalById(Guid id)
    {
        var customerId = await GetCurrentCustomerId();
        if (customerId == null) return Forbid();

        var project = await db.Projects
            .Include(p => p.Tasks.Where(t => t.VisibleToCustomer == true).OrderBy(t => t.CreatedAt))
                .ThenInclude(t => t.AssignedEmployee)
            .Where(p => p.Id == id && p.CustomerId == customerId)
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

public record ProjectUpsertDto(
    string Name,
    string? Description,
    Guid CustomerId,
    Guid? ContractId,
    DateTime StartDate,
    DateTime EndDate,
    int Progress,
    string Status
);

public record TaskUpsertDto(
    string Title,
    string? Description,
    Guid? AssignedEmployeeId,
    DateTime? DueDate,
    string Status,
    bool VisibleToCustomer
);

public record TaskStatusUpdateDto(string Status);
