using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.API.Authorization;
using BizManager.Domain.Authorization;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize]
public class AdminController(LegacyDbContext legacy) : ControllerBase
{
    private static readonly Guid AdminRoleId  = Guid.Parse("00000000-0000-0000-0000-000000000001");
    private static readonly Guid StaffRoleId  = Guid.Parse("00000000-0000-0000-0000-000000000003");
    private static readonly Guid PortalRoleId = Guid.Parse("00000000-0000-0000-0000-000000000004");

    private static bool IsActive(string? status) =>
        string.IsNullOrWhiteSpace(status) || status.Equals("Active", StringComparison.OrdinalIgnoreCase);

    // ── Permissions catalog ────────────────────────────────────────────────────
    [HttpGet("permissions/catalog")]
    [RequirePermission("admin.role.view")]
    public IActionResult GetPermissionCatalog() => Ok(new
    {
        modules = PermissionCatalog.Modules.Select(m => new
        {
            m.Code, m.Name,
            actions = m.Actions.Select(a => new
            {
                code   = $"{m.Code}.{a}",
                action = a,
                label  = PermissionCatalog.ActionLabels.GetValueOrDefault(a, a)
            })
        }),
        actionLabels = PermissionCatalog.ActionLabels
    });

    [HttpGet("my-permissions")]
    public IActionResult GetMyPermissions()
    {
        var role = User.FindFirstValue("role") ?? User.FindFirstValue(ClaimTypes.Role) ?? "Staff";
        var permissions = role.Equals("Admin", StringComparison.OrdinalIgnoreCase)
            ? PermissionCatalog.AllActionCodes
            : PermissionCatalog.AllActionCodes.Where(p => !p.StartsWith("admin.", StringComparison.OrdinalIgnoreCase));
        return Ok(new { permissions = permissions.OrderBy(x => x).ToList() });
    }

    // ── Roles ──────────────────────────────────────────────────────────────────
    [HttpGet("roles")]
    [RequirePermission("admin.role.view")]
    public async Task<IActionResult> GetRoles()
    {
        var users = await legacy.TUsers.AsNoTracking()
            .Where(u => u.DELETED == null || u.DELETED == false)
            .GroupBy(u => u.IS_ADMIN == true)
            .Select(g => new { IsAdmin = g.Key, Count = g.Count() })
            .ToListAsync();
        var portalCount = await legacy.TCustomers.AsNoTracking()
            .CountAsync(c => c.Login_UserName != null && c.Login_UserName != "");

        var adminCount = users.FirstOrDefault(x => x.IsAdmin)?.Count ?? 0;
        var staffCount = users.FirstOrDefault(x => !x.IsAdmin)?.Count ?? 0;

        return Ok(new[]
        {
            new { Id = AdminRoleId,  Name = "Admin",  Description = "AppClean USERS.IS_ADMIN = 1", userCount = adminCount,  permissions = PermissionCatalog.AllActionCodes.OrderBy(x => x).ToList() },
            new { Id = StaffRoleId,  Name = "Staff",  Description = "AppClean USERS.IS_ADMIN = 0", userCount = staffCount,  permissions = PermissionCatalog.AllActionCodes.Where(x => !x.StartsWith("admin.", StringComparison.OrdinalIgnoreCase)).OrderBy(x => x).ToList() },
            new { Id = PortalRoleId, Name = "Portal", Description = "AppClean TCustomer Login_UserName", userCount = portalCount, permissions = new List<string>() }
        });
    }

    [HttpPost("roles")]
    [RequirePermission("admin.role.create")]
    public IActionResult CreateRole() => BadRequest(new { message = "AppClean chỉ có IS_ADMIN, không có bảng Roles để tạo role mới." });

    [HttpPut("roles/{id:guid}")]
    [RequirePermission("admin.role.edit")]
    public IActionResult UpdateRole(Guid id) => BadRequest(new { message = "AppClean chỉ có IS_ADMIN, không hỗ trợ sửa role." });

    [HttpPut("roles/{id:guid}/permissions")]
    [RequirePermission("admin.role.edit")]
    public IActionResult UpdateRolePermissions(Guid id) => BadRequest(new { message = "AppClean không có bảng Permissions để sửa quyền." });

