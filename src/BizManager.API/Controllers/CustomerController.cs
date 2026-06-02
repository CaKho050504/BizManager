using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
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
public class CustomerController(AppDbContext db) : ControllerBase
{
    private static CustomerStatus ParseStatus(string? s) => s switch
    {
        "Active"   => CustomerStatus.Active,
        "Inactive" => CustomerStatus.Inactive,
        "Lost"     => CustomerStatus.Lost,
        _          => CustomerStatus.Potential,
    };

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? source,
        [FromQuery] string? industry,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.Customers.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(c =>
                c.Name.Contains(s) || c.Code.Contains(s) ||
                (c.Phone != null && c.Phone.Contains(s)) ||
                (c.Email != null && c.Email.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<CustomerStatus>(status, out var st))
            q = q.Where(c => c.Status == st);

        if (!string.IsNullOrWhiteSpace(source))
            q = q.Where(c => c.Source == source.Trim());

        if (!string.IsNullOrWhiteSpace(industry))
            q = q.Where(c => c.Industry == industry.Trim());

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(c => c.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                id = c.Id, code = c.Code, name = c.Name,
                shortName = c.ShortName, phone = c.Phone, phone2 = c.Phone2,
                email = c.Email, website = c.Website, address = c.Address,
                taxCode = c.TaxCode, representative = c.Representative,
                representativeTitle = c.RepresentativeTitle,
                status = c.Status.ToString(), source = c.Source,
                industry = c.Industry, annualRevenue = c.AnnualRevenue,
                employeeCount = c.EmployeeCount, firstContactDate = c.FirstContactDate,
                note = c.Note, createdAt = c.CreatedAt,
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var c = await db.Customers
            .Include(x => x.Contacts)
            .Include(x => x.Activities.OrderByDescending(a => a.ActivityDate))
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);
        if (c == null) return NotFound();

        return Ok(new
        {
            id = c.Id, code = c.Code, name = c.Name,
            shortName = c.ShortName, phone = c.Phone, phone2 = c.Phone2,
            email = c.Email, website = c.Website, address = c.Address,
            taxCode = c.TaxCode, representative = c.Representative,
            representativeTitle = c.RepresentativeTitle,
            status = c.Status.ToString(), source = c.Source,
            industry = c.Industry, annualRevenue = c.AnnualRevenue,
            employeeCount = c.EmployeeCount, firstContactDate = c.FirstContactDate,
            note = c.Note, createdAt = c.CreatedAt, modifiedAt = c.ModifiedAt,
            contacts = c.Contacts.Select(ct => new
            {
                id = ct.Id, fullName = ct.FullName, title = ct.Title,
                department = ct.Department, phone = ct.Phone,
                email = ct.Email, isPrimary = ct.IsPrimary, note = ct.Note,
            }),
            activities = c.Activities.Select(a => new
            {
                id = a.Id, activityType = a.ActivityType, subject = a.Subject,
                content = a.Content, activityDate = a.ActivityDate,
                outcome = a.Outcome, nextFollowUpDate = a.NextFollowUpDate,
                createdAt = a.CreatedAt,
            }),
        });
    }

