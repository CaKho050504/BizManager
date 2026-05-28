namespace BizManager.Domain.Authorization;

public static class PermissionCatalog
{
    public static readonly PermissionModule[] Modules =
    [
        new("dashboard", "Tong quan", ["view"]),
        new("customer", "Khach hang", ["view", "create", "edit", "delete", "export"]),
        new("contract", "Hop dong", ["view", "create", "edit", "delete", "export"]),
        new("seo.keyword", "SEO - Tu khoa", ["view", "create", "edit", "delete", "export"]),
        new("seo.article", "SEO - Bai viet", ["view", "create", "edit", "delete", "export", "generate"]),
        new("territory", "Khu vuc", ["view", "create", "edit", "delete", "export"]),
        new("report", "Bao cao", ["view", "export", "send"]),
        new("admin.user", "Quan tri - User", ["view", "create", "edit", "delete", "export"]),
        new("admin.role", "Quan tri - Role/Permission", ["view", "create", "edit", "delete", "export"]),
        new("admin.setting", "Quan tri - Cau hinh", ["view", "edit"]),
        new("audit", "Nhat ky he thong", ["view", "export"]),
    ];

    public static readonly Dictionary<string, string> ActionLabels = new()
    {
        ["view"] = "Xem",
        ["create"] = "Them",
        ["edit"] = "Sua",
        ["delete"] = "Xoa",
        ["export"] = "Xuat file",
        ["generate"] = "Sinh AI",
        ["send"] = "Gui",
    };

    public static IReadOnlyList<string> AllActionCodes =>
        Modules.SelectMany(module => module.Actions.Select(action => $"{module.Code}.{action}")).ToList();

    public static bool IsValidActionCode(string actionCode) =>
        AllActionCodes.Contains(actionCode, StringComparer.OrdinalIgnoreCase);
}

public sealed record PermissionModule(string Code, string Name, string[] Actions);
