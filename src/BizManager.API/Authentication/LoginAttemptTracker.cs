using System.Collections.Concurrent;

namespace BizManager.API.Authentication;

public sealed class LoginAttemptTracker
{
    private const int MaximumFailures = 5;
    private static readonly TimeSpan AttemptWindow = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

    private readonly ConcurrentDictionary<string, AttemptState> attempts = new(StringComparer.OrdinalIgnoreCase);

    public bool IsLocked(string username, string? remoteIp, out TimeSpan retryAfter)
    {
        retryAfter = TimeSpan.Zero;
        var key = CreateKey(username, remoteIp);
        if (!attempts.TryGetValue(key, out var state) || state.LockedUntil is null)
            return false;

        var now = DateTimeOffset.UtcNow;
        if (state.LockedUntil <= now)
        {
            attempts.TryRemove(key, out _);
            return false;
        }

        retryAfter = state.LockedUntil.Value - now;
        return true;
    }

    public void RecordFailure(string username, string? remoteIp)
    {
        var key = CreateKey(username, remoteIp);
        var now = DateTimeOffset.UtcNow;
        attempts.AddOrUpdate(
            key,
            _ => CreateFailure(now, 1, now),
            (_, current) =>
            {
                var resetWindow = now - current.FirstAttemptAt > AttemptWindow;
                var count = resetWindow ? 1 : current.FailureCount + 1;
                return CreateFailure(now, count, resetWindow ? now : current.FirstAttemptAt);
            });
    }

    public void RecordSuccess(string username, string? remoteIp)
        => attempts.TryRemove(CreateKey(username, remoteIp), out _);

    private static AttemptState CreateFailure(DateTimeOffset now, int count, DateTimeOffset firstAttemptAt)
        => new(
            count,
            firstAttemptAt,
            count >= MaximumFailures ? now.Add(LockoutDuration) : null);

    private static string CreateKey(string username, string? remoteIp)
        => $"{username.Trim()}|{remoteIp ?? "unknown"}";

    private sealed record AttemptState(
        int FailureCount,
        DateTimeOffset FirstAttemptAt,
        DateTimeOffset? LockedUntil);
}
