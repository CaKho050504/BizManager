using BizManager.Application.Common.Interfaces;
using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(
    AppDbContext db,
    IJwtService jwtService,
    IConfiguration configuration,
    IHttpClientFactory httpClientFactory,
    ILogger<AuthController> logger) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        logger.LogInformation("Login attempt for username or email {Username} from {RemoteIp}",
            req.Username, HttpContext.Connection.RemoteIpAddress);

        var hash = ComputeHash(req.Password);
        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u => (u.Username == req.Username || u.Email == req.Username) && u.PasswordHash == hash);

        if (user == null)
        {
            logger.LogWarning("Login failed for username or email {Username} from {RemoteIp}",
                req.Username, HttpContext.Connection.RemoteIpAddress);
            return Unauthorized(new { message = "Email hoặc mật khẩu không đúng" });
        }

        logger.LogInformation("Login succeeded for user {UserId} ({Username})", user.Id, user.Username);

        var accessToken = jwtService.GenerateAccessToken(user);
        var refreshToken = jwtService.GenerateRefreshToken();

        db.RefreshTokens.Add(new Domain.Entities.RefreshToken
        {
            Token = refreshToken,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            UserId = user.Id,
            CreatedBy = user.Username
        });
        await db.SaveChangesAsync();

        return Ok(new { accessToken, refreshToken, user = new { user.Id, user.FullName, user.Email, user.Phone, user.AvatarUrl, role = user.Role.Name, customerId = user.CustomerId } });
    }

    [HttpGet("google/login")]
    public IActionResult GoogleLogin()
    {
        var clientId = configuration["Authentication:Google:ClientId"];
        var redirectUri = configuration["Authentication:Google:RedirectUri"];

        if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(redirectUri))
        {
            return BadRequest(new { message = "Google login chưa được cấu hình" });
        }

        var query = new Dictionary<string, string?>
        {
            ["client_id"] = clientId,
            ["redirect_uri"] = redirectUri,
            ["response_type"] = "code",
            ["scope"] = "openid email profile",
            ["access_type"] = "online",
            ["prompt"] = "select_account"
        };

        var url = "https://accounts.google.com/o/oauth2/v2/auth?" + BuildQueryString(query);
        return Redirect(url);
    }

    [HttpGet("google/callback")]
    public async Task<IActionResult> GoogleCallback([FromQuery] string? code, [FromQuery] string? error)
    {
        var frontendCallbackUrl = configuration["Authentication:Google:FrontendCallbackUrl"] ?? "http://localhost:5173/auth/google/callback";

        if (!string.IsNullOrWhiteSpace(error))
        {
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString(error)}");
        }

        if (string.IsNullOrWhiteSpace(code))
        {
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("missing_code")}");
        }

        var clientId = configuration["Authentication:Google:ClientId"];
        var clientSecret = configuration["Authentication:Google:ClientSecret"];
        var redirectUri = configuration["Authentication:Google:RedirectUri"];

        if (string.IsNullOrWhiteSpace(clientId) ||
            string.IsNullOrWhiteSpace(clientSecret) ||
            string.IsNullOrWhiteSpace(redirectUri))
        {
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("google_not_configured")}");
        }

        var http = httpClientFactory.CreateClient();
        using var tokenResponse = await http.PostAsync(
            "https://oauth2.googleapis.com/token",
            new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["code"] = code,
                ["client_id"] = clientId,
                ["client_secret"] = clientSecret,
                ["redirect_uri"] = redirectUri,
                ["grant_type"] = "authorization_code"
            }));

        if (!tokenResponse.IsSuccessStatusCode)
        {
            logger.LogWarning("Google token exchange failed with status {StatusCode}", tokenResponse.StatusCode);
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("token_exchange_failed")}");
        }

        await using var tokenStream = await tokenResponse.Content.ReadAsStreamAsync();
        var token = await JsonSerializer.DeserializeAsync<GoogleTokenResponse>(tokenStream, JsonOptions);

        if (string.IsNullOrWhiteSpace(token?.AccessToken))
        {
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("missing_access_token")}");
        }

        using var userInfoRequest = new HttpRequestMessage(HttpMethod.Get, "https://www.googleapis.com/oauth2/v3/userinfo");
        userInfoRequest.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token.AccessToken);

        using var userInfoResponse = await http.SendAsync(userInfoRequest);
        if (!userInfoResponse.IsSuccessStatusCode)
        {
            logger.LogWarning("Google userinfo failed with status {StatusCode}", userInfoResponse.StatusCode);
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("userinfo_failed")}");
        }

        await using var userInfoStream = await userInfoResponse.Content.ReadAsStreamAsync();
        var googleUser = await JsonSerializer.DeserializeAsync<GoogleUserInfo>(userInfoStream, JsonOptions);

        if (googleUser is null || string.IsNullOrWhiteSpace(googleUser.Email) || googleUser.EmailVerified != true)
        {
            return Redirect($"{frontendCallbackUrl}?error={Uri.EscapeDataString("email_not_verified")}");
        }

        var user = await db.Users
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u => u.Email == googleUser.Email);

        if (user is null)
        {
            var staffRole = await db.Roles.FirstAsync(r => r.Name == "Staff");
            user = new User
            {
                Username = googleUser.Email,
                PasswordHash = string.Empty,
                Email = googleUser.Email,
                FullName = string.IsNullOrWhiteSpace(googleUser.Name) ? googleUser.Email : googleUser.Name,
                AvatarUrl = googleUser.Picture,
                Status = UserStatus.Active,
                RoleId = staffRole.Id,
                Role = staffRole,
                CreatedBy = "google"
            };
            db.Users.Add(user);
        }
        else
        {
            user.FullName = string.IsNullOrWhiteSpace(googleUser.Name) ? user.FullName : googleUser.Name;
            user.AvatarUrl = googleUser.Picture ?? user.AvatarUrl;
            user.LastLoginAt = DateTime.UtcNow;
            user.ModifiedAt = DateTime.UtcNow;
            user.ModifiedBy = "google";
        }

        var refreshToken = jwtService.GenerateRefreshToken();
        db.RefreshTokens.Add(new RefreshToken
        {
            Token = refreshToken,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            User = user,
            CreatedBy = "google"
        });

        await db.SaveChangesAsync();

        var accessToken = jwtService.GenerateAccessToken(user);
        var userPayload = new { user.Id, user.FullName, user.Email, user.Phone, user.AvatarUrl, role = user.Role.Name, customerId = user.CustomerId };
        var encodedUser = Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(userPayload, JsonOptions));

        return Redirect(
            $"{frontendCallbackUrl}?accessToken={Uri.EscapeDataString(accessToken)}" +
            $"&refreshToken={Uri.EscapeDataString(refreshToken)}" +
            $"&user={Uri.EscapeDataString(encodedUser)}");
    }

    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh([FromBody] RefreshRequest req)
    {
        var token = await db.RefreshTokens
            .Include(t => t.User).ThenInclude(u => u.Role)
            .FirstOrDefaultAsync(t => t.Token == req.RefreshToken && !t.IsRevoked && t.ExpiresAt > DateTime.UtcNow);

        if (token == null)
        {
            logger.LogWarning("Refresh token rejected from {RemoteIp}", HttpContext.Connection.RemoteIpAddress);
            return Unauthorized(new { message = "Refresh token không hợp lệ" });
        }

        token.IsRevoked = true;
        var newRefresh = jwtService.GenerateRefreshToken();
        db.RefreshTokens.Add(new Domain.Entities.RefreshToken
        {
            Token = newRefresh,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            UserId = token.UserId,
            CreatedBy = token.User.Username
        });
        await db.SaveChangesAsync();

        return Ok(new { accessToken = jwtService.GenerateAccessToken(token.User), refreshToken = newRefresh });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout([FromBody] RefreshRequest req)
    {
        var token = await db.RefreshTokens.FirstOrDefaultAsync(t => t.Token == req.RefreshToken);
        if (token != null)
        {
            token.IsRevoked = true;
            await db.SaveChangesAsync();
        }
        return NoContent();
    }

    private static string ComputeHash(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLower();
    }

    private static string BuildQueryString(Dictionary<string, string?> query)
    {
        return string.Join("&", query
            .Where(x => !string.IsNullOrWhiteSpace(x.Value))
            .Select(x => $"{Uri.EscapeDataString(x.Key)}={Uri.EscapeDataString(x.Value!)}"));
    }

    private static string Base64UrlEncode(byte[] bytes)
    {
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
}

public record LoginRequest(string Username, string Password);
public record RefreshRequest(string RefreshToken);

public sealed record GoogleTokenResponse(
    [property: JsonPropertyName("access_token")] string AccessToken,
    [property: JsonPropertyName("id_token")] string? IdToken,
    [property: JsonPropertyName("token_type")] string TokenType,
    [property: JsonPropertyName("expires_in")] int ExpiresIn);

public sealed record GoogleUserInfo(
    [property: JsonPropertyName("sub")] string Sub,
    [property: JsonPropertyName("email")] string Email,
    [property: JsonPropertyName("email_verified")] bool? EmailVerified,
    [property: JsonPropertyName("name")] string? Name,
    [property: JsonPropertyName("picture")] string? Picture);
