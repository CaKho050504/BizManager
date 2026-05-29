using BizManager.Domain.Entities;
using BizManager.Infrastructure.Data;
using BizManager.Infrastructure.Data.Legacy;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
[RequirePermission("customer.view")]
public class CustomerController(AppDbContext db, LegacyDbContext legacy) : ControllerBase
{
    // ── Status helpers ─────────────────────────────────────────────────────────
    // AppClean Status int: 1=Active, 0=Inactive, 2=Potential (best-guess mapping)
    private static string MapCustomerStatus(int status) => status switch
    {
        1 => "Active",
        2 => "Potential",
        3 => "Inactive",
        _ => "Potential",
    };

    // ── GET: Lấy danh sách khách hàng có phân trang & bộ lọc ──────────────────
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? source,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = legacy.TCustomers.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(c =>
                c.CustomerName.Contains(s) ||
                (c.CustomerCode != null && c.CustomerCode.Contains(s)) ||
                (c.Phone != null && c.Phone.Contains(s)) ||
                (c.Email != null && c.Email.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status) && int.TryParse(status, out var statusInt))
            q = q.Where(c => c.Status == statusInt);

        if (!string.IsNullOrWhiteSpace(source))
            q = q.Where(c => c.CustomerSource == source.Trim());

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(c => c.RegDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                id           = c.CustomerID,
                code         = c.CustomerCode,
                name         = c.CustomerName,
                phone        = c.Phone,
                email        = c.Email,
                address      = c.Address1,
                taxCode      = c.TaxCode,
                representative = c.Nguoi_Dai_Dien,
                source       = c.CustomerSource,
                note         = c.Note,
                regDate      = c.RegDate,
                statusInt    = c.Status,
                loginUsername = c.Login_UserName,
            })
            .ToListAsync();

        var mapped = items.Select(c => new
        {
            c.id, c.code, c.name, c.phone, c.email, c.address, c.taxCode,
            c.representative, c.source, c.note, c.regDate, c.loginUsername,
            status = MapCustomerStatus(c.statusInt),
        });

        return Ok(new { total, page, pageSize, items = mapped });
    }

    // ── GET: Lấy chi tiết khách hàng ──────────────────────────────────────────
    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        var c = await legacy.TCustomers.AsNoTracking()
            .FirstOrDefaultAsync(x => x.CustomerID == id);

        if (c == null) return NotFound();

        return Ok(new
        {
            id           = c.CustomerID,
            code         = c.CustomerCode,
            name         = c.CustomerName,
            phone        = c.Phone,
            phone2       = c.Tel,
            email        = c.Email,
            address      = c.Address1,
            taxCode      = c.TaxCode,
            representative = c.Nguoi_Dai_Dien,
            contactName  = c.ContactName,
            contactEmail = c.ContactEmail,
            contactPhone = c.ContactPhone,
            source       = c.CustomerSource,
            note         = c.Note,
            regDate      = c.RegDate,
            status       = MapCustomerStatus(c.Status),
        });
    }

    // ── POST: Tạo mới khách hàng ──────────────────────────────────────────────
    [HttpPost]
    [RequirePermission("customer.create")]
    public async Task<IActionResult> Create([FromBody] LegacyCustomerUpsertDto dto)
    {
        var code = string.IsNullOrWhiteSpace(dto.Code)
            ? $"KH-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : dto.Code.Trim().ToUpper();

        var codeExists = await legacy.TCustomers.AnyAsync(c => c.CustomerCode == code);
        if (codeExists)
            return BadRequest(new { message = $"Mã khách hàng '{code}' đã tồn tại." });

        var customer = new BizManager.Infrastructure.Data.Legacy.TCustomer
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
            Status          = dto.StatusInt,
            RegDate         = DateTime.UtcNow,
        };

        legacy.TCustomers.Add(customer);
        await legacy.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = customer.CustomerID },
            new { id = customer.CustomerID, code = customer.CustomerCode });
    }

    // ── PUT: Cập nhật khách hàng ──────────────────────────────────────────────
    [HttpPut("{id:long}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> Update(long id, [FromBody] LegacyCustomerUpsertDto dto)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        customer.CustomerName   = dto.Name.Trim();
        customer.Phone          = dto.Phone?.Trim();
        customer.Tel            = dto.Phone2?.Trim();
        customer.Email          = dto.Email?.Trim();
        customer.Address1       = dto.Address?.Trim();
        customer.TaxCode        = dto.TaxCode?.Trim();
        customer.Nguoi_Dai_Dien = dto.Representative?.Trim();
        customer.CustomerSource = dto.Source?.Trim();
        customer.Note           = dto.Note?.Trim();
        customer.Status         = dto.StatusInt;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    // ── DELETE: Xóa khách hàng ────────────────────────────────────────────────
    [HttpDelete("{id:long}")]
    [RequirePermission("customer.delete")]
    public async Task<IActionResult> Delete(long id)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        legacy.TCustomers.Remove(customer);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    // ── Follow-ups (still use AppDbContext — BizManager-owned activities) ──────

    [HttpGet("/api/follow-ups")]
    [RequirePermission("customer.view")]
    public async Task<IActionResult> GetFollowUps(
        [FromQuery] string? filter,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var now        = DateTime.UtcNow;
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
            .CountAsync(a => a.NextFollowUpDate.HasValue
                && a.NextFollowUpDate >= todayStart && a.NextFollowUpDate < todayEnd);

        return Ok(new { total, page, pageSize, items, overdueCount, todayCount });
    }

    // ── Tài khoản khách hàng ──────────────────────────────────────────────────

    [HttpGet("{id:long}/account")]
    [RequirePermission("customer.view")]
    public async Task<IActionResult> GetAccount(long id)
    {
        var customer = await legacy.TCustomers.AsNoTracking()
            .FirstOrDefaultAsync(c => c.CustomerID == id);
        if (customer == null) return NotFound();

        return Ok(new
        {
            hasAccount = !string.IsNullOrWhiteSpace(customer.Login_UserName),
            username = customer.Login_UserName,
            customerName = customer.CustomerName,
        });
    }

    [HttpPost("{id:long}/account")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpsertAccount(long id, [FromBody] CustomerAccountDto dto)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        var username = dto.Username.Trim();
        var duplicate = await legacy.TCustomers.AnyAsync(c =>
            c.CustomerID != id &&
            c.Login_UserName == username &&
            c.Login_UserName != null && c.Login_UserName != "");
        if (duplicate)
            return BadRequest(new { message = $"Tên đăng nhập '{username}' đã được dùng cho khách hàng khác." });

        customer.Login_UserName = username;
        customer.Login_Password = dto.Password;
        await legacy.SaveChangesAsync();

        return Ok(new { username = customer.Login_UserName });
    }

    [HttpDelete("{id:long}/account")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> DeleteAccount(long id)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        customer.Login_UserName = null;
        customer.Login_Password = null;
        await legacy.SaveChangesAsync();

        return NoContent();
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

public record CustomerAccountDto(string Username, string Password);

public record LegacyCustomerUpsertDto(
    string Name,
    string? Code,
    string? Phone,
    string? Phone2,
    string? Email,
    string? Address,
    string? TaxCode,
    string? Representative,
    string? Source,
    string? Note,
    int StatusInt
);
