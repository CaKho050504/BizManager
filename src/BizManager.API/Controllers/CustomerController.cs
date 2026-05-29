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
public class CustomerController(LegacyDbContext legacy) : ControllerBase
{
    // TCustomer.Status: 0=Lost, 1=Active, 2=Potential, 3=Inactive
    private static int ParseStatus(string? s) => s?.Trim() switch
    {
        "Active"    => 1,
        "Potential" => 2,
        "Inactive"  => 3,
        "Lost"      => 0,
        _           => -1,
    };

    private static string MapStatus(int s) => s switch
    {
        1  => "Active",
        2  => "Potential",
        3  => "Inactive",
        0  => "Lost",
        _  => "Potential",
    };

    // ── GET: Danh sách khách hàng ─────────────────────────────────────────────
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
                (c.CustomerCode  != null && c.CustomerCode.Contains(s)) ||
                (c.Phone         != null && c.Phone.Contains(s)) ||
                (c.Email         != null && c.Email.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var si = ParseStatus(status);
            if (si >= 0) q = q.Where(c => c.Status == si);
        }

        if (!string.IsNullOrWhiteSpace(source))
            q = q.Where(c => c.CustomerSource == source.Trim());

        var total = await q.CountAsync();
        var rows  = await q
            .OrderByDescending(c => c.RegDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.CustomerID, c.CustomerCode, c.CustomerName,
                c.Phone, c.Tel, c.Email, c.Address1,
                c.TaxCode, c.Nguoi_Dai_Dien,
                c.ContactName, c.ContactEmail, c.ContactPhone,
                c.CustomerSource, c.Note, c.RegDate,
                c.Status, c.Login_UserName, c.Nganh_Nghe, c.KH_Cong_Ty,
            })
            .ToListAsync();

        var items = rows.Select(c => new
        {
            id             = c.CustomerID,
            code           = c.CustomerCode,
            name           = c.CustomerName,
            phone          = c.Phone,
            phone2         = c.Tel,
            email          = c.Email,
            address        = c.Address1,
            taxCode        = c.TaxCode,
            representative = c.Nguoi_Dai_Dien,
            contactName    = c.ContactName,
            contactEmail   = c.ContactEmail,
            contactPhone   = c.ContactPhone,
            source         = c.CustomerSource,
            note           = c.Note,
            industry       = c.Nganh_Nghe,
            isCompany      = c.KH_Cong_Ty,
            regDate        = c.RegDate,
            loginUsername  = c.Login_UserName,
            status         = MapStatus(c.Status),
        });

        return Ok(new { total, page, pageSize, items });
    }

    // ── GET: Chi tiết khách hàng ──────────────────────────────────────────────
    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        var c = await legacy.TCustomers.AsNoTracking()
            .FirstOrDefaultAsync(x => x.CustomerID == id);
        if (c == null) return NotFound();

        return Ok(new
        {
            id             = c.CustomerID,
            code           = c.CustomerCode,
            name           = c.CustomerName,
            phone          = c.Phone,
            phone2         = c.Tel,
            email          = c.Email,
            address        = c.Address1,
            taxCode        = c.TaxCode,
            representative = c.Nguoi_Dai_Dien,
            contactName    = c.ContactName,
            contactEmail   = c.ContactEmail,
            contactPhone   = c.ContactPhone,
            source         = c.CustomerSource,
            note           = c.Note,
            industry       = c.Nganh_Nghe,
            isCompany      = c.KH_Cong_Ty,
            regDate        = c.RegDate,
            status         = MapStatus(c.Status),
            contacts       = Array.Empty<object>(),
            activities     = Array.Empty<object>(),
        });
    }

    // ── POST: Tạo mới ─────────────────────────────────────────────────────────
    [HttpPost]
    [RequirePermission("customer.create")]
    public async Task<IActionResult> Create([FromBody] CustomerUpsertDto dto)
    {
        var code = string.IsNullOrWhiteSpace(dto.Code)
            ? $"KH-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : dto.Code.Trim().ToUpper();

        if (await legacy.TCustomers.AnyAsync(c => c.CustomerCode == code))
            return BadRequest(new { message = $"Mã khách hàng '{code}' đã tồn tại." });

        var si = ParseStatus(dto.Status);
        if (si < 0) si = 2; // default: Potential

        var customer = new TCustomer
        {
            CustomerCode   = code,
            CustomerName   = dto.Name.Trim(),
            Phone          = dto.Phone?.Trim(),
            Tel            = dto.Phone2?.Trim(),
            Email          = dto.Email?.Trim(),
            Address1       = dto.Address?.Trim(),
            TaxCode        = dto.TaxCode?.Trim(),
            Nguoi_Dai_Dien = dto.Representative?.Trim(),
            ContactName    = dto.ContactName?.Trim(),
            ContactEmail   = dto.ContactEmail?.Trim(),
            ContactPhone   = dto.ContactPhone?.Trim(),
            CustomerSource   = dto.Source?.Trim(),
            Note             = dto.Note?.Trim(),
            Nganh_Nghe       = dto.Industry?.Trim(),
            Status           = si,
            RegDate          = DateTime.UtcNow,
            KH_Cong_Ty       = dto.IsCompany,
            RegionID         = 0,
            Staff_ID         = 0,
            Tiem_Nang_ID     = 0,
            Total_Contract   = 0,
            Total_Payment    = 0,
        };

        try
        {
            legacy.TCustomers.Add(customer);
            await legacy.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể lưu khách hàng: {ex.InnerException?.Message ?? ex.Message}" });
        }

        return CreatedAtAction(nameof(GetById), new { id = customer.CustomerID },
            new { id = customer.CustomerID, code = customer.CustomerCode });
    }

    // ── PUT: Cập nhật ─────────────────────────────────────────────────────────
    [HttpPut("{id:long}")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> Update(long id, [FromBody] CustomerUpsertDto dto)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        var si = ParseStatus(dto.Status);
        if (si < 0) si = customer.Status;

        customer.CustomerName   = dto.Name.Trim();
        customer.Phone          = dto.Phone?.Trim();
        customer.Tel            = dto.Phone2?.Trim();
        customer.Email          = dto.Email?.Trim();
        customer.Address1       = dto.Address?.Trim();
        customer.TaxCode        = dto.TaxCode?.Trim();
        customer.Nguoi_Dai_Dien = dto.Representative?.Trim();
        customer.ContactName    = dto.ContactName?.Trim();
        customer.ContactEmail   = dto.ContactEmail?.Trim();
        customer.ContactPhone   = dto.ContactPhone?.Trim();
        customer.CustomerSource = dto.Source?.Trim();
        customer.Note           = dto.Note?.Trim();
        customer.Nganh_Nghe     = dto.Industry?.Trim();
        customer.KH_Cong_Ty     = dto.IsCompany;
        customer.Status         = si;

        try { await legacy.SaveChangesAsync(); }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể cập nhật khách hàng: {ex.InnerException?.Message ?? ex.Message}" });
        }
        return NoContent();
    }

    // ── PATCH: Cập nhật trạng thái ────────────────────────────────────────────
    [HttpPatch("{id:long}/status")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpdateStatus(long id, [FromBody] CustomerStatusDto dto)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        var si = ParseStatus(dto.Status);
        if (si < 0) return BadRequest(new { message = "Trạng thái không hợp lệ." });

        customer.Status = si;
        await legacy.SaveChangesAsync();
        return Ok(new { id = customer.CustomerID, status = MapStatus(customer.Status) });
    }

    // ── DELETE: Xóa ──────────────────────────────────────────────────────────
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

    // ── POST: Ghi nhận hoạt động (stub — AppClean không có bảng activity) ──────
    [HttpPost("{id:long}/activities")]
    [RequirePermission("customer.edit")]
    public IActionResult AddActivity(long id)
        => Ok(new { message = "Tính năng ghi nhận hoạt động đang được phát triển." });

    // ── Follow-ups (stub — AppClean không có bảng CustomerActivities) ─────────
    [HttpGet("/api/follow-ups")]
    [RequirePermission("customer.view")]
    public IActionResult GetFollowUps([FromQuery] string? filter, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
        => Ok(new { total = 0, page, pageSize, items = Array.Empty<object>(), overdueCount = 0, todayCount = 0, weekCount = 0 });

    [HttpDelete("/api/follow-ups/{activityId:guid}/dismiss")]
    [RequirePermission("customer.edit")]
    public IActionResult DismissFollowUp(Guid activityId)
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean không có bảng lịch sử hoạt động." });

    // ── Tài khoản khách hàng (portal login) ──────────────────────────────────
    [HttpGet("{id:long}/account")]
    [RequirePermission("customer.view")]
    public async Task<IActionResult> GetAccount(long id)
    {
        var c = await legacy.TCustomers.AsNoTracking()
            .FirstOrDefaultAsync(x => x.CustomerID == id);
        if (c == null) return NotFound();
        return Ok(new { hasAccount = !string.IsNullOrWhiteSpace(c.Login_UserName), username = c.Login_UserName, customerName = c.CustomerName });
    }

    [HttpPost("{id:long}/account")]
    [RequirePermission("customer.edit")]
    public async Task<IActionResult> UpsertAccount(long id, [FromBody] CustomerAccountDto dto)
    {
        var customer = await legacy.TCustomers.FindAsync(id);
        if (customer == null) return NotFound();

        var username = dto.Username.Trim();
        if (await legacy.TCustomers.AnyAsync(c => c.CustomerID != id && c.Login_UserName == username && c.Login_UserName != null && c.Login_UserName != ""))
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
}

// ── DTOs ───────────────────────────────────────────────────────────────────────

public record CustomerStatusDto(string Status);
public record CustomerAccountDto(string Username, string Password);

public class CustomerUpsertDto
{
    public string?  Code           { get; set; }
    public string   Name           { get; set; } = string.Empty;
    public bool     IsCompany      { get; set; }   // KH_Cong_Ty
    public string?  Phone          { get; set; }
    public string?  Phone2         { get; set; }
    public string?  Email          { get; set; }
    public string?  Address        { get; set; }
    public string?  TaxCode        { get; set; }
    public string?  Representative { get; set; }
    public string?  Industry       { get; set; }   // Nganh_Nghe
    public string?  ContactName    { get; set; }
    public string?  ContactEmail   { get; set; }
    public string?  ContactPhone   { get; set; }
    public string?  Source         { get; set; }
    public string?  Note           { get; set; }
    public string?  Status         { get; set; }
}
