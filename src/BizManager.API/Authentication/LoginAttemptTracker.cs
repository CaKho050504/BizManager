using System.Collections.Concurrent;

namespace BizManager.API.Authentication;

public sealed class LoginAttemptTracker
{
    private const int MaxFailures = 5;
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan Lockout = TimeSpan.FromMinutes(15);

    private readonly ConcurrentDictionary<string, LoginAttemptState> _attempts = new();

    public bool IsLocked(string username, string? remoteIp, out TimeSpan retryAfter)
    {
        retryAfter = TimeSpan.Zero;
        var key = BuildKey(username, remoteIp);

        if (!_attempts.TryGetValue(key, out var state))
            return false;

        var now = DateTimeOffset.UtcNow;
        if (state.LockedUntil <= now)
            return false;

        retryAfter = state.LockedUntil - now;
        return true;
    }

    public void RecordSuccess(string username, string? remoteIp)
    {
        _attempts.TryRemove(BuildKey(username, remoteIp), out _);
    }

    public void RecordFailure(string username, string? remoteIp)
    {
        var key = BuildKey(username, remoteIp);
        var now = DateTimeOffset.UtcNow;

        _attempts.AddOrUpdate(
            key,
            _ => new LoginAttemptState(1, now, DateTimeOffset.MinValue),
            (_, current) =>
            {
                var failures = current.FirstFailureAt + Window < now ? 1 : current.Failures + 1;
                var firstFailureAt = current.FirstFailureAt + Window < now ? now : current.FirstFailureAt;
                var lockedUntil = failures >= MaxFailures ? now + Lockout : current.LockedUntil;
                return new LoginAttemptState(failures, firstFailureAt, lockedUntil);
            });
    }

    private static string BuildKey(string username, string? remoteIp) =>
        $"{remoteIp ?? "unknown"}:{username.Trim().ToLowerInvariant()}";

    private sealed record LoginAttemptState(int Failures, DateTimeOffset FirstFailureAt, DateTimeOffset LockedUntil);
}
