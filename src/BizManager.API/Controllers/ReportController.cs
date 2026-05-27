using BizManager.Application.Common.Interfaces;
using BizManager.API.Authorization;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize]
[RequirePermission("report.view")]
public class ReportController(AppDbContext db, IEmailService emailService) : ControllerBase
{
    // ── Overview ─────────────────────────────────────────────────────────────

    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        var totalCustomers  = await db.Customers.CountAsync();
        var newCustomers    = await db.Customers.CountAsync(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd);
        var activeCustomers = await db.Customers.CountAsync(c => c.Status == CustomerStatus.Active);

        var totalContracts  = await db.Contracts.CountAsync();
        var activeContracts = await db.Contracts.CountAsync(c => c.Status == ContractStatus.Active);
        var totalContractValue = await db.Contracts
            .Where(c => c.Status == ContractStatus.Active)
            .SumAsync(c => (decimal?)c.Value) ?? 0;

        var yearContractValue = await db.Contracts
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .SumAsync(c => (decimal?)c.Value) ?? 0;

        var totalKeywords  = await db.SeoKeywords.CountAsync();
        var top10Keywords  = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 10);
        var totalArticles  = await db.SeoArticles.CountAsync();
        var publishedArticles = await db.SeoArticles.CountAsync(a => a.Status == ArticleStatus.Published);

        return Ok(new
        {
            year,
            customers = new { total = totalCustomers, newThisYear = newCustomers, active = activeCustomers },
            contracts = new
            {
                total = totalContracts,
                active = activeContracts,
                totalValue = totalContractValue,
                yearValue = yearContractValue,
            },
            seo = new { totalKeywords, top10Keywords, totalArticles, publishedArticles },
        });
    }

    // ── Customers ─────────────────────────────────────────────────────────────

    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // By status
        var byStatus = await db.Customers
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // By source (top 8)
        var bySource = await db.Customers
            .Where(c => c.Source != null)
            .GroupBy(c => c.Source!)
            .Select(g => new { source = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .Take(8)
            .ToListAsync();

        // By industry (top 8)
        var byIndustry = await db.Customers
            .Where(c => c.Industry != null)
            .GroupBy(c => c.Industry!)
            .Select(g => new { industry = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .Take(8)
            .ToListAsync();

        // Monthly new customers (12 months of selected year)
        var monthlyNew = await db.Customers
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .GroupBy(c => c.CreatedAt.Month)
            .Select(g => new { month = g.Key, count = g.Count() })
            .ToListAsync();

        var monthlyNewFull = Enumerable.Range(1, 12).Select(m => new
        {
            month = $"T{m}",
            count = monthlyNew.FirstOrDefault(x => x.month == m)?.count ?? 0,
        });

        // Activity by type
        var byActivity = await db.CustomerActivities
            .GroupBy(a => a.ActivityType)
            .Select(g => new { type = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToListAsync();

        return Ok(new { byStatus, bySource, byIndustry, monthlyNew = monthlyNewFull, byActivity });
    }

    // ── Contracts ─────────────────────────────────────────────────────────────

    [HttpGet("contracts")]
    public async Task<IActionResult> GetContracts([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // By status
        var byStatus = await db.Contracts
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        // Monthly value (12 months of selected year)
        var monthlyRaw = await db.Contracts
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .GroupBy(c => c.CreatedAt.Month)
            .Select(g => new { month = g.Key, count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        var monthly = Enumerable.Range(1, 12).Select(m =>
        {
            var found = monthlyRaw.FirstOrDefault(x => x.month == m);
            return new { month = $"T{m}", count = found?.count ?? 0, value = found?.value ?? 0 };
        });

        // Top 10 customers by contract value
        var topCustomers = await db.Contracts
            .Include(c => c.Customer)
            .GroupBy(c => new { c.CustomerId, c.Customer.Name })
            .Select(g => new
            {
                customerId = g.Key.CustomerId,
                customerName = g.Key.Name,
                contractCount = g.Count(),
                totalValue = g.Sum(c => c.Value),
            })
            .OrderByDescending(x => x.totalValue)
            .Take(10)
            .ToListAsync();

        // By contract type
        var byType = await db.Contracts
            .Include(c => c.ContractType)
            .GroupBy(c => c.ContractType.Name)
            .Select(g => new { type = g.Key, count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        return Ok(new { byStatus, monthly, topCustomers, byType });
    }

    // ── SEO ───────────────────────────────────────────────────────────────────

    [HttpGet("seo")]
    public async Task<IActionResult> GetSeo([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // Keyword ranking tiers (current)
        var keywordTiers = new[]
        {
            new { tier = "Top 3",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 3) },
            new { tier = "4–10",    count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 4  && k.CurrentRanking <= 10) },
            new { tier = "11–20",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 11 && k.CurrentRanking <= 20) },
            new { tier = "21–50",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 21 && k.CurrentRanking <= 50) },
            new { tier = "51–100",  count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 51 && k.CurrentRanking <= 100) },
            new { tier = "Không xếp hạng", count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking == null || k.CurrentRanking > 100) },
        };

        // Keyword by status
        var keywordByStatus = await db.SeoKeywords
            .GroupBy(k => k.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // Articles by status
        var articleByStatus = await db.SeoArticles
            .GroupBy(a => a.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // Monthly new articles (12 months selected year)
        var monthlyArticlesRaw = await db.SeoArticles
            .Where(a => a.CreatedAt >= yearStart && a.CreatedAt < yearEnd)
            .GroupBy(a => a.CreatedAt.Month)
            .Select(g => new { month = g.Key, total = g.Count(), ai = g.Count(a => a.AiGenerated) })
            .ToListAsync();

        var monthlyArticles = Enumerable.Range(1, 12).Select(m =>
        {
            var found = monthlyArticlesRaw.FirstOrDefault(x => x.month == m);
            return new { month = $"T{m}", total = found?.total ?? 0, ai = found?.ai ?? 0 };
        });

        // Ranking trend: last 12 months top3/top10/top20 counts
        var trendStart = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-11);
        var rankingTrend = await db.SeoKeywordRankings
            .Where(r => r.CheckedAt >= trendStart)
            .GroupBy(r => new { r.CheckedAt.Year, r.CheckedAt.Month })
            .Select(g => new
            {
                year  = g.Key.Year,
                month = g.Key.Month,
                top3  = g.Count(r => r.Position <= 3),
                top10 = g.Count(r => r.Position <= 10),
                top20 = g.Count(r => r.Position <= 20),
            })
            .OrderBy(x => x.year).ThenBy(x => x.month)
            .ToListAsync();

        var rankingTrendFormatted = rankingTrend.Select(x => new
        {
            month = $"T{x.month}/{x.year % 100:D2}",
            x.top3, x.top10, x.top20,
        });

        // Top keywords by search volume
        var topKeywords = await db.SeoKeywords
            .Where(k => k.SearchVolume != null)
            .OrderByDescending(k => k.SearchVolume)
            .Take(10)
            .Select(k => new { k.Keyword, volume = k.SearchVolume, ranking = k.CurrentRanking, status = k.Status.ToString() })
            .ToListAsync();

        return Ok(new
        {
            keywordTiers, keywordByStatus, articleByStatus,
            monthlyArticles, rankingTrend = rankingTrendFormatted, topKeywords,
        });
    }

    // ── Lead Analytics ────────────────────────────────────────────────────────

    [HttpGet("leads")]
    public async Task<IActionResult> GetLeads(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] string? source,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var now = DateTime.UtcNow;
        var fromDate = from.HasValue ? from.Value.ToUniversalTime() : new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var toDate   = to.HasValue   ? to.Value.ToUniversalTime()   : now;

        var q = db.Customers.AsQueryable();
        q = q.Where(c => c.CreatedAt >= fromDate && c.CreatedAt <= toDate);

        if (!string.IsNullOrWhiteSpace(source))
            q = q.Where(c => c.Source == source);

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<CustomerStatus>(status, out var statusEnum))
            q = q.Where(c => c.Status == statusEnum);

        var todayStart = new DateTime(now.Year, now.Month, now.Day, 0, 0, 0, DateTimeKind.Utc);
        var todayCount = await db.Customers.CountAsync(c => c.CreatedAt >= todayStart);

        var total       = await q.CountAsync();
        var activeCount = await q.CountAsync(c => c.Status == CustomerStatus.Active);

        var bySource = await q
            .GroupBy(c => c.Source ?? "Khác")
            .Select(g => new { source = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToListAsync();

        var byStatus = await q
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        var byDay = await q
            .GroupBy(c => new { c.CreatedAt.Year, c.CreatedAt.Month, c.CreatedAt.Day })
            .Select(g => new { year = g.Key.Year, month = g.Key.Month, day = g.Key.Day, count = g.Count() })
            .OrderBy(x => x.year).ThenBy(x => x.month).ThenBy(x => x.day)
            .ToListAsync();

        var items = await q
            .OrderByDescending(c => c.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id, c.Code, c.Name, c.Phone, c.Email,
                c.Source, c.Industry,
                status = c.Status.ToString(),
                c.CreatedAt,
            })
            .ToListAsync();

        return Ok(new
        {
            total,
            today      = todayCount,
            conversionRate = total > 0 ? Math.Round((double)activeCount / total * 100, 1) : 0.0,
            topSource  = bySource.FirstOrDefault()?.source,
            bySource,
            byStatus,
            byDay      = byDay.Select(d => new { date = $"{d.day:D2}/{d.month:D2}", count = d.count }),
            items,
            page,
            pageSize,
        });
    }

    // ── Send report via email ─────────────────────────────────────────────────

    [HttpPost("send-email")]
    [RequirePermission("report.send")]
    public async Task<IActionResult> SendReportEmail([FromBody] SendReportEmailDto dto)
    {
        var emails = NormalizeEmails(dto);
        if (emails.Count == 0)
            return BadRequest("Email không được để trống");

        var period = ResolveReportPeriod(dto);
        var sections = new List<string>();
        var selectedSections = NormalizeSections(dto.Sections);

        foreach (var section in selectedSections)
        {
            sections.Add(section.ToLower() switch
            {
                "overview"  => await BuildOverviewHtml(period),
                "customers" => await BuildCustomersHtml(period),
                "contracts" => await BuildContractsHtml(period),
                "seo"       => await BuildSeoHtml(period),
                _           => string.Empty,
            });
        }

        var html = BuildEmailHtml(period, sections);
        var subject = $"[BizManager] Báo cáo thống kê {period.Label.ToLowerInvariant()}";
        var attachments = new List<EmailAttachment>();
        if (dto.IncludePdf)
        {
            attachments.Add(new EmailAttachment(
                $"bizmanager-report-{DateTime.UtcNow:yyyyMMdd-HHmm}.pdf",
                "application/pdf",
                BuildReportPdf(period, sections)));
        }

        var sentBy = User.Identity?.Name ?? "unknown";
        try
        {
            foreach (var email in emails)
                await emailService.SendAsync(email, subject, html, attachments);

            db.ReportSendHistories.Add(new BizManager.Domain.Entities.ReportSendHistory
            {
                Recipients = JsonSerializer.Serialize(emails),
                Sections   = JsonSerializer.Serialize(selectedSections),
                PeriodType = period.PeriodType,
                ReportDate = period.RangeText,
                Success    = true,
                SentBy     = sentBy,
                CreatedBy  = sentBy,
            });
            await db.SaveChangesAsync();

            return Ok(new { message = $"Báo cáo đã được gửi đến {string.Join(", ", emails)}" });
        }
        catch (Exception ex)
        {
            db.ReportSendHistories.Add(new BizManager.Domain.Entities.ReportSendHistory
            {
                Recipients   = JsonSerializer.Serialize(emails),
                Sections     = JsonSerializer.Serialize(selectedSections),
                PeriodType   = period.PeriodType,
                ReportDate   = period.RangeText,
                Success      = false,
                ErrorMessage = ex.Message,
                SentBy       = sentBy,
                CreatedBy    = sentBy,
            });
            await db.SaveChangesAsync();
            return StatusCode(502, new { message = $"Không thể gửi email: {ex.Message}" });
        }
    }

    [HttpGet("history")]
    public async Task<IActionResult> GetHistory([FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        var q = db.ReportSendHistories.AsNoTracking().OrderByDescending(h => h.CreatedAt);
        var total = await q.CountAsync();
        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(h => new
            {
                h.Id,
                h.Recipients,
                h.Sections,
                h.PeriodType,
                h.ReportDate,
                h.Success,
                h.ErrorMessage,
                h.SentBy,
                h.CreatedAt,
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("email-schedule")]
    public async Task<IActionResult> GetEmailSchedule()
    {
        var setting = await db.SystemSettings.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Key == "Reports.EmailSchedule");

        if (setting == null || string.IsNullOrWhiteSpace(setting.Value))
        {
            return Ok(new
            {
                enabled = false,
                emails = Array.Empty<string>(),
                frequency = "monthly",
                sendTime = "08:00",
                dayOfMonth = 1,
                month = 1,
                sections = new[] { "overview", "customers", "contracts", "seo" },
                includePdf = true,
            });
        }

        return Content(setting.Value, "application/json");
    }

    [HttpPost("email-schedule")]
    [RequirePermission("report.send")]
    public async Task<IActionResult> SaveEmailSchedule([FromBody] ReportEmailScheduleDto dto)
    {
        var emails = NormalizeEmails(new SendReportEmailDto { Emails = dto.Emails });
        if (dto.Enabled && emails.Count == 0)
            return BadRequest(new { message = "Cần ít nhất 1 email nhận báo cáo tự động" });

        var payload = JsonSerializer.Serialize(new
        {
            dto.Enabled,
            Emails = emails,
            Frequency = string.IsNullOrWhiteSpace(dto.Frequency) ? "monthly" : dto.Frequency,
            SendTime = string.IsNullOrWhiteSpace(dto.SendTime) ? "08:00" : dto.SendTime,
            DayOfMonth = Math.Clamp(dto.DayOfMonth ?? 1, 1, 31),
            Month = Math.Clamp(dto.Month ?? 1, 1, 12),
            Sections = NormalizeSections(dto.Sections),
            dto.IncludePdf,
        });

        var setting = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == "Reports.EmailSchedule");
        if (setting == null)
        {
            db.SystemSettings.Add(new BizManager.Domain.Entities.SystemSetting
            {
                Key = "Reports.EmailSchedule",
                Value = payload,
                Group = "Reports",
                Description = "Cấu hình gửi báo cáo email tự động",
                CreatedBy = User.Identity?.Name ?? "system",
            });
        }
        else
        {
            setting.Value = payload;
            setting.ModifiedAt = DateTime.UtcNow;
            setting.ModifiedBy = User.Identity?.Name ?? "system";
        }

        await db.SaveChangesAsync();
        return Ok(new { message = "Đã lưu cấu hình gửi báo cáo tự động" });
    }

    // ── Email HTML builders ───────────────────────────────────────────────────

    private static string BuildEmailHtml(ReportPeriod period, List<string> sections)
    {
        var body = string.Join("", sections);
        return $$"""
            <!DOCTYPE html>
            <html lang="vi">
            <head>
              <meta charset="UTF-8"/>
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background:#f4f6f8; margin:0; padding:20px; color:#222; }
                .container { max-width:700px; margin:0 auto; background:#fff; border-radius:10px; overflow:hidden; box-shadow:0 2px 12px rgba(0,0,0,.1); }
                .header { background:linear-gradient(135deg,#1677ff,#0958d9); color:#fff; padding:28px 32px; }
                .header h1 { margin:0 0 4px; font-size:22px; }
                .header p { margin:0; opacity:.85; font-size:13px; }
                .content { padding:24px 32px; }
                .section { margin-bottom:28px; }
                .section h2 { font-size:16px; color:#1677ff; border-bottom:2px solid #e8f0fe; padding-bottom:6px; margin-bottom:14px; }
                table { width:100%; border-collapse:collapse; font-size:13px; }
                th { background:#f0f5ff; color:#1677ff; font-weight:600; padding:8px 10px; text-align:left; border-bottom:2px solid #d6e4ff; }
                td { padding:7px 10px; border-bottom:1px solid #f0f0f0; }
                tr:last-child td { border-bottom:none; }
                .stat-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; margin-bottom:8px; }
                .stat-box { background:#f7f9ff; border:1px solid #d6e4ff; border-radius:8px; padding:12px 16px; }
                .stat-box .val { font-size:22px; font-weight:700; color:#1677ff; }
                .stat-box .lbl { font-size:12px; color:#888; margin-top:2px; }
                .footer { background:#f4f6f8; padding:14px 32px; text-align:center; font-size:12px; color:#aaa; }
                .tag { display:inline-block; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:600; }
                .tag-green { background:#f6ffed; color:#52c41a; }
                .tag-blue  { background:#e6f4ff; color:#1677ff; }
                .tag-red   { background:#fff2f0; color:#ff4d4f; }
                .tag-orange { background:#fff7e6; color:#fa8c16; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>Báo cáo & Thống kê</h1>
                  <p>{{period.Label}} · {{period.RangeText}} · Tạo lúc {{DateTime.Now:dd/MM/yyyy HH:mm}}</p>
                </div>
                <div class="content">
                  {{body}}
                </div>
                <div class="footer">BizManager · Hệ thống quản lý doanh nghiệp · Báo cáo được tạo tự động</div>
              </div>
            </body>
            </html>
            """;
    }

    private async Task<string> BuildOverviewHtml(ReportPeriod period)
    {
        var totalCustomers  = await db.Customers.CountAsync();
        var activeCustomers = await db.Customers.CountAsync(c => c.Status == CustomerStatus.Active);
        var newCustomers    = await db.Customers.CountAsync(c => c.CreatedAt >= period.Start && c.CreatedAt < period.End);
        var activeContracts = await db.Contracts.CountAsync(c => c.Status == ContractStatus.Active);
        var totalContractValue = await db.Contracts.Where(c => c.Status == ContractStatus.Active).SumAsync(c => (decimal?)c.Value) ?? 0;
        var periodContractValue  = await db.Contracts.Where(c => c.CreatedAt >= period.Start && c.CreatedAt < period.End).SumAsync(c => (decimal?)c.Value) ?? 0;
        var totalKeywords   = await db.SeoKeywords.CountAsync();
        var top10Keywords   = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 10);

        return $"""
            <div class="section">
              <h2>Tổng quan — {period.Label}</h2>
              <div class="stat-grid">
                <div class="stat-box"><div class="val">{totalCustomers:N0}</div><div class="lbl">Tổng khách hàng</div></div>
                <div class="stat-box"><div class="val">{activeCustomers:N0}</div><div class="lbl">Khách đang hoạt động</div></div>
                <div class="stat-box"><div class="val">{newCustomers:N0}</div><div class="lbl">Khách mới trong kỳ</div></div>
                <div class="stat-box"><div class="val">{activeContracts:N0}</div><div class="lbl">Hợp đồng đang hiệu lực</div></div>
                <div class="stat-box"><div class="val">{FormatVnd(totalContractValue)}</div><div class="lbl">Giá trị HĐ hiệu lực</div></div>
                <div class="stat-box"><div class="val">{FormatVnd(periodContractValue)}</div><div class="lbl">Doanh thu trong kỳ</div></div>
                <div class="stat-box"><div class="val">{totalKeywords:N0}</div><div class="lbl">Tổng từ khóa SEO</div></div>
                <div class="stat-box"><div class="val">{top10Keywords:N0}</div><div class="lbl">Từ khóa Top 10</div></div>
              </div>
            </div>
            """;
    }

    private async Task<string> BuildCustomersHtml(ReportPeriod period)
    {
        var byStatus = await db.Customers
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        var monthlyNew = await db.Customers
            .Where(c => c.CreatedAt >= period.Start && c.CreatedAt < period.End)
            .GroupBy(c => c.CreatedAt.Month)
            .Select(g => new { month = g.Key, count = g.Count() })
            .ToListAsync();

        var rows = byStatus.Select(x => $"<tr><td>{x.status}</td><td style='text-align:right'>{x.count:N0}</td></tr>");
        var monthlyRows = Enumerable.Range(1, 12).Select(m =>
        {
            var c = monthlyNew.FirstOrDefault(x => x.month == m)?.count ?? 0;
            return $"<tr><td>Tháng {m}</td><td style='text-align:right'>{c:N0}</td></tr>";
        });

        return $"""
            <div class="section">
              <h2>Khách hàng</h2>
              <p style="font-size:13px;color:#666;margin-top:-6px;margin-bottom:12px;">Phân bổ theo trạng thái &amp; khách mới theo tháng</p>
              <table>
                <thead><tr><th>Trạng thái</th><th style="text-align:right">Số lượng</th></tr></thead>
                <tbody>{string.Join("", rows)}</tbody>
              </table>
              <br/>
              <table>
                <thead><tr><th>Tháng</th><th style="text-align:right">Khách mới</th></tr></thead>
                <tbody>{string.Join("", monthlyRows)}</tbody>
              </table>
            </div>
            """;
    }

    private async Task<string> BuildContractsHtml(ReportPeriod period)
    {
        var byStatus = await db.Contracts
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        var topCustomers = await db.Contracts
            .Include(c => c.Customer)
            .GroupBy(c => new { c.CustomerId, c.Customer.Name })
            .Select(g => new { name = g.Key.Name, count = g.Count(), total = g.Sum(c => c.Value) })
            .OrderByDescending(x => x.total)
            .Take(10)
            .ToListAsync();

        var statusRows = byStatus.Select(x =>
            $"<tr><td>{x.status}</td><td style='text-align:right'>{x.count:N0}</td><td style='text-align:right'>{FormatVnd(x.value)}</td></tr>");

        var customerRows = topCustomers.Select((x, i) =>
            $"<tr><td>{i + 1}</td><td>{x.name}</td><td style='text-align:right'>{x.count}</td><td style='text-align:right'>{FormatVnd(x.total)}</td></tr>");

        return $"""
            <div class="section">
              <h2>Hợp đồng</h2>
              <table>
                <thead><tr><th>Trạng thái</th><th style="text-align:right">Số HĐ</th><th style="text-align:right">Giá trị</th></tr></thead>
                <tbody>{string.Join("", statusRows)}</tbody>
              </table>
              <br/>
              <p style="font-weight:600;margin-bottom:6px;font-size:13px;">Top khách hàng theo giá trị hợp đồng</p>
              <table>
                <thead><tr><th>#</th><th>Khách hàng</th><th style="text-align:right">Số HĐ</th><th style="text-align:right">Tổng giá trị</th></tr></thead>
                <tbody>{string.Join("", customerRows)}</tbody>
              </table>
            </div>
            """;
    }

    private async Task<string> BuildSeoHtml(ReportPeriod period)
    {
        var keywordTiers = new[]
        {
            new { tier = "Top 3",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 3) },
            new { tier = "4–10",    count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 4 && k.CurrentRanking <= 10) },
            new { tier = "11–20",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 11 && k.CurrentRanking <= 20) },
            new { tier = "21–50",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 21 && k.CurrentRanking <= 50) },
            new { tier = "51–100",  count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 51 && k.CurrentRanking <= 100) },
            new { tier = "Không xếp hạng", count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking == null || k.CurrentRanking > 100) },
        };

        var topKeywords = await db.SeoKeywords
            .Where(k => k.SearchVolume != null)
            .OrderByDescending(k => k.SearchVolume)
            .Take(10)
            .Select(k => new { k.Keyword, volume = k.SearchVolume, ranking = k.CurrentRanking })
            .ToListAsync();

        var tierRows = keywordTiers.Select(x => $"<tr><td>{x.tier}</td><td style='text-align:right'>{x.count:N0}</td></tr>");
        var kwRows = topKeywords.Select((x, i) =>
            $"<tr><td>{i + 1}</td><td>{x.Keyword}</td><td style='text-align:right'>{x.volume:N0}</td><td style='text-align:right'>{(x.ranking.HasValue ? $"#{x.ranking}" : "—")}</td></tr>");

        return $"""
            <div class="section">
              <h2>SEO</h2>
              <table>
                <thead><tr><th>Nhóm thứ hạng</th><th style="text-align:right">Số từ khóa</th></tr></thead>
                <tbody>{string.Join("", tierRows)}</tbody>
              </table>
              <br/>
              <p style="font-weight:600;margin-bottom:6px;font-size:13px;">Top 10 từ khóa theo Search Volume</p>
              <table>
                <thead><tr><th>#</th><th>Từ khóa</th><th style="text-align:right">Volume</th><th style="text-align:right">Thứ hạng</th></tr></thead>
                <tbody>{string.Join("", kwRows)}</tbody>
              </table>
            </div>
            """;
    }

    private static readonly Regex HtmlTagRegex      = new("<[^>]+>",  RegexOptions.Compiled);
    private static readonly Regex WhitespaceRegex   = new(@"\s+",     RegexOptions.Compiled);

    private static byte[] BuildReportPdf(ReportPeriod period, List<string> sections)
    {
        var sectionTexts = sections
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => HtmlTagRegex.Replace(x, " "))
            .Select(x => WhitespaceRegex.Replace(System.Net.WebUtility.HtmlDecode(x), " ").Trim())
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .ToList();

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(32);
                page.DefaultTextStyle(x => x.FontSize(10).FontFamily("Arial"));

                page.Header().Column(col =>
                {
                    col.Item().Text("BizManager - Báo cáo & Thống kê").FontSize(18).Bold().FontColor(Colors.Blue.Darken2);
                    col.Item().Text($"{period.Label} | {period.RangeText} | Tạo lúc {DateTime.Now:dd/MM/yyyy HH:mm}")
                        .FontSize(9).FontColor(Colors.Grey.Darken1);
                    col.Item().PaddingTop(8).LineHorizontal(1).LineColor(Colors.Grey.Lighten2);
                });

                page.Content().PaddingVertical(12).Column(col =>
                {
                    foreach (var text in sectionTexts)
                    {
                        col.Item().PaddingBottom(10).Text(text).LineHeight(1.25f);
                    }
                });

                page.Footer().AlignCenter().Text(x =>
                {
                    x.Span("Trang ");
                    x.CurrentPageNumber();
                    x.Span(" / ");
                    x.TotalPages();
                });
            });
        }).GeneratePdf();
    }

    private static List<string> NormalizeEmails(SendReportEmailDto dto)
    {
        var raw = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.Email)) raw.Add(dto.Email);
        if (dto.Emails != null) raw.AddRange(dto.Emails);

        return raw
            .SelectMany(x => x.Split([',', ';', '\n', '\r'], StringSplitOptions.RemoveEmptyEntries))
            .Select(x => x.Trim())
            .Where(x => x.Contains('@'))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static string[] NormalizeSections(string[]? sections)
    {
        var allowed = new HashSet<string>(["overview", "customers", "contracts", "seo"], StringComparer.OrdinalIgnoreCase);
        var result = (sections == null || sections.Length == 0 ? ["overview", "customers", "contracts", "seo"] : sections)
            .Select(x => x.Trim().ToLowerInvariant())
            .Where(allowed.Contains)
            .Distinct()
            .ToArray();
        return result.Length == 0 ? ["overview"] : result;
    }

    private static ReportPeriod ResolveReportPeriod(SendReportEmailDto dto)
    {
        var now = DateTime.UtcNow;
        var kind = (dto.PeriodType ?? "year").Trim().ToLowerInvariant();

        DateTime start;
        DateTime end;
        string label;

        if (dto.From.HasValue && dto.To.HasValue)
        {
            start = DateTime.SpecifyKind(dto.From.Value.Date, DateTimeKind.Utc);
            end = DateTime.SpecifyKind(dto.To.Value.Date.AddDays(1), DateTimeKind.Utc);
            label = "Khoảng thời gian tùy chọn";
        }
        else
        {
            var year = dto.Year > 0 ? dto.Year : now.Year;
            var month = Math.Clamp(dto.Month ?? now.Month, 1, 12);
            var day = Math.Clamp(dto.Day ?? now.Day, 1, DateTime.DaysInMonth(year, month));
            var hour = Math.Clamp(dto.Hour ?? now.Hour, 0, 23);

            (start, end, label) = kind switch
            {
                "hour" => (new DateTime(year, month, day, hour, 0, 0, DateTimeKind.Utc),
                    new DateTime(year, month, day, hour, 0, 0, DateTimeKind.Utc).AddHours(1),
                    $"Báo cáo theo giờ {hour:00}:00 ngày {day:00}/{month:00}/{year}"),
                "day" => (new DateTime(year, month, day, 0, 0, 0, DateTimeKind.Utc),
                    new DateTime(year, month, day, 0, 0, 0, DateTimeKind.Utc).AddDays(1),
                    $"Báo cáo ngày {day:00}/{month:00}/{year}"),
                "month" => (new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc),
                    new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(1),
                    $"Báo cáo tháng {month:00}/{year}"),
                _ => (new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                    new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddYears(1),
                    $"Báo cáo năm {year}"),
            };
        }

        return new ReportPeriod(kind, start, end, label, $"{start:dd/MM/yyyy HH:mm} - {end.AddSeconds(-1):dd/MM/yyyy HH:mm}");
    }

    private static string FormatVnd(decimal v)
    {
        if (v >= 1_000_000_000m) return $"{v / 1_000_000_000m:F1} tỷ";
        if (v >= 1_000_000m)     return $"{v / 1_000_000m:F0} triệu";
        return v.ToString("N0");
    }
}

public sealed record ReportPeriod(string PeriodType, DateTime Start, DateTime End, string Label, string RangeText);

public class SendReportEmailDto
{
    public string? Email { get; set; }
    public string[]? Emails { get; set; }
    public int Year { get; set; }
    public int? Month { get; set; }
    public int? Day { get; set; }
    public int? Hour { get; set; }
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public string? PeriodType { get; set; }
    public string[]? Sections { get; set; }
    public bool IncludePdf { get; set; }
}

public class ReportEmailScheduleDto
{
    public bool Enabled { get; set; }
    public string[]? Emails { get; set; }
    public string? Frequency { get; set; }
    public string? SendTime { get; set; }
    public int? DayOfMonth { get; set; }
    public int? Month { get; set; }
    public string[]? Sections { get; set; }
    public bool IncludePdf { get; set; }
}
