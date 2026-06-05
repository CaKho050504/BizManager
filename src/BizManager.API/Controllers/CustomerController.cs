using BizManager.Infrastructure.Data.Legacy;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
[RequirePermission("customer.view")]
public class CustomerController(LegacyDbContext legacy) : ControllerBase
{
    private static string MapStatus(int s) => s switch
    {
        1 => "Active", 2 => "Potential", 3 => "Inactive", 0 => "Lost", _ => "Potential",
    };
    private static int ParseStatus(string? s) => s switch
    {
        "Active" => 1, "Potential" => 2, "Inactive" => 3, "Lost" => 0, _ => 2,
    };

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search, [FromQuery] string? status,
        [FromQuery] string? source, [FromQuery] string? industry,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        var q = legacy.TCustomers.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(c => c.CustomerName.Contains(s) ||
                (c.CustomerCode != null && c.CustomerCode.Contains(s)) ||
                (c.Phone != null && c.Phone.Contains(s)) ||
                (c.Email != null && c.Email.Contains(s)));
        }
        if (!string.IsNullOrWhiteSpace(source))
            q = q.Where(c => c.CustomerSource == source.Trim());

        var total = await q.CountAsync();
        var rows = await q
            .OrderByDescending(c => c.RegDate)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(c => new
            {
                id = c.CustomerID,
                code = c.CustomerCode,
                name = c.CustomerName,
                phone = c.Phone,
                phone2 = c.Tel,
                email = c.Email,
                address = c.Address1,
                taxCode = c.TaxCode,
                representative = c.Nguoi_Dai_Dien,
                source = c.CustomerSource,
                note = c.Note,
                createdAt = c.RegDate,
                statusInt = c.Status ?? 1,
            })
            .ToListAsync();

        var items = rows.Select(c => new
        {
            c.id, c.code, c.name, c.phone, c.phone2,
            c.email, c.address, c.taxCode, c.representative,
            c.source, c.note, c.createdAt,
            status = MapStatus(c.statusInt),
        });

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        var c = await legacy.TCustomers.AsNoTracking()
            .FirstOrDefaultAsync(x => x.CustomerID == id);
        if (c == null) return NotFound();

        return Ok(new
        {
            id = c.CustomerID, code = c.CustomerCode, name = c.CustomerName,
            phone = c.Phone, phone2 = c.Tel, email = c.Email,
            address = c.Address1, taxCode = c.TaxCode,
            representative = c.Nguoi_Dai_Dien,
            contactName = c.ContactName, contactEmail = c.ContactEmail,
            contactPhone = c.ContactPhone,
            source = c.CustomerSource, note = c.Note,
            status = MapStatus(c.Status ?? 1), createdAt = c.RegDate,
            modifiedAt = c.Modify_Date,
            contacts = Array.Empty<object>(), activities = Array.Empty<object>(),
        });
    }

    [HttpPost]
    [RequirePermission("customer.create")]
    public async Task<IActionResult> Create([FromBody] CustomerUpsertDto dto)
    {
        var code = string.IsNullOrWhiteSpace(dto.Code)
            ? $"KH-{DateTime.UtcNow:yyyyMMddHHmmss}" : dto.Code.Trim().ToUpper();

        if (await legacy.TCustomers.AnyAsync(c => c.CustomerCode == code))
            return BadRequest(new { message = $"Mã '{code}' đã tồn tại." });

        var customer = new TCustomer
        {
            CustomerCode    = code,
            CustomerName    = dto.Name.Trim(),
            Phone           = dto.Phone?.Trim(),
            Tel             = dto.Phone2?.Trim(),
            Email           = dto.Email?.Trim(),
            Address1        = dto.Address?.Trim(),
            TaxCode         = dto.TaxCode?.Trim(),
            Nguoi_Dai_Dien  = dto.Representative?.Trim(),
            CustomerSource  = dto.Source?.Trim(),
            Note            = dto.Note?.Trim(),
            Status          = ParseStatus(dto.Status),
            RegDate         = DateTime.UtcNow,
        };
        legacy.TCustomers.Add(customer);
        await legacy.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = customer.CustomerID },
            new { id = customer.CustomerID, code = customer.CustomerCode });
    }

    [HttpPut("{id:long}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> Update(long id, [FromBody] CustomerUpsertDto dto)
    {
        var c = await legacy.TCustomers.FindAsync(id);
        if (c == null) return NotFound();

        c.CustomerName   = dto.Name.Trim();
        c.Phone          = dto.Phone?.Trim();
        c.Tel            = dto.Phone2?.Trim();
        c.Email          = dto.Email?.Trim();
        c.Address1       = dto.Address?.Trim();
        c.TaxCode        = dto.TaxCode?.Trim();
        c.Nguoi_Dai_Dien = dto.Representative?.Trim();
        c.CustomerSource = dto.Source?.Trim();
        c.Note           = dto.Note?.Trim();
        c.Status         = ParseStatus(dto.Status);
        c.Modify_Date    = DateTime.UtcNow;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("{id:long}/status")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateStatus(long id, [FromBody] UpdateStatusDto dto)
    {
        var c = await legacy.TCustomers.FindAsync(id);
        if (c == null) return NotFound();
        c.Status = ParseStatus(dto.Status);
        c.Modify_Date = DateTime.UtcNow;
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:long}")]
    [RequirePermission("customer.delete")]
    public async Task<IActionResult> Delete(long id)
    {
        var c = await legacy.TCustomers.FindAsync(id);
        if (c == null) return NotFound();
        legacy.TCustomers.Remove(c);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("/api/follow-ups")]
    [RequirePermission("customer.view")]
    public IActionResult GetFollowUps() =>
        Ok(new { total = 0, items = Array.Empty<object>() });

    [HttpDelete("/api/follow-ups/{activityId:guid}/dismiss")]
    [RequirePermission("customer.edit")]
    public IActionResult DismissFollowUp(Guid activityId) => NoContent();
}

public record CustomerUpsertDto(
    string Name, string? Code,
    string? Phone, string? Phone2, string? Email,
    string? Address, string? TaxCode, string? Representative,
    string? Status, string? Source, string? Note,
    string? ShortName = null, string? Website = null, string? Industry = null,
    decimal? AnnualRevenue = null, int? EmployeeCount = null,
    DateTime? FirstContactDate = null, string? RepresentativeTitle = null
);
public record UpdateStatusDto(string Status);
