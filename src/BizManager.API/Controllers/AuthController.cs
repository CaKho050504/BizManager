using BizManager.Application.Common.Interfaces;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(AppDbContext db, IJwtService jwtService) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        var hash = ComputeHash(req.Password);
        var user = await db.Users
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u => u.Username == req.Username && u.PasswordHash == hash);

        if (user == null)
            return Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không đúng" });

        var accessToken = jwtService.GenerateAccessToken(user);
        var refreshToken = jwtService.GenerateRefreshToken();

        user.RefreshTokens.Add(new Domain.Entities.RefreshToken
        {
            Token = refreshToken,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            UserId = user.Id
        });
        await db.SaveChangesAsync();

        return Ok(new { accessToken, refreshToken, user = new { user.Id, user.FullName, user.Email, role = user.Role.Name } });
    }

    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh([FromBody] RefreshRequest req)
    {
        var token = await db.RefreshTokens
            .Include(t => t.User).ThenInclude(u => u.Role)
            .FirstOrDefaultAsync(t => t.Token == req.RefreshToken && !t.IsRevoked && t.ExpiresAt > DateTime.UtcNow);

        if (token == null)
            return Unauthorized(new { message = "Refresh token không hợp lệ" });

        token.IsRevoked = true;
        var newRefresh = jwtService.GenerateRefreshToken();
        token.User.RefreshTokens.Add(new Domain.Entities.RefreshToken
        {
            Token = newRefresh,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            UserId = token.UserId
        });
        await db.SaveChangesAsync();

        return Ok(new { accessToken = jwtService.GenerateAccessToken(token.User), refreshToken = newRefresh });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout([FromBody] RefreshRequest req)
    {
        var token = await db.RefreshTokens.FirstOrDefaultAsync(t => t.Token == req.RefreshToken);
        if (token != null) { token.IsRevoked = true; await db.SaveChangesAsync(); }
        return NoContent();
    }

    private static string ComputeHash(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLower();
    }
}

public record LoginRequest(string Username, string Password);
public record RefreshRequest(string RefreshToken);