    [HttpDelete("roles/{id:guid}")]
    [RequirePermission("admin.role.delete")]
    public IActionResult DeleteRole(Guid id) => BadRequest(new { message = "Không thể xóa role mặc định của AppClean." });

    // ── Users LIST ─────────────────────────────────────────────────────────────
    [HttpGet("users")]
    [RequirePermission("admin.user.view")]
    public async Task<IActionResult> GetUsers(
        [FromQuery] string? search,
        [FromQuery] Guid? roleId,
        [FromQuery] string? status,
        [FromQuery] bool? portalOnly,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page     = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        if (portalOnly == true)
            return await GetPortalUsers(search, status, page, pageSize);

        var query = legacy.TUsers.AsNoTracking().AsQueryable();
        if (portalOnly == false)
            query = query.Where(u => u.DELETED == null || u.DELETED == false);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(u =>
                (u.USER_NAME  != null && u.USER_NAME.Contains(s))  ||
                (u.FIRST_NAME != null && u.FIRST_NAME.Contains(s)) ||
                (u.LAST_NAME  != null && u.LAST_NAME.Contains(s)));
        }

        if (roleId == AdminRoleId) query = query.Where(u => u.IS_ADMIN == true);
        if (roleId == StaffRoleId) query = query.Where(u => u.IS_ADMIN != true);

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (IsActive(status))
                query = query.Where(u => u.DELETED == null || u.DELETED == false);
            else
                query = query.Where(u => u.DELETED == true);
        }

        var total = await query.CountAsync();
        var rows  = await query.OrderBy(u => u.USER_NAME)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync();

        return Ok(new { total, page, pageSize, items = rows.Select(ToUserResponse) });
    }

    // ── CREATE user ────────────────────────────────────────────────────────────
    [HttpPost("users")]
    [RequirePermission("admin.user.create")]
    public async Task<IActionResult> CreateUser([FromBody] UserUpsertDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Username))
            return BadRequest(new { message = "Username không được để trống." });
        if (string.IsNullOrWhiteSpace(dto.Password))
            return BadRequest(new { message = "Mật khẩu không được để trống." });
        if (string.IsNullOrWhiteSpace(dto.FullName))
            return BadRequest(new { message = "Họ tên không được để trống." });

        // Portal user — link to TCustomer
        if (dto.CustomerId.HasValue && dto.CustomerId.Value > 0)
            return await CreatePortalUser(dto);

        // Internal staff — insert into USERS table
        var username = dto.Username.Trim();
        if (await legacy.TUsers.AnyAsync(u => u.USER_NAME == username))
            return BadRequest(new { message = $"Username '{username}' đã tồn tại trong hệ thống." });

        var (firstName, lastName) = SplitName(dto.FullName);
        var active = IsActive(dto.Status);
        var user = new TUser
        {
            USER_NAME  = username,
            USER_HASH  = HashPassword(dto.Password),
            FIRST_NAME = firstName,
            LAST_NAME  = lastName,
            STATUS     = active ? "Active" : "Inactive",
            DELETED    = !active,
            IS_ADMIN   = dto.RoleId == AdminRoleId,
        };

        try
        {
            legacy.TUsers.Add(user);
            await legacy.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể lưu vào USERS: {ex.InnerException?.Message ?? ex.Message}" });
        }

        return Ok(new { id = CreateStableUserId(user.ID), username = user.USER_NAME, message = "Tạo tài khoản thành công." });
    }

    // ── UPDATE user ────────────────────────────────────────────────────────────
    [HttpPut("users/{id:guid}")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUser(Guid id, [FromBody] UserUpsertDto dto)
    {
        if (TryGetPortalCustomerId(id, out var portalCustomerId))
            return await UpdatePortalUser(portalCustomerId, dto);

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound(new { message = "Không tìm thấy tài khoản." });

        if (!string.IsNullOrWhiteSpace(dto.FullName))
        {
            var (fn, ln) = SplitName(dto.FullName);
            user.FIRST_NAME = fn;
            user.LAST_NAME  = ln;
        }

        if (!string.IsNullOrWhiteSpace(dto.Status))
        {
            var active = IsActive(dto.Status);
            user.STATUS  = active ? "Active" : "Inactive";
            user.DELETED = !active;
        }

        if (dto.RoleId.HasValue)
            user.IS_ADMIN = dto.RoleId.Value == AdminRoleId;

        if (!string.IsNullOrWhiteSpace(dto.Password))
            user.USER_HASH = HashPassword(dto.Password);

        try { await legacy.SaveChangesAsync(); }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể cập nhật USERS: {ex.InnerException?.Message ?? ex.Message}" });
        }

        return Ok(new { id, message = "Cập nhật tài khoản thành công." });
    }

    // ── PATCH status ───────────────────────────────────────────────────────────
    [HttpPatch("users/{id:guid}/status")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUserStatus(Guid id, [FromBody] UserStatusDto dto)
    {
        var active = IsActive(dto.Status);

        if (TryGetPortalCustomerId(id, out var portalCustomerId))
        {
            var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == portalCustomerId);
            if (customer is null) return NotFound();
            if (!active) { customer.Login_UserName = null; customer.Login_Password = null; }
            await legacy.SaveChangesAsync();
            return Ok(new { id, status = dto.Status });
        }

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        user.STATUS  = active ? "Active" : "Inactive";
        user.DELETED = !active;
        await legacy.SaveChangesAsync();
        return Ok(new { id, status = dto.Status });
    }

    // ── DELETE user ────────────────────────────────────────────────────────────
    [HttpDelete("users/{id:guid}")]
    [RequirePermission("admin.user.delete")]
    public async Task<IActionResult> DeleteUser(Guid id)
    {
        if (CurrentUserId() == id)
            return BadRequest(new { message = "Không thể xóa tài khoản đang đăng nhập." });

        if (TryGetPortalCustomerId(id, out var portalCustomerId))
        {
            var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == portalCustomerId);
            if (customer is null) return NotFound();
            customer.Login_UserName = null;
            customer.Login_Password = null;
            await legacy.SaveChangesAsync();
            return Ok(new { message = "Đã xóa tài khoản portal." });
        }

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        legacy.TUsers.Remove(user);
        try
        {
            await legacy.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Khong the xoa khoi USERS: {ex.InnerException?.Message ?? ex.Message}" });
        }
        return Ok(new { message = "Da xoa tai khoan khoi USERS." });
    }

    // ── Portal helpers ─────────────────────────────────────────────────────────

    private async Task<IActionResult> GetPortalUsers(string? search, string? status, int page, int pageSize)
    {
        var query = legacy.TCustomers.AsNoTracking()
            .Where(c => c.Login_UserName != null && c.Login_UserName != "");

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(c =>
                c.CustomerName.Contains(s) ||
                (c.CustomerCode   != null && c.CustomerCode.Contains(s))   ||
                (c.Email          != null && c.Email.Contains(s))          ||
                (c.Phone          != null && c.Phone.Contains(s))          ||
                (c.Login_UserName != null && c.Login_UserName.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status) && !IsActive(status))
        {
            query = legacy.TCustomers.AsNoTracking()
                .Where(c => c.Login_UserName == null || c.Login_UserName == "");
        }

        var total = await query.CountAsync();
        var rows  = await query.OrderBy(c => c.CustomerName)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync();

        return Ok(new { total, page, pageSize, items = rows.Select(ToPortalUserResponse) });
    }

    private async Task<IActionResult> CreatePortalUser(UserUpsertDto dto)
    {
        var customer = await legacy.TCustomers
            .FirstOrDefaultAsync(c => c.CustomerID == dto.CustomerId!.Value);
        if (customer is null)
            return BadRequest(new { message = "Khách hàng không tồn tại trong AppClean.TCustomer." });

        if (string.IsNullOrWhiteSpace(dto.Username))
            return BadRequest(new { message = "Tên đăng nhập không được để trống." });
        if (string.IsNullOrWhiteSpace(dto.Password))
            return BadRequest(new { message = "Mật khẩu không được để trống." });

        var username = dto.Username.Trim();
        var duplicate = await legacy.TCustomers.AnyAsync(c =>
            c.CustomerID != customer.CustomerID &&
            c.Login_UserName == username &&
            c.Login_UserName != null && c.Login_UserName != "");
        if (duplicate)
            return BadRequest(new { message = $"Username '{username}' đã được dùng cho khách hàng khác." });

        customer.Login_UserName = username;
        customer.Login_Password = dto.Password;

        try { await legacy.SaveChangesAsync(); }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể cập nhật TCustomer: {ex.InnerException?.Message ?? ex.Message}" });
        }

        var id = CreatePortalUserId(customer.CustomerID);
        return Ok(new { id, username = customer.Login_UserName, message = "Tạo tài khoản portal thành công." });
    }

    private async Task<IActionResult> UpdatePortalUser(long customerId, UserUpsertDto dto)
    {
        var customer = await legacy.TCustomers
            .FirstOrDefaultAsync(c => c.CustomerID == customerId);
        if (customer is null) return NotFound();

        // Chuyển sang khách hàng khác
        if (dto.CustomerId.HasValue && dto.CustomerId.Value != customerId)
        {
            var target = await legacy.TCustomers
                .FirstOrDefaultAsync(c => c.CustomerID == dto.CustomerId.Value);
            if (target is null)
                return BadRequest(new { message = "Khách hàng đích không tồn tại." });

            target.Login_UserName = customer.Login_UserName;
            target.Login_Password = string.IsNullOrWhiteSpace(dto.Password)
                ? customer.Login_Password : dto.Password;
            customer.Login_UserName = null;
            customer.Login_Password = null;
        }
        else if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            if (!string.IsNullOrWhiteSpace(dto.OldPassword) &&
                customer.Login_Password != dto.OldPassword)
                return BadRequest(new { message = "Mật khẩu cũ không đúng." });

            customer.Login_Password = dto.Password;
        }

        try { await legacy.SaveChangesAsync(); }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể cập nhật TCustomer: {ex.InnerException?.Message ?? ex.Message}" });
        }

        return Ok(new { message = "Cập nhật tài khoản portal thành công." });
    }

    // ── Fix encoding ────────────────────────────────────────────────────────────
    [HttpPost("fix-customer-encoding")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> FixCustomerEncoding()
    {
        var customers = await legacy.TCustomers.ToListAsync();
        int fixedCustomers = 0;
        foreach (var c in customers)
        {
            bool changed = false;
            void Try(string? old, string? @new, Action<string> set) { if (@new != old && @new != null) { set(@new); changed = true; } }
            Try(c.CustomerName,   FixLatin1Utf8(c.CustomerName),   v => c.CustomerName   = v);
            Try(c.Nguoi_Dai_Dien, FixLatin1Utf8(c.Nguoi_Dai_Dien), v => c.Nguoi_Dai_Dien = v);
            Try(c.Address1,       FixLatin1Utf8(c.Address1),       v => c.Address1       = v);
            Try(c.ContactName,    FixLatin1Utf8(c.ContactName),    v => c.ContactName    = v);
            Try(c.Note,           FixLatin1Utf8(c.Note),           v => c.Note           = v);
            Try(c.CustomerSource, FixLatin1Utf8(c.CustomerSource), v => c.CustomerSource = v);
            if (changed) fixedCustomers++;
        }
        await legacy.SaveChangesAsync();

        var projects = await legacy.TProjects.ToListAsync();
        int fixedProjects = 0;
        foreach (var p in projects)
        {
            bool changed = false;
            var n1 = FixLatin1Utf8(p.Name); if (n1 != p.Name && n1 != null) { p.Name = n1; changed = true; }
            var n2 = FixLatin1Utf8(p.Note); if (n2 != p.Note && n2 != null) { p.Note = n2; changed = true; }
            if (changed) fixedProjects++;
        }
        await legacy.SaveChangesAsync();

        return Ok(new
        {
            message   = "Hoàn tất fix encoding.",
            customers = $"{fixedCustomers}/{customers.Count} khách hàng",
            projects  = $"{fixedProjects}/{projects.Count} dự án",
        });
    }

    // ── Static helpers ─────────────────────────────────────────────────────────

    private static object ToUserResponse(TUser user)
    {
        var id       = CreateStableUserId(user.ID);
        var fullName = $"{user.FIRST_NAME} {user.LAST_NAME}".Trim();
        if (string.IsNullOrWhiteSpace(fullName)) fullName = user.USER_NAME ?? "User";
        return new
        {
            Id = id, Username = user.USER_NAME ?? string.Empty,
            Email = string.Empty, FullName = fullName,
            Phone = (string?)null, Department = (string?)null, Position = (string?)null,
            AvatarUrl = (string?)null, LastLoginAt = (DateTime?)null,
            status      = user.DELETED == true ? "Inactive" : "Active",
            RoleId      = user.IS_ADMIN == true ? AdminRoleId : StaffRoleId,
            roleName    = user.IS_ADMIN == true ? "Admin" : "Staff",
            customerId  = (long?)null, customerName = (string?)null,
            CreatedAt   = (DateTime?)null, ModifiedAt = (DateTime?)null,
        };
    }

    private static object ToPortalUserResponse(TCustomer c) => new
    {
        Id           = CreatePortalUserId(c.CustomerID),
        Username     = c.Login_UserName ?? string.Empty,
        Email        = c.Email ?? string.Empty,
        FullName     = c.ContactName ?? c.CustomerName,
        Phone        = c.ContactPhone ?? c.Phone,
        Department   = (string?)null,
        Position     = "Customer Portal",
        AvatarUrl    = (string?)null,
        LastLoginAt  = (DateTime?)null,
        status       = "Active",
        RoleId       = PortalRoleId,
        roleName     = "Portal",
        customerId   = c.CustomerID,
        customerName = c.CustomerName,
        CreatedAt    = c.RegDate,
        ModifiedAt   = (DateTime?)null,
    };

    private static string FixLatin1Utf8(string? s)
    {
        if (string.IsNullOrEmpty(s) || !s.Any(c => c > 127 && c < 256)) return s ?? "";
        try
        {
            var bytes   = s.Select(c => (byte)(c & 0xFF)).ToArray();
            var decoded = Encoding.UTF8.GetString(bytes);
            return decoded.Contains('�') ? s : decoded;
        }
        catch { return s; }
    }

    private Guid? CurrentUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(value, out var id) ? id : null;
    }

    private static string HashPassword(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static (string First, string Last) SplitName(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName)) return (string.Empty, string.Empty);
        var parts = fullName.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        return parts.Length switch
        {
            0 => (string.Empty, string.Empty),
            1 => (parts[0], string.Empty),
            _ => (parts[0], parts[1])
        };
    }

    private static Guid CreateStableUserId(int legacyId)
    {
        var b = new byte[16];
        BitConverter.GetBytes(legacyId).CopyTo(b, 0);
        return new Guid(b);
    }

    private static int LegacyIdFromStableUserId(Guid id)
        => BitConverter.ToInt32(id.ToByteArray(), 0);

    private static Guid CreatePortalUserId(long customerId)
    {
        var b = new byte[16];
        BitConverter.GetBytes(customerId).CopyTo(b, 0);
        b[15] = 0x7f;
        return new Guid(b);
    }

    private static bool TryGetPortalCustomerId(Guid id, out long customerId)
    {
        var b = id.ToByteArray();
        customerId = b[15] == 0x7f ? BitConverter.ToInt64(b, 0) : 0;
        return b[15] == 0x7f;
    }
}

// ── DTOs ───────────────────────────────────────────────────────────────────────

/// <summary>Dùng cho cả tạo mới và cập nhật — tất cả field nullable để tránh lỗi binding.</summary>
public class UserUpsertDto
{
    public string?  Username   { get; set; }
    public string?  Password   { get; set; }
    public string?  OldPassword { get; set; }
    public string?  Email      { get; set; }
    public string?  FullName   { get; set; }
    public string?  Phone      { get; set; }
    public string?  Department { get; set; }
    public string?  Position   { get; set; }
    public Guid?    RoleId     { get; set; }
    public string?  Status     { get; set; }   // "Active" | "Inactive"
    public long?    CustomerId { get; set; }
}

public class UserStatusDto
{
    public string? Status { get; set; }  // "Active" | "Inactive"
}

public sealed record RoleUpsertDto(string Name, string? Description, List<string>? Permissions);
public sealed record RolePermissionUpdateDto(List<string> Permissions);
