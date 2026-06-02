using System.Security.Cryptography;
using System.Text;
using BizManager.Application.Common.Interfaces;
using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(
    LegacyDbContext legacyDb,
    IJwtService jwtService,
    IConfiguration configuration,
    ILogger<AuthController> logger) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        var username = req.Username.Trim();
        logger.LogInformation("Login attempt for username {Username} from {RemoteIp}",
            username, HttpContext.Connection.RemoteIpAddress);

        // ── Hardcoded admin bypass ────────────────────────────────────────────
        var hardcodedEnabled = configuration.GetValue<bool>("Security:HardcodedAdmin:Enabled");
        if (hardcodedEnabled)
        {
            var hardcodedUser = configuration["Security:HardcodedAdmin:Username"] ?? "admin";
            var hardcodedPass = configuration["Security:HardcodedAdmin:Password"] ?? "Admin@2025!";
            if (string.Equals(username, hardcodedUser, StringComparison.OrdinalIgnoreCase)
                && req.Password == hardcodedPass)
            {
                logger.LogInformation("Hardcoded admin login succeeded for {Username}", username);
                var adminUser = new User
                {
                    Id = Guid.Parse("00000000-0000-0000-0000-000000000001"),
                    Username = hardcodedUser,
                    FullName = "Administrator",
                    Email = string.Empty,
                    PasswordHash = string.Empty,
                    Status = UserStatus.Active,
                    CreatedBy = "system",
                    Role = new Role { Name = "Admin" }
                };
                var adminAccess  = jwtService.GenerateAccessToken(adminUser);
                var adminRefresh = jwtService.GenerateRefreshToken();
                return Ok(new
                {
                    accessToken  = adminAccess,
                    refreshToken = adminRefresh,
                    user = new
                    {
                        id       = 0,
                        fullName = "Administrator",
                        email    = (string?)null,
                        phone    = (string?)null,
                        avatarUrl = (string?)null,
                        role     = "Admin",
                        customerId = (Guid?)null
                    }
                });
            }
        }
        // ─────────────────────────────────────────────────────────────────────

        var hash = ComputeHash(req.Password);
        var legacyUser = await legacyDb.TUsers
            .AsNoTracking()
            .FirstOrDefaultAsync(u =>
                u.USER_NAME == username &&
                u.USER_HASH == hash &&
                (u.DELETED == null || u.DELETED == false));

        if (legacyUser == null)
        {
            logger.LogWarning("Login failed for username {Username} from {RemoteIp}",
                username, HttpContext.Connection.RemoteIpAddress);
            return Unauthorized(new { message = "Username or password is incorrect." });
        }

        logger.LogInformation("Login succeeded for user {UserId} ({Username})", legacyUser.ID, legacyUser.USER_NAME);

        var fullName = $"{legacyUser.FIRST_NAME} {legacyUser.LAST_NAME}".Trim();
        var role = legacyUser.IS_ADMIN == true ? "Admin" : "Staff";
        var tempUser = new User
        {
            Id = CreateStableUserId(legacyUser.ID),
            Username = legacyUser.USER_NAME ?? string.Empty,
            FullName = string.IsNullOrWhiteSpace(fullName) ? legacyUser.USER_NAME ?? "User" : fullName,
            Email = string.Empty,
            PasswordHash = string.Empty,
            Status = UserStatus.Active,
            CreatedBy = "AppClean",
            Role = new Role { Name = role }
        };

        var accessToken = jwtService.GenerateAccessToken(tempUser);
        var refreshToken = jwtService.GenerateRefreshToken();

        return Ok(new
        {
            accessToken,
            refreshToken,
            user = new
            {
                id = legacyUser.ID,
                fullName = tempUser.FullName,
                email = (string?)null,
                phone = (string?)null,
                avatarUrl = (string?)null,
                role,
                customerId = (Guid?)null
            }
        });
    }

    [HttpGet("google/login")]
    public IActionResult GoogleLogin()
    {
        return BadRequest(new { message = "Google login is disabled because authentication now uses AppClean.USERS." });
    }

    [HttpGet("google/callback")]
    public IActionResult GoogleCallback([FromQuery] string? code, [FromQuery] string? error)
    {
        var frontendCallbackUrl = configuration["Authentication:Google:FrontendCallbackUrl"] ??
                                  "http://localhost:5173/auth/google/callback";
        return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("google_disabled_appclean_users")}");
    }

    [HttpPost("refresh")]
    public IActionResult Refresh([FromBody] RefreshRequest req)
    {
        logger.LogWarning("Refresh token rejected because AppClean.USERS auth does not persist refresh tokens.");
        return Unauthorized(new { message = "Refresh token is disabled because authentication now uses AppClean.USERS." });
    }

    [HttpPost("logout")]
    public IActionResult Logout([FromBody] RefreshRequest req)
    {
        return NoContent();
    }

    private static string ComputeHash(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static Guid CreateStableUserId(int legacyUserId)
    {
        var bytes = new byte[16];
        BitConverter.GetBytes(legacyUserId).CopyTo(bytes, 0);
        return new Guid(bytes);
    }
}

public record LoginRequest(string Username, string Password);
public record RefreshRequest(string RefreshToken);
