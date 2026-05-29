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
        var role = User.FindFirstValue("role") ?? "Staff";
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

        var query = legacy.TUsers.AsNoTracking().AsQueryable();

        if (portalOnly == true)
        {
            return Ok(new { total = 0, page, pageSize, items = Array.Empty<object>() });
        }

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
            customerId = (Guid?)null,
            customerName = (string?)null,
            CreatedAt = (DateTime?)null,
            ModifiedAt = (DateTime?)null
        };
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
}

public sealed record RoleUpsertDto(string Name, string? Description, List<string>? Permissions);
public sealed record RolePermissionUpdateDto(List<string> Permissions);

public sealed record UserCreateDto(
    string Username,
    string Password,
    string Email,
    string FullName,
    string? Phone,
    string? Department,
    string? Position,
    Guid RoleId,
    UserStatus Status,
    Guid? CustomerId);

public sealed record UserUpdateDto(
    string Email,
    string FullName,
    string? Password,
    string? Phone,
    string? Department,
    string? Position,
    Guid RoleId,
    UserStatus Status,
    Guid? CustomerId);

public sealed record UserStatusUpdateDto(UserStatus Status);
