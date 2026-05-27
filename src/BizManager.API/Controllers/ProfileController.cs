using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ProfileController(AppDbContext db, IWebHostEnvironment env) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetProfile()
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        return Ok(ToProfileResponse(user));
    }

    [HttpPut]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        user.FullName = req.FullName.Trim();
        user.Phone = string.IsNullOrWhiteSpace(req.Phone) ? null : req.Phone.Trim();
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = user.Username;
        await db.SaveChangesAsync();

        return Ok(ToProfileResponse(user));
    }

    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        if (user.PasswordHash != ComputeHash(req.CurrentPassword))
        {
            return BadRequest(new { message = "Mat khau cu khong dung" });
        }

        user.PasswordHash = ComputeHash(req.NewPassword);
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = user.Username;
        await db.SaveChangesAsync();

        return NoContent();
    }

    [HttpPost("avatar")]
    public async Task<IActionResult> UploadAvatar([FromForm] IFormFile file)
    {
        var user = await GetCurrentUserAsync();
        if (user is null) return Unauthorized();

        if (file.Length == 0) return BadRequest(new { message = "File khong hop le" });
        if (!file.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Chi chap nhan file anh" });
        }

        var extension = GetImageExtension(file.ContentType, file.FileName);
        var fileName = $"{user.Id:N}-{DateTime.UtcNow:yyyyMMddHHmmss}{extension}";
        var root = GetWritableWebRoot();
        var folder = Path.Combine(root, "uploads", "avatars");
        Directory.CreateDirectory(folder);

        var path = Path.Combine(folder, fileName);
        await using (var stream = System.IO.File.Create(path))
        {
            await file.CopyToAsync(stream);
        }

        user.AvatarUrl = $"/uploads/avatars/{fileName}";
        user.ModifiedAt = DateTime.UtcNow;
        user.ModifiedBy = user.Username;
        await db.SaveChangesAsync();

        return Ok(ToProfileResponse(user));
    }

    private async Task<Domain.Entities.User?> GetCurrentUserAsync()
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
            role = user.Role.Name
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
