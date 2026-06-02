using System.Security.Claims;
using BizManager.API.Authentication;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Middleware;

public sealed class ActiveUserMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, LegacyDbContext legacy)
    {
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var idValue = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
            var username = context.User.FindFirstValue(ClaimTypes.Name);
            if (!Guid.TryParse(idValue, out var userId) ||
                string.IsNullOrWhiteSpace(username) ||
                !await IsActiveUserAsync(userId, username, legacy))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(new { message = "Phiên đăng nhập không còn hợp lệ." });
                return;
            }
        }

        await next(context);
    }

    private static async Task<bool> IsActiveUserAsync(Guid userId, string username, LegacyDbContext legacy)
    {
        var bytes = userId.ToByteArray();

        if (HardcodedAdminAccount.IsHardcodedUser(userId, username))
            return true;

        if (bytes[15] == 0x7f)
        {
            var customerId = BitConverter.ToInt64(bytes, 0);
            return await legacy.TCustomers.AsNoTracking()
                .AnyAsync(c =>
                    c.CustomerID == customerId &&
                    c.Login_UserName == username);
        }

        var legacyUserId = BitConverter.ToInt32(bytes, 0);
        return await legacy.TUsers.AsNoTracking()
            .AnyAsync(u =>
                u.ID == legacyUserId &&
                u.USER_NAME == username &&
                (u.DELETED == null || u.DELETED == false));
    }
}
