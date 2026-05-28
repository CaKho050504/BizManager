using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
[RequirePermission("customer.view")]
public class CustomerController(AppDbContext db) : ControllerBase
{
    // ── GET: Lấy danh sách khách hàng có phân trang & bộ lọc ──────────────────────
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? source,
        [FromQuery] string? industry,
        [FromQuery] Guid? areaId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.Customers.AsQueryable();

        // 1. Tìm kiếm theo Tên, Mã, Điện thoại, Email
        if (!string.IsNullOrWhiteSpace(search))
        {
            var cleanSearch = search.Trim();
            q = q.Where(c => c.Name.Contains(cleanSearch) || 
                             c.Code.Contains(cleanSearch) || 
                             (c.Phone != null && c.Phone.Contains(cleanSearch)) || 
                             (c.Email != null && c.Email.Contains(cleanSearch)));
        }

        // 2. Lọc theo trạng thái
        if (Enum.TryParse<CustomerStatus>(status, out var statusEnum))
        {
            q = q.Where(c => c.Status == statusEnum);
        }

        // 3. Lọc theo nguồn (Source)
        if (!string.IsNullOrWhiteSpace(source))
        {
            q = q.Where(c => c.Source == source.Trim());
        }

        // 4. Lọc theo ngành nghề (Industry)
        if (!string.IsNullOrWhiteSpace(industry))
        {
            q = q.Where(c => c.Industry == industry.Trim());
        }

        // 5. Lọc theo khu vực (AreaId)
        if (areaId.HasValue)
        {
            q = q.Where(c => c.AreaId == areaId);
        }

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(c => c.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id,
                c.Code,
                c.Name,
                c.ShortName,
                c.Phone,
                c.Email,
                c.Website,
                c.Address,
                c.TaxCode,
                c.Representative,
                c.RepresentativeTitle,
                status = c.Status.ToString(),
                c.Source,
                c.Industry,
                c.AnnualRevenue,
                c.EmployeeCount,
                c.FirstContactDate,
                c.Note,
                c.AreaId,
                c.AssignedEmployeeId,
                c.CustomerTypeId,
                c.CreatedAt
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    // ── GET: Lấy chi tiết khách hàng kèm liên hệ, hoạt động, hợp đồng ────────────
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var customer = await db.Customers
            .Include(c => c.Contacts)
            .Include(c => c.Activities.OrderByDescending(a => a.ActivityDate).ThenByDescending(a => a.CreatedAt))
            .Include(c => c.Contracts.OrderByDescending(ct => ct.CreatedAt))
                .ThenInclude(ct => ct.ContractType)
            .Where(c => c.Id == id)
            .FirstOrDefaultAsync();

        if (customer == null) return NotFound();

        return Ok(new
        {
            customer.Id,
            customer.Code,
            customer.Name,
            customer.ShortName,
            customer.Phone,
            customer.Phone2,
            customer.Email,
            customer.Website,
            customer.Address,
            customer.TaxCode,
            customer.Representative,
            customer.RepresentativeTitle,
            status = customer.Status.ToString(),
            customer.Source,
            customer.Industry,
            customer.AnnualRevenue,
            customer.EmployeeCount,
            customer.FirstContactDate,
            customer.Note,
            customer.AreaId,
            customer.AssignedEmployeeId,
            customer.CustomerTypeId,
            customer.CreatedAt,
            customer.ModifiedAt,
            contacts = customer.Contacts.Select(ct => new
            {
                ct.Id, ct.FullName, ct.Title, ct.Department,
                ct.Phone, ct.Email, ct.IsPrimary, ct.Note
            }),
            activities = customer.Activities.Select(act => new
            {
                act.Id, act.ActivityType, act.Subject, act.Content,
                act.ActivityDate, act.Outcome, act.NextFollowUpDate, act.CreatedAt
            }),
            contracts = customer.Contracts.Select(ct => new
            {
                ct.Id, ct.Code, ct.Name, ct.StartDate, ct.EndDate,
                ct.Value, ct.TotalValue, status = ct.Status.ToString(),
                contractType = ct.ContractType.Name,
                ct.SignedDate, ct.CreatedAt
            })
        });
    }

    // ── Contacts ──────────────────────────────────────────────────────────────────

