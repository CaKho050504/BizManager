using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.API.Authorization;
using BizManager.Domain.Authorization;
using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize]
public class AdminController(AppDbContext db) : ControllerBase
{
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
    public async Task<IActionResult> GetMyPermissions()
    {
        var userId = CurrentUserId();
        if (userId is null) return Unauthorized();

        var permissions = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .SelectMany(u => u.Role.Permissions)
            .Where(p => p.IsAllowed)
            .Select(p => p.ActionCode)
            .ToListAsync();

        return Ok(new { permissions });
    }

    [HttpGet("roles")]
    [RequirePermission("admin.role.view")]
    public async Task<IActionResult> GetRoles()
    {
        var roles = await db.Roles
            .AsNoTracking()
            .Include(r => r.Permissions)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Description,
                r.CreatedAt,
                r.ModifiedAt,
                userCount = r.Users.Count,
                permissions = r.Permissions
                    .Where(p => p.IsAllowed)
                    .Select(p => p.ActionCode)
                    .OrderBy(x => x)
                    .ToList()
            })
            .OrderBy(r => r.Name)
            .ToListAsync();

        return Ok(roles);
    }

    [HttpPost("roles")]
    [RequirePermission("admin.role.create")]
    public async Task<IActionResult> CreateRole([FromBody] RoleUpsertDto dto)
    {
        var name = dto.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Name == name))
        {
            return BadRequest(new { message = "Ten role da ton tai." });
        }

        var role = new Role
        {
            Name = name,
            Description = dto.Description?.Trim() ?? string.Empty,
            CreatedBy = CurrentUsername()
        };

        db.Roles.Add(role);
        await db.SaveChangesAsync();

        await SaveRolePermissionsAsync(role.Id, dto.Permissions ?? []);
        return CreatedAtAction(nameof(GetRoles), new { id = role.Id }, new { role.Id });
    }

    [HttpPut("roles/{id:guid}")]
    [RequirePermission("admin.role.edit")]
    public async Task<IActionResult> UpdateRole(Guid id, [FromBody] RoleUpsertDto dto)
    {
        var role = await db.Roles.FindAsync(id);
        if (role is null) return NotFound();

        var name = dto.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Id != id && r.Name == name))
        {
            return BadRequest(new { message = "Ten role da ton tai." });
        }

        role.Name = name;
        role.Description = dto.Description?.Trim() ?? string.Empty;
        role.ModifiedAt = DateTime.UtcNow;
        role.ModifiedBy = CurrentUsername();

        await SaveRolePermissionsAsync(role.Id, dto.Permissions ?? []);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("roles/{id:guid}/permissions")]
    [RequirePermission("admin.role.edit")]
    public async Task<IActionResult> UpdateRolePermissions(Guid id, [FromBody] RolePermissionUpdateDto dto)
    {
        if (!await db.Roles.AnyAsync(r => r.Id == id)) return NotFound();

        await SaveRolePermissionsAsync(id, dto.Permissions);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("roles/{id:guid}")]
    [RequirePermission("admin.role.delete")]
    public async Task<IActionResult> DeleteRole(Guid id)
    {
        var role = await db.Roles.Include(r => r.Users).FirstOrDefaultAsync(r => r.Id == id);
        if (role is null) return NotFound();
        if (role.Users.Count > 0)
        {
            return BadRequest(new { message = "Role dang co user su dung, khong the xoa." });
        }

        db.Roles.Remove(role);
        await db.SaveChangesAsync();
        return NoContent();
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
        var query = db.Users.AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Customer)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(u =>
                u.Username.Contains(s) ||
                u.Email.Contains(s) ||
                u.FullName.Contains(s) ||
                (u.Phone != null && u.Phone.Contains(s)));
        }

        if (roleId.HasValue) query = query.Where(u => u.RoleId == roleId);
        if (Enum.TryParse<UserStatus>(status, out var statusEnum)) query = query.Where(u => u.Status == statusEnum);
        if (portalOnly == true)  query = query.Where(u => u.CustomerId != null);
        if (portalOnly == false) query = query.Where(u => u.CustomerId == null);

        var total = await query.CountAsync();
        var items = await query
            .OrderByDescending(u => u.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new
            {
                u.Id,
                u.Username,
                u.Email,
                u.FullName,
                u.Phone,
                u.Department,
                u.Position,
                u.AvatarUrl,
                u.LastLoginAt,
                status = u.Status.ToString(),
                u.RoleId,
                roleName = u.Role.Name,
                customerId = u.CustomerId,
                customerName = u.Customer != null ? u.Customer.Name : null,
                u.CreatedAt,
                u.ModifiedAt
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpPost("users")]
    [RequirePermission("admin.user.create")]
    public async Task<IActionResult> CreateUser([FromBody] UserCreateDto dto)
    {
        var username = dto.Username.Trim();
        var email = dto.Email.Trim();

        if (await db.Users.AnyAsync(u => u.Username == username))
        {
            return BadRequest(new { message = "Username da ton tai." });
        }

        if (await db.Users.AnyAsync(u => u.Email == email))
        {
            return BadRequest(new { message = "Email da ton tai." });
        }

        if (!await db.Roles.AnyAsync(r => r.Id == dto.RoleId))
        {
            return BadRequest(new { message = "Role khong hop le." });
        }

        if (dto.CustomerId.HasValue && !await db.Customers.AnyAsync(c => c.Id == dto.CustomerId))
            return BadRequest(new { message = "Khách hàng không tồn tại." });

        var user = new User
        {
            Username = username,
            Email = email,
            FullName = dto.FullName.Trim(),
            Phone = dto.Phone?.Trim(),
            Department = dto.Department?.Trim(),
            Position = dto.Position?.Trim(),
            RoleId = dto.RoleId,
            Status = dto.Status,
            CustomerId = dto.CustomerId,
            PasswordHash = HashPassword(dto.Password),
            CreatedBy = CurrentUsername()
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetUsers), new { id = user.Id }, new { user.Id });
    }

    [HttpPut("users/{id:guid}")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUser(Guid id, [FromBody] UserUpdateDto dto)
    {
        var user = await db.Users.FindAsync(id);
        if (user is null) return NotFound();

        var email = dto.Email.Trim();
        if (await db.Users.AnyAsync(u => u.Id != id && u.Email == email))
        {
            return BadRequest(new { message = "Email da ton tai." });
        }

        if (!await db.Roles.AnyAsync(r => r.Id == dto.RoleId))
        {
            return BadRequest(new { message = "Role khong hop le." });
        }

        if (dto.CustomerId.HasValue && !await db.Customers.AnyAsync(c => c.Id == dto.CustomerId))
            return BadRequest(new { message = "Khách hàng không tồn tại." });

        user.Email = email;
        user.FullName = dto.FullName.Trim();
        user.Phone = dto.Phone?.Trim();
        user.Department = dto.Department?.Trim();
        user.Position = dto.Position?.Trim();
        user.RoleId = dto.RoleId;
        user.Status = dto.Status;
        user.CustomerId = dto.CustomerId;
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = CurrentUsername();

        if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            user.PasswordHash = HashPassword(dto.Password);
        }

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("users/{id:guid}/status")]
    [RequirePermission("admin.user.edit")]
    public async Task<IActionResult> UpdateUserStatus(Guid id, [FromBody] UserStatusUpdateDto dto)
    {
        var user = await db.Users.FindAsync(id);
        if (user is null) return NotFound();

        user.Status = dto.Status;
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = CurrentUsername();
        await db.SaveChangesAsync();

        return Ok(new { user.Id, status = user.Status.ToString() });
    }

    [HttpDelete("users/{id:guid}")]
    [RequirePermission("admin.user.delete")]
    public async Task<IActionResult> DeleteUser(Guid id)
    {
        if (CurrentUserId() == id)
        {
            return BadRequest(new { message = "Khong the xoa tai khoan dang dang nhap." });
        }

        var user = await db.Users.FindAsync(id);
        if (user is null) return NotFound();

        db.Users.Remove(user);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task SaveRolePermissionsAsync(Guid roleId, IEnumerable<string> requestedPermissions)
    {
        var valid = requestedPermissions
            .Where(PermissionCatalog.IsValidActionCode)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var existing = await db.Permissions
            .IgnoreQueryFilters()
            .Where(p => p.RoleId == roleId)
            .ToListAsync();

        foreach (var permission in existing)
        {
            var shouldAllow = valid.Contains(permission.ActionCode);
            permission.IsAllowed = shouldAllow;
            permission.IsDeleted = false;
            permission.ModifiedAt = DateTime.UtcNow;
            permission.ModifiedBy = CurrentUsername();
        }

        var existingCodes = existing.Select(p => p.ActionCode).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var actionCode in valid.Where(p => !existingCodes.Contains(p)))
        {
            db.Permissions.Add(new Permission
            {
                RoleId = roleId,
                ActionCode = actionCode,
                IsAllowed = true,
                CreatedBy = CurrentUsername()
            });
        }
    }

    private Guid? CurrentUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(value, out var id) ? id : null;
    }

    private string CurrentUsername() => User.Identity?.Name ?? "system";

    private static string HashPassword(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        return Convert.ToHexString(bytes).ToLower();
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
