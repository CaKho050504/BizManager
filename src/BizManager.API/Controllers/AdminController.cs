using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.API.Authorization;
using BizManager.Domain.Authorization;
using BizManager.Domain.Enums;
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
    private static readonly Guid AdminRoleId = Guid.Parse("00000000-0000-0000-0000-000000000001");
    private static readonly Guid StaffRoleId = Guid.Parse("00000000-0000-0000-0000-000000000003");
    private static readonly Guid PortalRoleId = Guid.Parse("00000000-0000-0000-0000-000000000004");

    [HttpGet("permissions/catalog")]
    [RequirePermission("admin.role.view")]
    public IActionResult GetPermissionCatalog()
    {
        return Ok(new
        {
            modules = PermissionCatalog.Modules.Select(m => new
            {
                m.Code,
                m.Name,
                actions = m.Actions.Select(a => new
                {
                    code = $"{m.Code}.{a}",
                    action = a,
                    label = PermissionCatalog.ActionLabels.GetValueOrDefault(a, a)
                })
            }),
            actionLabels = PermissionCatalog.ActionLabels
        });
    }

    [HttpGet("my-permissions")]
    public IActionResult GetMyPermissions()
    {
        var role = User.FindFirstValue("role") ?? User.FindFirstValue(ClaimTypes.Role) ?? "Staff";
        var permissions = role.Equals("Admin", StringComparison.OrdinalIgnoreCase)
            ? PermissionCatalog.AllActionCodes
            : PermissionCatalog.AllActionCodes.Where(p => !p.StartsWith("admin.", StringComparison.OrdinalIgnoreCase));

        return Ok(new { permissions = permissions.OrderBy(x => x).ToList() });
    }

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
            new
            {
                Id = AdminRoleId,
                Name = "Admin",
                Description = "Mapped from AppClean.USERS.IS_ADMIN = 1",
                CreatedAt = (DateTime?)null,
                ModifiedAt = (DateTime?)null,
                userCount = adminCount,
                permissions = PermissionCatalog.AllActionCodes.OrderBy(x => x).ToList()
            },
            new
            {
                Id = StaffRoleId,
                Name = "Staff",
                Description = "Mapped from AppClean.USERS.IS_ADMIN = 0",
                CreatedAt = (DateTime?)null,
                ModifiedAt = (DateTime?)null,
                userCount = staffCount,
                permissions = PermissionCatalog.AllActionCodes
                    .Where(x => !x.StartsWith("admin.", StringComparison.OrdinalIgnoreCase))
                    .OrderBy(x => x)
                    .ToList()
            },
            new
            {
                Id = PortalRoleId,
                Name = "Portal",
                Description = "Mapped from AppClean.TCustomer Login_UserName/Login_Password",
                CreatedAt = (DateTime?)null,
                ModifiedAt = (DateTime?)null,
                userCount = portalCount,
                permissions = new List<string>()
            }
        });
    }

    [HttpPost("roles")]
    [RequirePermission("admin.role.create")]
    public IActionResult CreateRole([FromBody] RoleUpsertDto dto)
    {
        return BadRequest(new { message = "AppClean chi co IS_ADMIN, khong co bang Roles de tao role moi." });
    }

    [HttpPut("roles/{id:guid}")]
    [RequirePermission("admin.role.edit")]
    public IActionResult UpdateRole(Guid id, [FromBody] RoleUpsertDto dto)
    {
        return BadRequest(new { message = "AppClean chi co IS_ADMIN, khong co bang Roles de sua role." });
    }

    [HttpPut("roles/{id:guid}/permissions")]
    [RequirePermission("admin.role.edit")]
    public IActionResult UpdateRolePermissions(Guid id, [FromBody] RolePermissionUpdateDto dto)
    {
        return BadRequest(new { message = "AppClean chi co IS_ADMIN, khong co bang Permissions de sua quyen." });
    }

    [HttpDelete("roles/{id:guid}")]
    [RequirePermission("admin.role.delete")]
    public IActionResult DeleteRole(Guid id)
    {
        return BadRequest(new { message = "Khong the xoa role mac dinh cua AppClean." });
    }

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
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        if (portalOnly == true)
        {
            return await GetPortalUsers(search, status, page, pageSize);
        }

        var query = legacy.TUsers.AsNoTracking().AsQueryable();
        if (portalOnly == false)
        {
            query = query.Where(u => u.DELETED == null || u.DELETED == false);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(u =>
                (u.USER_NAME != null && u.USER_NAME.Contains(s)) ||
                (u.FIRST_NAME != null && u.FIRST_NAME.Contains(s)) ||
                (u.LAST_NAME != null && u.LAST_NAME.Contains(s)));
        }

        if (roleId == AdminRoleId) query = query.Where(u => u.IS_ADMIN == true);
        if (roleId == StaffRoleId) query = query.Where(u => u.IS_ADMIN != true);

        if (Enum.TryParse<UserStatus>(status, out var statusEnum))
        {
            query = statusEnum == UserStatus.Active
                ? query.Where(u => u.DELETED == null || u.DELETED == false)
                : query.Where(u => u.DELETED == true);
        }

        var total = await query.CountAsync();
        var rows = await query
            .OrderBy(u => u.USER_NAME)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var items = rows.Select(ToUserResponse).ToList();
        return Ok(new { total, page, pageSize, items });
    }

    [HttpPost("users")]
    [RequirePermission("admin.user.create")]
    public async Task<IActionResult> CreateUser([FromBody] UserCreateDto dto)
    {
        if (dto.CustomerId.HasValue)
        {
            return await CreatePortalUser(dto);
        }

        var username = dto.Username.Trim();
        if (await legacy.TUsers.AnyAsync(u => u.USER_NAME == username))
        {
            return BadRequest(new { message = "Username da ton tai trong AppClean.USERS." });
        }

        var (firstName, lastName) = SplitName(dto.FullName);
        var user = new TUser
        {
            USER_NAME = username,
            USER_HASH = HashPassword(dto.Password),
            FIRST_NAME = firstName,
            LAST_NAME = lastName,
            STATUS = dto.Status == UserStatus.Active ? "Active" : "Inactive",
            DELETED = dto.Status != UserStatus.Active,
            IS_ADMIN = dto.RoleId == AdminRoleId
        };

        legacy.TUsers.Add(user);
        await legacy.SaveChangesAsync();

        return CreatedAtAction(nameof(GetUsers), new { id = CreateStableUserId(user.ID) }, new { id = CreateStableUserId(user.ID) });
    }

    [HttpPut("users/{id:guid}")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUser(Guid id, [FromBody] UserUpdateDto dto)
    {
        if (TryGetPortalCustomerId(id, out var portalCustomerId))
        {
            return await UpdatePortalUser(portalCustomerId, dto);
        }

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        var (firstName, lastName) = SplitName(dto.FullName);
        user.FIRST_NAME = firstName;
        user.LAST_NAME = lastName;
        user.STATUS = dto.Status == UserStatus.Active ? "Active" : "Inactive";
        user.DELETED = dto.Status != UserStatus.Active;
        user.IS_ADMIN = dto.RoleId == AdminRoleId;

        if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            user.USER_HASH = HashPassword(dto.Password);
        }

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("users/{id:guid}/status")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUserStatus(Guid id, [FromBody] UserStatusUpdateDto dto)
    {
        if (TryGetPortalCustomerId(id, out var portalCustomerId))
        {
            var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == portalCustomerId);
            if (customer is null) return NotFound();

            if (dto.Status == UserStatus.Inactive)
            {
                customer.Login_UserName = null;
                customer.Login_Password = null;
            }

            await legacy.SaveChangesAsync();
            return Ok(new { id, status = dto.Status.ToString() });
        }

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        user.STATUS = dto.Status == UserStatus.Active ? "Active" : "Inactive";
        user.DELETED = dto.Status != UserStatus.Active;
        await legacy.SaveChangesAsync();

        return Ok(new { id, status = dto.Status.ToString() });
    }

    [HttpDelete("users/{id:guid}")]
    [RequirePermission("admin.user.delete")]
    public async Task<IActionResult> DeleteUser(Guid id)
    {
        if (CurrentUserId() == id)
        {
            return BadRequest(new { message = "Khong the xoa tai khoan dang dang nhap." });
        }

        if (TryGetPortalCustomerId(id, out var portalCustomerId))
        {
            var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == portalCustomerId);
            if (customer is null) return NotFound();

            customer.Login_UserName = null;
            customer.Login_Password = null;
            await legacy.SaveChangesAsync();
            return NoContent();
        }

        var legacyId = LegacyIdFromStableUserId(id);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        user.DELETED = true;
        user.STATUS = "Inactive";
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    private static object ToUserResponse(TUser user)
    {
        var id = CreateStableUserId(user.ID);
        var fullName = $"{user.FIRST_NAME} {user.LAST_NAME}".Trim();
        if (string.IsNullOrWhiteSpace(fullName)) fullName = user.USER_NAME ?? "User";
        var isAdmin = user.IS_ADMIN == true;
        var isDeleted = user.DELETED == true;

        return new
        {
            Id = id,
            Username = user.USER_NAME ?? string.Empty,
            Email = string.Empty,
            FullName = fullName,
            Phone = (string?)null,
            Department = (string?)null,
            Position = (string?)null,
            AvatarUrl = (string?)null,
            LastLoginAt = (DateTime?)null,
            status = isDeleted ? UserStatus.Inactive.ToString() : UserStatus.Active.ToString(),
            RoleId = isAdmin ? AdminRoleId : StaffRoleId,
            roleName = isAdmin ? "Admin" : "Staff",
            customerId = (long?)null,
            customerName = (string?)null,
            CreatedAt = (DateTime?)null,
            ModifiedAt = (DateTime?)null
        };
    }

    private async Task<IActionResult> GetPortalUsers(string? search, string? status, int page, int pageSize)
    {
        var query = legacy.TCustomers.AsNoTracking()
            .Where(c => c.Login_UserName != null && c.Login_UserName != "");

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(c =>
                c.CustomerName.Contains(s) ||
                (c.CustomerCode != null && c.CustomerCode.Contains(s)) ||
                (c.Email != null && c.Email.Contains(s)) ||
                (c.Phone != null && c.Phone.Contains(s)) ||
                (c.Login_UserName != null && c.Login_UserName.Contains(s)));
        }

        if (Enum.TryParse<UserStatus>(status, out var statusEnum) && statusEnum == UserStatus.Inactive)
        {
            query = legacy.TCustomers.AsNoTracking()
                .Where(c => c.Login_UserName == null || c.Login_UserName == "");
        }

        var total = await query.CountAsync();
        var rows = await query
            .OrderBy(c => c.CustomerName)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var items = rows.Select(ToPortalUserResponse).ToList();
        return Ok(new { total, page, pageSize, items });
    }

    private async Task<IActionResult> CreatePortalUser(UserCreateDto dto)
    {
        if (!dto.CustomerId.HasValue)
        {
            return BadRequest(new { message = "Can chon khach hang de tao tai khoan portal." });
        }

        var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == dto.CustomerId.Value);
        if (customer is null) return BadRequest(new { message = "Khach hang khong ton tai trong AppClean.TCustomer." });

        var username = dto.Username.Trim();
        if (await legacy.TCustomers.AnyAsync(c => c.CustomerID != customer.CustomerID && c.Login_UserName == username))
        {
            return BadRequest(new { message = "Username portal da ton tai trong AppClean.TCustomer." });
        }

        customer.Login_UserName = username;
        customer.Login_Password = dto.Password;
        await legacy.SaveChangesAsync();

        var id = CreatePortalUserId(customer.CustomerID);
        return CreatedAtAction(nameof(GetUsers), new { id }, new { id });
    }

    private async Task<IActionResult> UpdatePortalUser(long customerId, UserUpdateDto dto)
    {
        var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == customerId);
        if (customer is null) return NotFound();

        if (dto.CustomerId.HasValue && dto.CustomerId.Value != customerId)
        {
            var target = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == dto.CustomerId.Value);
            if (target is null) return BadRequest(new { message = "Khach hang khong ton tai trong AppClean.TCustomer." });

            target.Login_UserName = customer.Login_UserName;
            target.Login_Password = string.IsNullOrWhiteSpace(dto.Password) ? customer.Login_Password : dto.Password;
            customer.Login_UserName = null;
            customer.Login_Password = null;
        }
        else if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            // Xác thực mật khẩu cũ nếu có
            if (!string.IsNullOrWhiteSpace(dto.OldPassword) &&
                customer.Login_Password != dto.OldPassword)
            {
                return BadRequest(new { message = "Mật khẩu cũ không đúng." });
            }
            customer.Login_Password = dto.Password;
        }

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    private static object ToPortalUserResponse(TCustomer customer)
    {
        return new
        {
            Id = CreatePortalUserId(customer.CustomerID),
            Username = customer.Login_UserName ?? string.Empty,
            Email = customer.Email ?? string.Empty,
            FullName = customer.ContactName ?? customer.CustomerName,
            Phone = customer.ContactPhone ?? customer.Phone,
            Department = (string?)null,
            Position = "Customer Portal",
            AvatarUrl = (string?)null,
            LastLoginAt = (DateTime?)null,
            status = UserStatus.Active.ToString(),
            RoleId = PortalRoleId,
            roleName = "Portal",
            customerId = customer.CustomerID,
            customerName = customer.CustomerName,
            CreatedAt = customer.RegDate,
            ModifiedAt = (DateTime?)null
        };
    }

    // ── Fix encoding UTF-8 stored as Latin-1 (TCustomer + TProject) ──────────
    [HttpPost("fix-customer-encoding")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> FixCustomerEncoding()
    {
        // Fix TCustomer
        var customers = await legacy.TCustomers.ToListAsync();
        int fixedCustomers = 0;
        foreach (var c in customers)
        {
            bool changed = false;
            var n1 = FixLatin1Utf8(c.CustomerName);    if (n1 != c.CustomerName)    { c.CustomerName    = n1; changed = true; }
            var n2 = FixLatin1Utf8(c.Nguoi_Dai_Dien);  if (n2 != c.Nguoi_Dai_Dien)  { c.Nguoi_Dai_Dien  = n2; changed = true; }
            var n3 = FixLatin1Utf8(c.Address1);         if (n3 != c.Address1)         { c.Address1        = n3; changed = true; }
            var n4 = FixLatin1Utf8(c.ContactName);      if (n4 != c.ContactName)      { c.ContactName     = n4; changed = true; }
            var n5 = FixLatin1Utf8(c.Note);             if (n5 != c.Note)             { c.Note            = n5; changed = true; }
            var n6 = FixLatin1Utf8(c.CustomerSource);   if (n6 != c.CustomerSource)   { c.CustomerSource  = n6; changed = true; }
            if (changed) fixedCustomers++;
        }
        await legacy.SaveChangesAsync();

        // Fix TProject
        var projects = await legacy.TProjects.ToListAsync();
        int fixedProjects = 0;
        foreach (var p in projects)
        {
            bool changed = false;
            var p1 = FixLatin1Utf8(p.Name); if (p1 != p.Name) { p.Name = p1; changed = true; }
            var p2 = FixLatin1Utf8(p.Note); if (p2 != p.Note) { p.Note = p2; changed = true; }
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

    private static string FixLatin1Utf8(string? s)
    {
        if (string.IsNullOrEmpty(s)) return s ?? "";
        // Kiểm tra có ký tự Latin-1 đặc trưng của UTF-8 bị đọc sai không
        if (!s.Any(c => c > 127 && c < 256)) return s;
        try
        {
            var bytes = s.Select(c => (byte)(c & 0xFF)).ToArray();
            var decoded = Encoding.UTF8.GetString(bytes);
            // Nếu decoded chứa replacement char → không fix (data không phải UTF-8)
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

    private static (string FirstName, string LastName) SplitName(string fullName)
    {
        var parts = fullName.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        return parts.Length switch
        {
            0 => (string.Empty, string.Empty),
            1 => (parts[0], string.Empty),
            _ => (parts[0], parts[1])
        };
    }

    private static Guid CreateStableUserId(int legacyUserId)
    {
        var bytes = new byte[16];
        BitConverter.GetBytes(legacyUserId).CopyTo(bytes, 0);
        return new Guid(bytes);
    }

    private static int LegacyIdFromStableUserId(Guid id)
    {
        return BitConverter.ToInt32(id.ToByteArray(), 0);
    }

    private static Guid CreatePortalUserId(long customerId)
    {
        var bytes = new byte[16];
        BitConverter.GetBytes(customerId).CopyTo(bytes, 0);
        bytes[15] = 0x7f;
        return new Guid(bytes);
    }

    private static bool TryGetPortalCustomerId(Guid id, out long customerId)
    {
        var bytes = id.ToByteArray();
        customerId = bytes[15] == 0x7f ? BitConverter.ToInt64(bytes, 0) : 0;
        return bytes[15] == 0x7f;
    }
}

public sealed record RoleUpsertDto(string Name, string? Description, List<string>? Permissions);
public sealed record RolePermissionUpdateDto(List<string> Permissions);

public sealed record UserCreateDto(
    string Username,
    string Password,
    string? Email,
    string FullName,
    string? Phone,
    string? Department,
    string? Position,
    Guid RoleId,
    UserStatus Status,
    long? CustomerId);

public sealed record UserUpdateDto(
    string? Email,
    string FullName,
    string? Password,
    string? OldPassword,
    string? Phone,
    string? Department,
    string? Position,
    Guid RoleId,
    UserStatus Status,
    long? CustomerId);

public sealed record UserStatusUpdateDto(UserStatus Status);