    [HttpPost("{id:guid}/contacts")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> AddContact(Guid id, [FromBody] ContactUpsertDto dto)
    {
        if (!await db.Customers.AnyAsync(c => c.Id == id)) return NotFound();
        var username = User.Identity?.Name ?? "system";

        if (dto.IsPrimary)
            await db.CustomerContacts.Where(c => c.CustomerId == id && c.IsPrimary)
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.IsPrimary, false));

        var contact = new CustomerContact
        {
            CustomerId = id,
            FullName = dto.FullName.Trim(),
            Title = dto.Title?.Trim(),
            Department = dto.Department?.Trim(),
            Phone = dto.Phone?.Trim(),
            Email = dto.Email?.Trim(),
            IsPrimary = dto.IsPrimary,
            Note = dto.Note?.Trim(),
            CreatedBy = username
        };
        db.CustomerContacts.Add(contact);
        await db.SaveChangesAsync();

        return Ok(new { contact.Id, contact.FullName, contact.Title, contact.Department, contact.Phone, contact.Email, contact.IsPrimary, contact.Note });
    }

    [HttpPut("{id:guid}/contacts/{contactId:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateContact(Guid id, Guid contactId, [FromBody] ContactUpsertDto dto)
    {
        var contact = await db.CustomerContacts.FirstOrDefaultAsync(c => c.Id == contactId && c.CustomerId == id);
        if (contact == null) return NotFound();
        var username = User.Identity?.Name ?? "system";

        if (dto.IsPrimary && !contact.IsPrimary)
            await db.CustomerContacts.Where(c => c.CustomerId == id && c.IsPrimary && c.Id != contactId)
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.IsPrimary, false));

        contact.FullName = dto.FullName.Trim();
        contact.Title = dto.Title?.Trim();
        contact.Department = dto.Department?.Trim();
        contact.Phone = dto.Phone?.Trim();
        contact.Email = dto.Email?.Trim();
        contact.IsPrimary = dto.IsPrimary;
        contact.Note = dto.Note?.Trim();
        contact.ModifiedAt = DateTime.UtcNow;
        contact.ModifiedBy = username;

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}/contacts/{contactId:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> DeleteContact(Guid id, Guid contactId)
    {
        var contact = await db.CustomerContacts.FirstOrDefaultAsync(c => c.Id == contactId && c.CustomerId == id);
        if (contact == null) return NotFound();
        db.CustomerContacts.Remove(contact);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("{id:guid}/contacts/{contactId:guid}/primary")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> SetPrimaryContact(Guid id, Guid contactId)
    {
        var contacts = await db.CustomerContacts.Where(c => c.CustomerId == id).ToListAsync();
        if (!contacts.Any(c => c.Id == contactId)) return NotFound();
        var username = User.Identity?.Name ?? "system";
        foreach (var c in contacts)
        {
            c.IsPrimary = c.Id == contactId;
            c.ModifiedAt = DateTime.UtcNow;
            c.ModifiedBy = username;
        }
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── Activities ────────────────────────────────────────────────────────────────

    [HttpPut("{id:guid}/activities/{activityId:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateActivity(Guid id, Guid activityId, [FromBody] CustomerActivityCreateDto dto)
    {
        var activity = await db.CustomerActivities.FirstOrDefaultAsync(a => a.Id == activityId && a.CustomerId == id);
        if (activity == null) return NotFound();
        var username = User.Identity?.Name ?? "system";

        activity.ActivityType = dto.ActivityType.Trim();
        activity.Subject = dto.Subject.Trim();
        activity.Content = dto.Content?.Trim();
        activity.ActivityDate = dto.ActivityDate ?? activity.ActivityDate;
        activity.Outcome = dto.Outcome?.Trim();
        activity.NextFollowUpDate = dto.NextFollowUpDate;
        activity.ModifiedAt = DateTime.UtcNow;
        activity.ModifiedBy = username;

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}/activities/{activityId:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> DeleteActivity(Guid id, Guid activityId)
    {
        var activity = await db.CustomerActivities.FirstOrDefaultAsync(a => a.Id == activityId && a.CustomerId == id);
        if (activity == null) return NotFound();
        db.CustomerActivities.Remove(activity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── POST: Tạo mới khách hàng ─────────────────────────────────────────────────
    [HttpPost]
    [RequirePermission("customer.create")]
    public async Task<IActionResult> Create([FromBody] CustomerUpsertDto dto)
    {
        var username = User.Identity?.Name ?? "system";
        
        // Tạo mã khách hàng tự động nếu bỏ trống
        var code = string.IsNullOrWhiteSpace(dto.Code) 
            ? $"KH-{DateTime.UtcNow:yyyyMMddHHmmss}" 
            : dto.Code.Trim().ToUpper();

        // Kiểm tra trùng mã khách hàng
        var codeExists = await db.Customers.AnyAsync(c => c.Code == code);
        if (codeExists)
        {
            return BadRequest(new { message = $"Mã khách hàng '{code}' đã tồn tại trong hệ thống." });
        }

        var customer = new Customer
        {
            Code = code,
            Name = dto.Name.Trim(),
            ShortName = dto.ShortName?.Trim(),
            Phone = dto.Phone?.Trim(),
            Phone2 = dto.Phone2?.Trim(),
            Email = dto.Email?.Trim(),
            Website = dto.Website?.Trim(),
            Address = dto.Address?.Trim(),
            TaxCode = dto.TaxCode?.Trim(),
            Representative = dto.Representative?.Trim(),
            RepresentativeTitle = dto.RepresentativeTitle?.Trim(),
            Status = Enum.TryParse<CustomerStatus>(dto.Status, out var statusEnum) ? statusEnum : CustomerStatus.Potential,
            Source = dto.Source?.Trim(),
            Industry = dto.Industry?.Trim(),
            AnnualRevenue = dto.AnnualRevenue,
            EmployeeCount = dto.EmployeeCount,
            FirstContactDate = dto.FirstContactDate,
            Note = dto.Note?.Trim(),
            AreaId = dto.AreaId,
            AssignedEmployeeId = dto.AssignedEmployeeId,
            CustomerTypeId = dto.CustomerTypeId,
            CreatedBy = username
        };

        db.Customers.Add(customer);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = customer.Id }, new { customer.Id, customer.Code });
    }

    // ── PUT: Cập nhật thông tin khách hàng ───────────────────────────────────────
    [HttpPut("{id:guid}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] CustomerUpsertDto dto)
    {
        var customer = await db.Customers.FindAsync(id);
        if (customer == null) return NotFound();

        var username = User.Identity?.Name ?? "system";

        // Cập nhật thông tin cơ bản
        customer.Name = dto.Name.Trim();
        customer.ShortName = dto.ShortName?.Trim();
        customer.Phone = dto.Phone?.Trim();
        customer.Phone2 = dto.Phone2?.Trim();
        customer.Email = dto.Email?.Trim();
        customer.Website = dto.Website?.Trim();
        customer.Address = dto.Address?.Trim();
        customer.TaxCode = dto.TaxCode?.Trim();
        customer.Representative = dto.Representative?.Trim();
        customer.RepresentativeTitle = dto.RepresentativeTitle?.Trim();
        customer.Status = Enum.TryParse<CustomerStatus>(dto.Status, out var statusEnum) ? statusEnum : customer.Status;
        customer.Source = dto.Source?.Trim();
        customer.Industry = dto.Industry?.Trim();
        customer.AnnualRevenue = dto.AnnualRevenue;
        customer.EmployeeCount = dto.EmployeeCount;
        customer.FirstContactDate = dto.FirstContactDate;
        customer.Note = dto.Note?.Trim();
        customer.AreaId = dto.AreaId;
        customer.AssignedEmployeeId = dto.AssignedEmployeeId;
        customer.CustomerTypeId = dto.CustomerTypeId;
        
        customer.ModifiedAt = DateTime.UtcNow;
        customer.ModifiedBy = username;

        await db.SaveChangesAsync();
        return NoContent();
    }

    // ── PATCH: Cập nhật nhanh trạng thái (Kanban drag and drop) ─────────────────
    [HttpPatch("{id:guid}/status")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] CustomerStatusUpdateDto dto)
    {
        var customer = await db.Customers.FindAsync(id);
        if (customer == null) return NotFound();

        if (!Enum.TryParse<CustomerStatus>(dto.Status, out var statusEnum))
        {
            return BadRequest(new { message = $"Trạng thái '{dto.Status}' không hợp lệ." });
        }

        var username = User.Identity?.Name ?? "system";
        customer.Status = statusEnum;
        customer.ModifiedAt = DateTime.UtcNow;
        customer.ModifiedBy = username;

        await db.SaveChangesAsync();
        return Ok(new { customer.Id, status = customer.Status.ToString() });
    }

    // ── DELETE: Xóa khách hàng ───────────────────────────────────────────────────
    [HttpDelete("{id:guid}")]
    [RequirePermission("customer.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var customer = await db.Customers.FindAsync(id);
        if (customer == null) return NotFound();

        db.Customers.Remove(customer);
        await db.SaveChangesAsync();
        
        return NoContent();
    }

    // ── POST: Thêm mới lịch sử hoạt động tương tác khách hàng ────────────────────
    [HttpPost("{id:guid}/activities")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> AddActivity(Guid id, [FromBody] CustomerActivityCreateDto dto)
    {
        var customerExists = await db.Customers.AnyAsync(c => c.Id == id);
        if (!customerExists) return NotFound();

        var username = User.Identity?.Name ?? "system";

        var activity = new CustomerActivity
        {
            CustomerId = id,
            ActivityType = dto.ActivityType.Trim(),
            Subject = dto.Subject.Trim(),
            Content = dto.Content?.Trim(),
            ActivityDate = dto.ActivityDate ?? DateTime.UtcNow,
            Outcome = dto.Outcome?.Trim(),
            NextFollowUpDate = dto.NextFollowUpDate,
            CreatedBy = username
        };

        db.CustomerActivities.Add(activity);
        await db.SaveChangesAsync();

        return Ok(new
        {
            activity.Id,
            activity.ActivityType,
            activity.Subject,
            activity.Content,
            activity.ActivityDate,
            activity.Outcome,
            activity.NextFollowUpDate,
            activity.CreatedAt
        });
    }

    // ── Follow-ups ────────────────────────────────────────────────────────────────

    [HttpGet("/api/follow-ups")]
    [RequirePermission("customer.view")]
    public async Task<IActionResult> GetFollowUps(
        [FromQuery] string? filter, // "today" | "overdue" | "week" | "all"
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var now = DateTime.UtcNow;
        var todayStart = now.Date;
        var todayEnd   = todayStart.AddDays(1);
        var weekEnd    = todayStart.AddDays(7);

        var q = db.CustomerActivities
            .Include(a => a.Customer)
            .Where(a => a.NextFollowUpDate.HasValue);

        q = filter switch
        {
            "today"   => q.Where(a => a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < todayEnd),
            "overdue" => q.Where(a => a.NextFollowUpDate < todayStart),
            "week"    => q.Where(a => a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < weekEnd),
            _         => q,
        };

        var total = await q.CountAsync();
        var items = await q
            .OrderBy(a => a.NextFollowUpDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                a.Id,
                a.ActivityType,
                a.Subject,
                a.Content,
                a.Outcome,
                a.ActivityDate,
                a.NextFollowUpDate,
                customerId   = a.CustomerId,
                customerCode = a.Customer.Code,
                customerName = a.Customer.Name,
            })
            .ToListAsync();

        var overdueCount = await db.CustomerActivities
            .CountAsync(a => a.NextFollowUpDate.HasValue && a.NextFollowUpDate < todayStart);
        var todayCount = await db.CustomerActivities
            .CountAsync(a => a.NextFollowUpDate.HasValue && a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < todayEnd);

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

// ── DTOs ───────────────────────────────────────────────────────────────────────

public record CustomerUpsertDto(
    string Name,
    string? Code,
    string? ShortName,
    string? Phone,
    string? Phone2,
    string? Email,
    string? Website,
    string? Address,
    string? TaxCode,
    string? Representative,
    string? RepresentativeTitle,
    string Status,
    string? Source,
    string? Industry,
    decimal? AnnualRevenue,
    int? EmployeeCount,
    DateTime? FirstContactDate,
    string? Note,
    Guid? AreaId,
    Guid? AssignedEmployeeId,
    Guid? CustomerTypeId
);

public record CustomerStatusUpdateDto(string Status);

public record CustomerActivityCreateDto(
    string ActivityType,
    string Subject,
    string? Content,
    DateTime? ActivityDate,
    string? Outcome,
    DateTime? NextFollowUpDate
);

public record ContactUpsertDto(
    string FullName,
    string? Title,
    string? Department,
    string? Phone,
    string? Email,
    bool IsPrimary,
    string? Note
);
