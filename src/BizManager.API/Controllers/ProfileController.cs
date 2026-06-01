using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BizManager.API.Authentication;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ProfileController(LegacyDbContext legacy) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetProfile()
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid)) return Unauthorized();

        if (HardcodedAdminAccount.IsHardcodedUser(guid, User.Identity?.Name))
        {
            return Ok(new
            {
                Id = HardcodedAdminAccount.Id,
                FullName = HardcodedAdminAccount.FullName,
                Email = HardcodedAdminAccount.Email,
                Phone = (string?)null,
                AvatarUrl = (string?)null,
                role = HardcodedAdminAccount.Role,
                isLegacy = false,
            });
        }

        var bytes = guid.ToByteArray();
        if (bytes[15] == 0x7f)
        {
            var customerId = BitConverter.ToInt64(bytes, 0);
            var customer = await legacy.TCustomers.AsNoTracking()
                .FirstOrDefaultAsync(c => c.CustomerID == customerId);
            if (customer is null) return Unauthorized();

            return Ok(new
            {
                Id = guid,
                FullName = customer.CustomerName,
                Email = customer.Email,
                Phone = customer.Phone,
                AvatarUrl = (string?)null,
                role = "Customer",
                isLegacy = true,
            });
        }

        var legacyId = BitConverter.ToInt32(bytes, 0);
        var user = await legacy.TUsers.AsNoTracking().FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return Unauthorized();

        var fullName = $"{user.FIRST_NAME} {user.LAST_NAME}".Trim();
        return Ok(new
        {
            Id = guid,
            FullName = string.IsNullOrWhiteSpace(fullName) ? user.USER_NAME : fullName,
            Email = (string?)null,
            Phone = (string?)null,
            AvatarUrl = (string?)null,
            role = user.IS_ADMIN == true ? "Admin" : "Staff",
            isLegacy = true,
        });
    }

    [HttpPut]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid)) return Unauthorized();

        if (HardcodedAdminAccount.IsHardcodedUser(guid, User.Identity?.Name))
            return BadRequest(new { message = "Tai khoan admin mac dinh khong luu trong database nen khong the cap nhat profile." });

        var bytes = guid.ToByteArray();
        if (bytes[15] == 0x7f)
        {
            var customerId = BitConverter.ToInt64(bytes, 0);
            var customer = await legacy.TCustomers.FirstOrDefaultAsync(c => c.CustomerID == customerId);
            if (customer is null) return NotFound();

            customer.CustomerName = req.FullName.Trim();
            if (!string.IsNullOrWhiteSpace(req.Phone))
                customer.Phone = req.Phone.Trim();
            await legacy.SaveChangesAsync();

            return Ok(new
            {
                Id = guid,
                FullName = customer.CustomerName,
                Email = customer.Email,
                Phone = customer.Phone,
                AvatarUrl = (string?)null,
                role = "Customer",
                isLegacy = true,
            });
        }

        var legacyId = BitConverter.ToInt32(bytes, 0);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return NotFound();

        var (firstName, lastName) = SplitName(req.FullName.Trim());
        user.FIRST_NAME = firstName;
        user.LAST_NAME = lastName;
        await legacy.SaveChangesAsync();

        var fullName = $"{user.FIRST_NAME} {user.LAST_NAME}".Trim();
        return Ok(new
        {
            Id = guid,
            FullName = string.IsNullOrWhiteSpace(fullName) ? user.USER_NAME : fullName,
            Email = (string?)null,
            Phone = (string?)null,
            AvatarUrl = (string?)null,
            role = user.IS_ADMIN == true ? "Admin" : "Staff",
            isLegacy = true,
        });
    }

    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idValue, out var guid)) return Unauthorized();

        if (HardcodedAdminAccount.IsHardcodedUser(guid, User.Identity?.Name))
            return BadRequest(new { message = "Tai khoan admin mac dinh duoc cau hinh trong code. Hay doi mat khau trong source code neu can." });

        var bytes = guid.ToByteArray();
        if (bytes[15] == 0x7f)
            return BadRequest(new { message = "Tai khoan portal khong ho tro doi mat khau tai day." });

        var legacyId = BitConverter.ToInt32(bytes, 0);
        var user = await legacy.TUsers.FirstOrDefaultAsync(u => u.ID == legacyId);
        if (user is null) return Unauthorized();

        if (user.USER_HASH != ComputeHash(req.CurrentPassword))
            return BadRequest(new { message = "Mat khau cu khong dung" });

        user.USER_HASH = ComputeHash(req.NewPassword);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("avatar")]
    public IActionResult UploadAvatar()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean.USERS khong co cot AvatarUrl." });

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

    private static string ComputeHash(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}

public record UpdateProfileRequest(string FullName, string? Phone);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
