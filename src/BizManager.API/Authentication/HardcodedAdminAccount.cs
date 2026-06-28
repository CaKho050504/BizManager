using System.Security.Cryptography;
using System.Text;

namespace BizManager.API.Authentication;

public static class HardcodedAdminAccount
{
    private const string UsernameVariable = "BIZMANAGER_ADMIN_USERNAME";
    private const string PasswordVariable = "BIZMANAGER_ADMIN_PASSWORD";
    private const string FullNameVariable = "BIZMANAGER_ADMIN_FULL_NAME";
    private const string EmailVariable = "BIZMANAGER_ADMIN_EMAIL";

    public static readonly Guid Id = new("00000000-0000-0000-0000-000000000001");

    public static string Username => GetEnvironmentValue(UsernameVariable) ?? "admin";
    public static string FullName => GetEnvironmentValue(FullNameVariable) ?? "System Administrator";
    public static string Email => GetEnvironmentValue(EmailVariable) ?? string.Empty;
    public static string Role => "Admin";

    public static bool IsEnabled(IConfiguration configuration, IWebHostEnvironment environment)
        => environment.IsDevelopment()
           && configuration.GetValue<bool>("Authentication:HardcodedAdmin:Enabled")
           && HasConfiguredCredentials();

    public static bool Matches(string username, string password)
    {
        var configuredUsername = GetEnvironmentValue(UsernameVariable);
        var configuredPassword = GetEnvironmentValue(PasswordVariable);
        return configuredUsername is not null
               && configuredPassword is not null
               && FixedTimeEquals(configuredUsername, username)
               && FixedTimeEquals(configuredPassword, password);
    }

    public static bool IsHardcodedUser(Guid userId, string? username)
        => HasConfiguredCredentials()
           && userId == Id
           && string.Equals(username, Username, StringComparison.Ordinal);

    private static bool HasConfiguredCredentials()
        => GetEnvironmentValue(UsernameVariable) is not null
           && GetEnvironmentValue(PasswordVariable) is not null;

    private static string? GetEnvironmentValue(string name)
    {
        var value = Environment.GetEnvironmentVariable(name);
        return string.IsNullOrWhiteSpace(value) ? null : value;
    }

    private static bool FixedTimeEquals(string expected, string actual)
    {
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var actualBytes = Encoding.UTF8.GetBytes(actual);
        return CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
    }
}
