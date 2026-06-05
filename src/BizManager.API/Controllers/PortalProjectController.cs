using System.Security.Claims;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize(Roles = "Customer")]
public class PortalProjectController(LegacyDbContext legacy) : ControllerBase
{
    // ── Helpers ────────────────────────────────────────────────────────────────

    private bool TryGetCustomerId(out long customerId)
    {
        customerId = 0;
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(claim, out var guid)) return false;
        var bytes = guid.ToByteArray();
        if (bytes[15] != 0x7f) return false;
        customerId = BitConverter.ToInt64(bytes, 0);
        return true;
    }

    private static string MapStatus(int status) => status switch
    {
        1 => "InProgress",
        2 => "Completed",
        3 => "Suspended",
        _ => "Planning",
    };

    // ── GET /api/portal/projects ───────────────────────────────────────────────

    [HttpGet("/api/portal/projects")]
    public async Task<IActionResult> GetList()
    {
        if (!TryGetCustomerId(out var customerId))
            return Forbid();

        var projects = await legacy.TProjects
            .AsNoTracking()
            .Where(p => p.CustomerID == (int)customerId)
            .OrderByDescending(p => p.RegDate)
            .Select(p => new
            {
                id          = p.ProjectID,
                name        = p.Name,
                description = p.Note,
                domain      = p.Domain,
                startDate   = p.StartDate ?? DateTime.UtcNow,
                endDate     = p.EndDate   ?? DateTime.UtcNow.AddMonths(1),
                progress    = 0,
                status      = MapStatus(p.Status),
                createdAt   = p.RegDate ?? DateTime.UtcNow,
            })
            .ToListAsync();

        return Ok(projects);
    }

    // ── GET /api/portal/projects/{id} ─────────────────────────────────────────

    [HttpGet("/api/portal/projects/{id:int}")]
    public async Task<IActionResult> GetDetail(int id)
    {
        if (!TryGetCustomerId(out var customerId))
            return Forbid();

        var p = await legacy.TProjects
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.ProjectID == id && x.CustomerID == (int)customerId);

        if (p == null) return NotFound();

        return Ok(new
        {
            id          = p.ProjectID,
            name        = p.Name,
            description = p.Note,
            domain      = p.Domain,
            startDate   = p.StartDate ?? DateTime.UtcNow,
            endDate     = p.EndDate   ?? DateTime.UtcNow.AddMonths(1),
            progress    = 0,
            status      = MapStatus(p.Status),
            createdAt   = p.RegDate ?? DateTime.UtcNow,
            tasks       = Array.Empty<object>(),
        });
    }
}
