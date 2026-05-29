using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.Infrastructure.Data;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ProfileController(AppDbContext db, LegacyDbContext legacy, IWebHostEnvironment env) : ControllerBase
{
    // ── GET /api/profile ───────────────────────────────────────────────────────
    // Hỗ trợ cả 3 loại user:
    //   1. AppDbContext users  (Google / BizManager-native)
    //   2. Legacy staff/admin  (AppClean USERS table — không có trong AppDbContext)
    //   3. Portal customer     (TCustomer table)
    [HttpGet]
    public async Task<IActionResult> GetProfile()
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid)) return Unauthorized();

        // 1. AppDbContext user
        var dbUser = await db.Users.Include(x => x.Role).FirstOrDefaultAsync(x => x.Id == guid);
        if (dbUser is not null)
            return Ok(ToProfileResponse(dbUser));

        // 2. Legacy staff/admin (CreateStableUserId: bytes[0-3] = int legacyId, bytes[15] != 0x7f)
        var bytes = guid.ToByteArray();
        if (bytes[15] != 0x7f)
        {
            var legacyId = BitConverter.ToInt32(bytes, 0);
            var legacyUser = await legacy.TUsers.AsNoTracking()
                .FirstOrDefaultAsync(u => u.ID == legacyId);
            if (legacyUser is not null)
            {
                var fullName = $"{legacyUser.FIRST_NAME} {legacyUser.LAST_NAME}".Trim();
                return Ok(new
                {
                    Id       = guid,
                    FullName = string.IsNullOrWhiteSpace(fullName) ? legacyUser.USER_NAME : fullName,
                    Email    = (string?)null,
                    Phone    = (string?)null,
                    AvatarUrl = (string?)null,
                    role     = legacyUser.IS_ADMIN == true ? "Admin" : "Staff",
                    isLegacy = true, // FE biết để disable edit password
                });
            }
        }

        // 3. Portal customer (bytes[15] == 0x7f)
        if (bytes[15] == 0x7f)
        {
            var customerId = BitConverter.ToInt64(bytes, 0);
            var customer = await legacy.TCustomers.AsNoTracking()
                .FirstOrDefaultAsync(c => c.CustomerID == customerId);
            if (customer is not null)
            {
                return Ok(new
                {
                    Id       = guid,
                    FullName = customer.CustomerName,
                    Email    = customer.Email,
                    Phone    = customer.Phone,
                    AvatarUrl = (string?)null,
                    role     = "Customer",
                    isLegacy = true,
                });
            }
        }

        return Unauthorized();
    }

    // ── PUT /api/profile ───────────────────────────────────────────────────────
    [HttpPut]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid)) return Unauthorized();

        // 1. AppDbContext user
        var dbUser = await db.Users.Include(x => x.Role).FirstOrDefaultAsync(x => x.Id == guid);
        if (dbUser is not null)
        {
            dbUser.FullName = req.FullName.Trim();
            dbUser.Phone    = string.IsNullOrWhiteSpace(req.Phone) ? null : req.Phone.Trim();
            dbUser.ModifiedAt = DateTime.UtcNow;
            dbUser.ModifiedBy = dbUser.Username;
            await db.SaveChangesAsync();
            return Ok(ToProfileResponse(dbUser));
        }

        // 2. Legacy staff/admin
        var bytes = guid.ToByteArray();
        if (bytes[15] != 0x7f)
        {
            var legacyId   = BitConverter.ToInt32(bytes, 0);
            var legacyUser = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
            if (legacyUser is null) return NotFound();

            var (firstName, lastName) = SplitName(req.FullName.Trim());
            legacyUser.FIRST_NAME = firstName;
            legacyUser.LAST_NAME  = lastName;
            await legacy.SaveChangesAsync();

            var fullName = $"{legacyUser.FIRST_NAME} {legacyUser.LAST_NAME}".Trim();
            return Ok(new
            {
                Id        = guid,
                FullName  = fullName,
                Email     = (string?)null,
                Phone     = (string?)null,
                AvatarUrl = (string?)null,
                role      = legacyUser.IS_ADMIN == true ? "Admin" : "Staff",
                isLegacy  = true,
            });
        }

        // 3. Portal customer — cập nhật CustomerName + Phone
        if (bytes[15] == 0x7f)
        {
            var customerId = BitConverter.ToInt64(bytes, 0);
            var customer   = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == customerId);
            if (customer is null) return NotFound();

            customer.CustomerName = req.FullName.Trim();
            if (!string.IsNullOrWhiteSpace(req.Phone))
                customer.Phone = req.Phone.Trim();
            await legacy.SaveChangesAsync();

            return Ok(new
            {
                Id        = guid,
                FullName  = customer.CustomerName,
                Email     = customer.Email,
                Phone     = customer.Phone,
                AvatarUrl = (string?)null,
                role      = "Customer",
                isLegacy  = true,
            });
        }

        return Unauthorized();
    }

    private static (string First, string Last) SplitName(string fullName)
    {
        var parts = fullName.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        return parts.Length switch
        {
            0 => ("", ""),
            1 => (parts[0], ""),
            _ => (parts[0], parts[1]),
        };
    }

    // ── PUT /api/profile/password ──────────────────────────────────────────────
    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid))
            return Unauthorized();

        var bytes = guid.ToByteArray();

        // 1. AppDbContext user
        var dbUser = await db.Users.Include(x => x.Role).FirstOrDefaultAsync(x => x.Id == guid);
        if (dbUser is not null)
        {
            if (dbUser.PasswordHash != ComputeHash(req.CurrentPassword))
                return BadRequest(new { message = "Mật khẩu cũ không đúng" });

            dbUser.PasswordHash = ComputeHash(req.NewPassword);
            dbUser.ModifiedAt = DateTime.UtcNow;
            dbUser.ModifiedBy = dbUser.Username;
            await db.SaveChangesAsync();
            return NoContent();
        }

        // 2. Legacy staff/admin (bytes[15] != 0x7f)
        if (bytes[15] != 0x7f)
        {
            var legacyId   = BitConverter.ToInt32(bytes, 0);
            var legacyUser = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
            if (legacyUser is null) return Unauthorized();

            if (legacyUser.USER_HASH != ComputeHash(req.CurrentPassword))
                return BadRequest(new { message = "Mật khẩu cũ không đúng" });

            legacyUser.USER_HASH = ComputeHash(req.NewPassword);
            await legacy.SaveChangesAsync();
            return NoContent();
        }

        return BadRequest(new { message = "Tài khoản portal không hỗ trợ đổi mật khẩu tại đây." });
    }

    // ── POST /api/profile/avatar ───────────────────────────────────────────────
    [HttpPost("avatar")]
    public async Task<IActionResult> UploadAvatar([FromForm] IFormFile file)
    {
        var user = await GetAppDbUserAsync();
        if (user is null) return BadRequest(new { message = "Tài khoản này không hỗ trợ upload avatar." });

        if (file.Length == 0) return BadRequest(new { message = "File không hợp lệ" });
        if (!file.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Chỉ chấp nhận file ảnh" });

        var extension = GetImageExtension(file.ContentType, file.FileName);
        var fileName = $"{user.Id:N}-{DateTime.UtcNow:yyyyMMddHHmmss}{extension}";
        var root = GetWritableWebRoot();
        var folder = Path.Combine(root, "uploads", "avatars");
        Directory.CreateDirectory(folder);

        var path = Path.Combine(folder, fileName);
        await using (var stream = System.IO.File.Create(path))
            await file.CopyToAsync(stream);

        user.AvatarUrl = $"/uploads/avatars/{fileName}";
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = user.Username;
        await db.SaveChangesAsync();

        return Ok(ToProfileResponse(user));
    }

    // ── Helpers ────────────────────────────────────────────────────────────────

    private async Task<Domain.Entities.User?> GetAppDbUserAsync()
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var id)) return null;
        return await db.Users.Include(x => x.Role).FirstOrDefaultAsync(x => x.Id == id);
    }

    private static object ToProfileResponse(Domain.Entities.User user)
        => new
        {
            user.Id,
            user.FullName,
            user.Email,
            user.Phone,
            user.AvatarUrl,
            role     = user.Role.Name,
            isLegacy = false,
        };

    private static string ComputeHash(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLower();
    }

    private static string GetImageExtension(string contentType, string fileName)
    {
        var extension = contentType.ToLowerInvariant() switch
        {
            "image/jpeg" => ".jpg",
            "image/png" => ".png",
            "image/gif" => ".gif",
            "image/webp" => ".webp",
            "image/bmp" => ".bmp",
            "image/svg+xml" => ".svg",
            _ => Path.GetExtension(fileName).ToLowerInvariant()
        };

        return string.IsNullOrWhiteSpace(extension) ? ".jpg" : extension;
    }

    private string GetWritableWebRoot()
    {
        var projectRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", ".."));
        var projectFile = Path.Combine(projectRoot, "BizManager.API.csproj");
        if (System.IO.File.Exists(projectFile))
        {
            return Path.Combine(projectRoot, "wwwroot");
        }

        return env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
    }
}

public record UpdateProfileRequest(string FullName, string? Phone);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
