using BizManager.API.Authorization;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/projects")]
[Authorize]
public class ProjectController(LegacyDbContext legacy) : ControllerBase
{
    private static string MapStatus(int status) => status switch
    {
        1 => "InProgress",
        2 => "Completed",
        3 => "OnHold",
        4 => "Cancelled",
        _ => "Planning",
    };

    private static int ParseStatus(string? s) => s switch
    {
        "InProgress" => 1,
        "Completed"  => 2,
        "OnHold"     => 3,
        "Cancelled"  => 4,
        _            => 0,
    };

    [HttpGet("employees")]
    public async Task<IActionResult> GetEmployees()
    {
        var items = await legacy.TEmployees.AsNoTracking()
            .Where(e => e.Status == 1)
            .OrderBy(e => e.EmpName)
            .Select(e => new { id = e.EmpID, fullName = e.EmpName, empCode = e.EmpCode, phone = e.Phone })
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? customerId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var q = legacy.TProjects.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(p => p.Name.Contains(s) || (p.Domain != null && p.Domain.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status))
            q = q.Where(p => p.Status == ParseStatus(status));

        if (customerId.HasValue)
            q = q.Where(p => p.CustomerID == customerId.Value);

        var total = await q.CountAsync();
        var rows = await q
            .OrderByDescending(p => p.RegDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        // Batch-load customer names (TProject.CustomerID=int, TCustomer.CustomerID=long → cast to long)
        var customerIds = rows.Where(p => p.CustomerID.HasValue)
            .Select(p => (long)p.CustomerID!.Value).Distinct().ToList();
        var customerMap = await legacy.TCustomers.AsNoTracking()
            .Where(c => customerIds.Contains(c.CustomerID))
            .Select(c => new { id = c.CustomerID, c.CustomerName })
            .ToDictionaryAsync(c => c.id, c => c.CustomerName);

        var items = rows.Select(p => new
        {
            id           = p.ProjectID,
            name         = p.Name,
            customerId   = p.CustomerID,
            customerName = p.CustomerID.HasValue && customerMap.TryGetValue((long)p.CustomerID.Value, out var cn) ? cn : "",
            startDate    = p.StartDate,
            endDate      = p.EndDate,
            domain       = p.Domain,
            employeeId   = p.EmployeeID,
            note         = p.Note,
            regDate      = p.RegDate,
            status       = MapStatus(p.Status),
        });

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:int}")]
    [RequirePermission("project.view")]
    public async Task<IActionResult> GetById(int id)
    {
        var p = await legacy.TProjects.AsNoTracking().FirstOrDefaultAsync(x => x.ProjectID == id);
        if (p == null) return NotFound();

        var customer = p.CustomerID.HasValue
            ? await legacy.TCustomers.AsNoTracking()
                .Where(c => c.CustomerID == p.CustomerID.Value)
                .Select(c => new { c.CustomerName })
                .FirstOrDefaultAsync()
            : null;

        return Ok(new
        {
            id = p.ProjectID,
            name = p.Name,
            customerName = customer?.CustomerName ?? "",
            customerId = p.CustomerID,
            startDate = p.StartDate ?? DateTime.UtcNow,
            endDate = p.EndDate ?? DateTime.UtcNow.AddMonths(1),
            domain = p.Domain,
            employeeId = p.EmployeeID,
            note = p.Note,
            regDate = p.RegDate,
            status = MapStatus(p.Status),
            progress = 0,
            tasks = Array.Empty<object>(),
        });
    }

    [HttpPost("{id:int}/tasks")]
    [HttpPut("{id:int}/tasks/{taskId:guid}")]
    [HttpPatch("{id:int}/tasks/{taskId:guid}/status")]
    [HttpDelete("{id:int}/tasks/{taskId:guid}")]
    [RequirePermission("project.edit")]
    public IActionResult ProjectTasksNotSupported()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean.TProject khong co bang task rieng." });

    [HttpPost]
    [RequirePermission("project.create")]
    public async Task<IActionResult> Create([FromBody] LegacyProjectUpsertDto dto)
    {
        var project = new TProject
        {
            Name          = dto.Name.Trim(),
            CustomerID    = dto.CustomerId,
            StartDate     = dto.StartDate,
            EndDate       = dto.EndDate,
            Domain        = dto.Domain?.Trim(),
            EmployeeID    = dto.EmployeeId,
            Note          = dto.Note?.Trim(),
            Status        = ParseStatus(dto.Status),
            RegDate       = DateTime.UtcNow,
            SortOrder     = 0,
            ProjectTypeID = 0,
        };

        try
        {
            legacy.TProjects.Add(project);
            await legacy.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể tạo dự án: {ex.InnerException?.Message ?? ex.Message}" });
        }

        return CreatedAtAction(nameof(GetById), new { id = project.ProjectID }, new { id = project.ProjectID, name = project.Name });
    }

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
        project.Status     = ParseStatus(dto.Status);

        await legacy.SaveChangesAsync();
        return NoContent();
    }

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

    [HttpGet("/api/portal/projects")]
    public async Task<IActionResult> GetPortalList()
    {
        var customer = await GetPortalCustomer();
        if (customer == null) return Forbid();

        var items = await legacy.TProjects.AsNoTracking()
            .Where(p => p.CustomerID == customer.CustomerID)
            .OrderByDescending(p => p.RegDate)
            .Select(p => new
            {
                Id = p.ProjectID,
                p.Name,
                p.StartDate,
                p.EndDate,
                Progress = 0,
                status = MapStatus(p.Status),
                CreatedAt = p.RegDate
            })
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("/api/portal/projects/{id:int}")]
    public async Task<IActionResult> GetPortalById(int id)
    {
        var customer = await GetPortalCustomer();
        if (customer == null) return Forbid();

        var project = await legacy.TProjects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.ProjectID == id && p.CustomerID == customer.CustomerID);
        if (project == null) return NotFound();

        return Ok(new
        {
            Id = project.ProjectID,
            project.Name,
            project.StartDate,
            project.EndDate,
            Progress = 0,
            status = MapStatus(project.Status),
            CreatedAt = project.RegDate,
            tasks = Array.Empty<object>()
        });
    }

    private Task<TCustomer?> GetPortalCustomer()
    {
        var username = User.Identity?.Name;
        return string.IsNullOrWhiteSpace(username)
            ? Task.FromResult<TCustomer?>(null)
            : legacy.TCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Login_UserName == username);
    }
}

public record ProjectTaskUpsertDto(string Title, string? Description, string? Status, DateTime? DueDate, bool? VisibleToCustomer);
public record TaskStatusDto(string Status);
public record LegacyProjectUpsertDto(string Name, int? CustomerId, DateTime? StartDate, DateTime? EndDate, string? Domain, int? EmployeeId, string? Note, string? Status);
