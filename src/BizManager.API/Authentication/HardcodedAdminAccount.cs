namespace BizManager.API.Authentication;

public static class HardcodedAdminAccount
{
    public static readonly Guid Id = Guid.Parse("11111111-1111-1111-1111-111111111111");

    public const string Username = "superadmin";
    public const string Password = "Admin@123456";
    public const string FullName = "Super Admin";
    public const string Email = "superadmin@local";
    public const string Role = "Admin";

    public static bool IsEnabled(IConfiguration config, IWebHostEnvironment env) =>
        config.GetValue("Security:HardcodedAdmin:Enabled", env.IsDevelopment());

    public static bool Matches(string username, string password) =>
        username.Equals(Username, StringComparison.OrdinalIgnoreCase) &&
        password == Password;

    public static bool IsHardcodedUser(Guid id, string? username) =>
        id == Id &&
        username != null &&
        username.Equals(Username, StringComparison.OrdinalIgnoreCase);
}
