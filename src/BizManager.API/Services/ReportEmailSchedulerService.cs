using System.Text.Json;
using BizManager.API.Controllers;
using BizManager.Application.Common.Interfaces;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Services;

public class ReportEmailSchedulerService(IServiceProvider services, ILogger<ReportEmailSchedulerService> logger) : BackgroundService
{
    private const string ScheduleKey = "Reports.EmailSchedule";
    private const string LastSentKey = "Reports.EmailSchedule.LastSent";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await SendDueReportAsync(stoppingToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Scheduled report email failed");
            }

            await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
        }
    }

    private async Task SendDueReportAsync(CancellationToken ct)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var legacyDb = scope.ServiceProvider.GetRequiredService<BizManager.Infrastructure.Data.Legacy.LegacyDbContext>();
        var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

        var scheduleSetting = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == ScheduleKey, ct);
        if (scheduleSetting == null || string.IsNullOrWhiteSpace(scheduleSetting.Value))
            return;

        var schedule = JsonSerializer.Deserialize<ReportEmailScheduleState>(
            scheduleSetting.Value,
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

        if (schedule?.Enabled != true || schedule.Emails.Length == 0)
            return;

        var now = DateTime.Now;
        if (!TimeOnly.TryParse(schedule.SendTime, out var sendAt))
            sendAt = new TimeOnly(8, 0);

        if (now.Hour != sendAt.Hour || now.Minute != sendAt.Minute)
            return;

        var todayKey = $"{schedule.Frequency}:{now:yyyyMMddHHmm}";
        var lastSent = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == LastSentKey, ct);
        if (lastSent?.Value == todayKey)
            return;

        if (!IsDue(schedule, now))
            return;

        var reportDate = GetReportDate(schedule.Frequency, now);
        var dto = new SendReportEmailDto
        {
            Emails = schedule.Emails,
            Year = reportDate.Year,
            Month = reportDate.Month,
            Day = reportDate.Day,
            PeriodType = FrequencyToPeriod(schedule.Frequency),
            Sections = schedule.Sections,
            IncludePdf = schedule.IncludePdf,
        };

        var controller = new ReportController(db, legacyDb, emailService);
        var result = await controller.SendReportEmail(dto);
        if (result is ObjectResult { StatusCode: >= 400 } objectResult)
        {
            logger.LogWarning("Scheduled report email returned {StatusCode}: {Value}", objectResult.StatusCode, objectResult.Value);
            return;
        }

        if (lastSent == null)
        {
            db.SystemSettings.Add(new BizManager.Domain.Entities.SystemSetting
            {
                Key = LastSentKey,
                Value = todayKey,
                Group = "Reports",
                Description = "Lần gửi báo cáo tự động gần nhất",
                CreatedBy = "scheduler",
            });
        }
        else
        {
            lastSent.Value = todayKey;
            lastSent.ModifiedAt = DateTime.UtcNow;
            lastSent.ModifiedBy = "scheduler";
        }

        await db.SaveChangesAsync(ct);
        logger.LogInformation("Scheduled report email sent to {Emails}", string.Join(", ", schedule.Emails));
    }

    private static bool IsDue(ReportEmailScheduleState schedule, DateTime now)
    {
        var frequency = schedule.Frequency?.ToLowerInvariant() ?? "monthly";
        return frequency switch
        {
            "daily" => true,
            "yearly" => now.Month == Math.Clamp(schedule.Month ?? 1, 1, 12)
                && now.Day == Math.Clamp(schedule.DayOfMonth ?? 1, 1, DateTime.DaysInMonth(now.Year, now.Month)),
            _ => now.Day == Math.Clamp(schedule.DayOfMonth ?? 1, 1, DateTime.DaysInMonth(now.Year, now.Month)),
        };
    }

    private static DateTime GetReportDate(string? frequency, DateTime now)
    {
        return (frequency ?? "monthly").ToLowerInvariant() switch
        {
            "daily" => now.Date.AddDays(-1),
            "yearly" => new DateTime(now.Year - 1, 1, 1),
            _ => new DateTime(now.Year, now.Month, 1).AddMonths(-1),
        };
    }

    private static string FrequencyToPeriod(string? frequency)
    {
        return (frequency ?? "monthly").ToLowerInvariant() switch
        {
            "daily" => "day",
            "yearly" => "year",
            _ => "month",
        };
    }

    private sealed class ReportEmailScheduleState
    {
        public bool Enabled { get; set; }
        public string[] Emails { get; set; } = [];
        public string? Frequency { get; set; }
        public string? SendTime { get; set; }
        public int? DayOfMonth { get; set; }
        public int? Month { get; set; }
        public string[] Sections { get; set; } = ["overview", "customers", "contracts", "seo"];
        public bool IncludePdf { get; set; }
    }
}