    [HttpPost]
    [RequirePermission("customer.create")]
    public async Task<IActionResult> Create([FromBody] CustomerUpsertDto dto)
    {
        var code = string.IsNullOrWhiteSpace(dto.Code)
            ? $"KH-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : dto.Code.Trim().ToUpper();

        if (await db.Customers.AnyAsync(c => c.Code == code))
            return BadRequest(new { message = $"Mã khách hàng '{code}' đã tồn tại." });

        var customer = new Customer
        {
            Code = code, Name = dto.Name.Trim(),
            ShortName = dto.ShortName?.Trim(), Phone = dto.Phone?.Trim(),
            Phone2 = dto.Phone2?.Trim(), Email = dto.Email?.Trim(),
            Website = dto.Website?.Trim(), Address = dto.Address?.Trim(),
            TaxCode = dto.TaxCode?.Trim(), Representative = dto.Representative?.Trim(),
            RepresentativeTitle = dto.RepresentativeTitle?.Trim(),
            Status = ParseStatus(dto.Status), Source = dto.Source?.Trim(),
            Industry = dto.Industry?.Trim(), AnnualRevenue = dto.AnnualRevenue,
            EmployeeCount = dto.EmployeeCount, FirstContactDate = dto.FirstContactDate,
            Note = dto.Note?.Trim(),
            CreatedBy = User.FindFirstValue(ClaimTypes.Name) ?? "system",
            CreatedAt = DateTime.UtcNow,
        };

        db.Customers.Add(customer);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = customer.Id },
            new { id = customer.Id, code = customer.Code });
    }

    [HttpPut("{id:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] CustomerUpsertDto dto)
    {
        var c = await db.Customers.FindAsync(id);
        if (c == null) return NotFound();

        c.Name = dto.Name.Trim(); c.ShortName = dto.ShortName?.Trim();
        c.Phone = dto.Phone?.Trim(); c.Phone2 = dto.Phone2?.Trim();
        c.Email = dto.Email?.Trim(); c.Website = dto.Website?.Trim();
        c.Address = dto.Address?.Trim(); c.TaxCode = dto.TaxCode?.Trim();
        c.Representative = dto.Representative?.Trim();
        c.RepresentativeTitle = dto.RepresentativeTitle?.Trim();
        c.Status = ParseStatus(dto.Status); c.Source = dto.Source?.Trim();
        c.Industry = dto.Industry?.Trim(); c.AnnualRevenue = dto.AnnualRevenue;
        c.EmployeeCount = dto.EmployeeCount; c.FirstContactDate = dto.FirstContactDate;
        c.Note = dto.Note?.Trim();
        c.ModifiedAt = DateTime.UtcNow;
        c.ModifiedBy = User.FindFirstValue(ClaimTypes.Name) ?? "system";

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("{id:guid}/status")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateStatusDto dto)
    {
        var c = await db.Customers.FindAsync(id);
        if (c == null) return NotFound();
        c.Status = ParseStatus(dto.Status);
        c.ModifiedAt = DateTime.UtcNow;
        c.ModifiedBy = User.FindFirstValue(ClaimTypes.Name) ?? "system";
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [RequirePermission("customer.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var c = await db.Customers.FindAsync(id);
        if (c == null) return NotFound();
        db.Customers.Remove(c);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/activities")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> AddActivity(Guid id, [FromBody] AddActivityDto dto)
    {
        if (!await db.Customers.AnyAsync(c => c.Id == id)) return NotFound();
        var activity = new CustomerActivity
        {
            CustomerId = id,
            ActivityType = dto.ActivityType ?? "OTHER",
            Subject = dto.Subject ?? string.Empty,
            Content = dto.Content, ActivityDate = dto.ActivityDate ?? DateTime.UtcNow,
            Outcome = dto.Outcome, NextFollowUpDate = dto.NextFollowUpDate,
            CreatedBy = User.FindFirstValue(ClaimTypes.Name) ?? "system",
            CreatedAt = DateTime.UtcNow,
        };
        db.CustomerActivities.Add(activity);
        await db.SaveChangesAsync();
        return Ok(new { id = activity.Id });
    }

    [HttpGet("/api/follow-ups")]
    [RequirePermission("customer.view")]
    public async Task<IActionResult> GetFollowUps(
        [FromQuery] string? filter, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        var now = DateTime.UtcNow;
        var todayStart = now.Date;
        var todayEnd = todayStart.AddDays(1);
        var weekEnd = todayStart.AddDays(7);

        var q = db.CustomerActivities.Include(a => a.Customer)
            .Where(a => a.NextFollowUpDate.HasValue);

        q = filter switch
        {
            "today"   => q.Where(a => a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < todayEnd),
            "overdue" => q.Where(a => a.NextFollowUpDate < todayStart),
            "week"    => q.Where(a => a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < weekEnd),
            _         => q,
        };

        var total = await q.CountAsync();
        var items = await q.OrderBy(a => a.NextFollowUpDate)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(a => new
            {
                a.Id, a.ActivityType, a.Subject, a.Content,
                a.Outcome, a.ActivityDate, a.NextFollowUpDate,
                customerId = a.CustomerId,
                customerCode = a.Customer.Code,
                customerName = a.Customer.Name,
            }).ToListAsync();

        var overdueCount = await db.CustomerActivities
            .CountAsync(a => a.NextFollowUpDate.HasValue && a.NextFollowUpDate < todayStart);
        var todayCount = await db.CustomerActivities
            .CountAsync(a => a.NextFollowUpDate.HasValue
                && a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < todayEnd);

        return Ok(new { total, page, pageSize, items, overdueCount, todayCount });
    }

    [HttpDelete("/api/follow-ups/{activityId:guid}/dismiss")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> DismissFollowUp(Guid activityId)
    {
        var activity = await db.CustomerActivities.FindAsync(activityId);
        if (activity == null) return NotFound();
        activity.NextFollowUpDate = null;
        activity.ModifiedAt = DateTime.UtcNow;
        activity.ModifiedBy = User.Identity?.Name ?? "system";
        await db.SaveChangesAsync();
        return NoContent();
    }
}

public record CustomerUpsertDto(
    string Name, string? Code, string? ShortName,
    string? Phone, string? Phone2, string? Email, string? Website,
    string? Address, string? TaxCode,
    string? Representative, string? RepresentativeTitle,
    string? Status, string? Source, string? Industry,
    decimal? AnnualRevenue, int? EmployeeCount,
    DateTime? FirstContactDate, string? Note
);
public record UpdateStatusDto(string Status);
public record AddActivityDto(
    string? ActivityType, string? Subject, string? Content,
    DateTime? ActivityDate, string? Outcome, DateTime? NextFollowUpDate
);
