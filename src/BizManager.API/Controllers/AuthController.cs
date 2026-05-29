using System.Security.Cryptography;
using System.Text;
using BizManager.API.Authentication;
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
    IWebHostEnvironment environment,
    LoginAttemptTracker loginAttemptTracker,
    ILogger<AuthController> logger) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            return Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không đúng." });

        var username = req.Username.Trim();
        var remoteIp = HttpContext.Connection.RemoteIpAddress?.ToString();
        if (loginAttemptTracker.IsLocked(username, remoteIp, out var retryAfter))
            return StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.", retryAfterSeconds = (int)Math.Ceiling(retryAfter.TotalSeconds) });

        logger.LogInformation("Login attempt for username {Username} from {RemoteIp}",
            username, remoteIp);

        if (HardcodedAdminAccount.IsEnabled(configuration, environment) &&
            HardcodedAdminAccount.Matches(username, req.Password))
        {
            var adminUser = new User
            {
                Id = HardcodedAdminAccount.Id,
                Username = HardcodedAdminAccount.Username,
                FullName = HardcodedAdminAccount.FullName,
                Email = HardcodedAdminAccount.Email,
                PasswordHash = string.Empty,
                Status = UserStatus.Active,
                CreatedBy = "Hardcoded",
                Role = new Role { Name = HardcodedAdminAccount.Role }
            };

            var accessToken = jwtService.GenerateAccessToken(adminUser);
            var refreshToken = jwtService.GenerateRefreshToken();
            loginAttemptTracker.RecordSuccess(username, remoteIp);
            return Ok(new
            {
                accessToken,
                refreshToken,
                user = new
                {
                    id = HardcodedAdminAccount.Id,
                    fullName = HardcodedAdminAccount.FullName,
                    email = HardcodedAdminAccount.Email,
                    phone = (string?)null,
                    avatarUrl = (string?)null,
                    role = HardcodedAdminAccount.Role,
                    customerId = (long?)null
                }
            });
        }

        var hash = ComputeHash(req.Password);
        var legacyUser = await legacyDb.TUsers
            .AsNoTracking()
            .FirstOrDefaultAsync(u =>
                u.USER_NAME == username &&
                u.USER_HASH == hash &&
                (u.DELETED == null || u.DELETED == false));

        if (legacyUser != null)
        {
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
            loginAttemptTracker.RecordSuccess(username, remoteIp);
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
                    customerId = (long?)null
                }
            });
        }

        // Kiểm tra tài khoản khách hàng portal
        var customer = await legacyDb.TCustomers
            .AsNoTracking()
            .FirstOrDefaultAsync(c =>
                c.Login_UserName == username &&
                c.Login_Password == req.Password &&
                c.Login_UserName != null && c.Login_UserName != "");

        if (customer != null)
        {
            logger.LogInformation("Portal login succeeded for customer {CustomerId} ({Username})", customer.CustomerID, username);
            var portalUser = new User
            {
                Id = CreatePortalUserId(customer.CustomerID),
                Username = username,
                FullName = customer.ContactName ?? customer.CustomerName,
                Email = customer.Email ?? string.Empty,
                PasswordHash = string.Empty,
                Status = UserStatus.Active,
                CreatedBy = "portal",
                Role = new Role { Name = "Customer" }
            };
            var accessToken = jwtService.GenerateAccessToken(portalUser);
            var refreshToken = jwtService.GenerateRefreshToken();
            loginAttemptTracker.RecordSuccess(username, remoteIp);
            return Ok(new
            {
                accessToken,
                refreshToken,
                user = new
                {
                    id = customer.CustomerID,
                    fullName = portalUser.FullName,
                    email = customer.Email,
                    phone = customer.ContactPhone ?? customer.Phone,
                    avatarUrl = (string?)null,
                    role = "Customer",
                    customerId = customer.CustomerID
                }
            });
        }

        logger.LogWarning("Login failed for username {Username} from {RemoteIp}", username, remoteIp);
        loginAttemptTracker.RecordFailure(username, remoteIp);
        return Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không đúng." });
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

    private static Guid CreatePortalUserId(long customerId)
    {
        var bytes = new byte[16];
        BitConverter.GetBytes(customerId).CopyTo(bytes, 0);
        bytes[15] = 0x7f;
        return new Guid(bytes);
    }
}

public record LoginRequest(string Username, string Password);
public record RefreshRequest(string RefreshToken);
