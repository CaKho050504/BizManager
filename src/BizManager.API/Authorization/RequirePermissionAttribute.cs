using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace BizManager.API.Authorization;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequirePermissionAttribute(string actionCode) : Attribute, IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var user = context.HttpContext.User;
        if (user.Identity?.IsAuthenticated != true)
        {
            context.Result = new ChallengeResult();
            return;
        }

        var role = user.FindFirstValue("role")
                   ?? user.FindFirstValue(ClaimTypes.Role)
                   ?? string.Empty;
        var allowed = role.Equals("Admin", StringComparison.OrdinalIgnoreCase)
            || !actionCode.StartsWith("admin.", StringComparison.OrdinalIgnoreCase);

        if (!allowed)
        {
            context.Result = new ForbidResult();
        }

        await Task.CompletedTask;
    }
}
