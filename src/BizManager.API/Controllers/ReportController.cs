using BizManager.API.Authorization;
using BizManager.Application.Common.Interfaces;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize]
[RequirePermission("report.view")]
public class ReportController(LegacyDbContext legacy, IEmailService emailService) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.Now.Year;
        var (start, end) = YearRange(year);

        var totalCustomers = await legacy.TCustomers.CountAsync();
        var activeCustomers = await legacy.TCustomers.CountAsync(c => c.Status == 1);
        var newThisYear = await legacy.TCustomers.CountAsync(c => c.RegDate >= start && c.RegDate < end);

        var activeContractsQuery = legacy.TContracts.Where(c => c.Status == 1);
        var activeContracts = await activeContractsQuery.CountAsync();
        var activeValue = await activeContractsQuery.SumAsync(c => c.Total ?? c.ValueBefTax ?? 0);
        var yearValue = await legacy.TContracts
            .Where(c => c.Create_Date >= start && c.Create_Date < end)
            .SumAsync(c => c.Total ?? c.ValueBefTax ?? 0);

        var totalKeywords = await legacy.TSeoKeywords.CountAsync();
        var top10Keywords = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index != null && k.Current_Index <= 10);

        return Ok(new
        {
            customers = new { total = totalCustomers, active = activeCustomers, newThisYear },
            contracts = new { active = activeContracts, totalValue = activeValue, yearValue },
            seo = new { totalKeywords, top10Keywords },
        });
    }

    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.Now.Year;
        var (start, end) = YearRange(year);

        var rows = await legacy.TCustomers.AsNoTracking()
            .Where(c => c.RegDate >= start && c.RegDate < end)
            .Select(c => new { c.Status, c.CustomerSource, c.RegDate })
            .ToListAsync();

        var monthlyNew = Enumerable.Range(1, 12)
            .Select(month => new
            {
                month = $"T{month}",
                count = rows.Count(c => c.RegDate?.Month == month),
            })
            .ToList();

        var byStatus = rows
            .GroupBy(c => MapCustomerStatus(c.Status))
            .Select(g => new { status = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToList();

        var bySource = rows
            .GroupBy(c => string.IsNullOrWhiteSpace(c.CustomerSource) ? "Khac" : c.CustomerSource.Trim())
            .Select(g => new { source = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .Take(10)
            .ToList();

        return Ok(new
        {
            monthlyNew,
            byStatus,
            bySource,
            byIndustry = Array.Empty<object>(),
            byActivity = Array.Empty<object>(),
        });
    }

    [HttpGet("contracts")]
    public async Task<IActionResult> GetContracts([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.Now.Year;
        var (start, end) = YearRange(year);

        var contracts = await legacy.TContracts.AsNoTracking()
            .Where(c => c.Create_Date >= start && c.Create_Date < end)
            .Select(c => new
            {
                c.ContractID,
                c.CustomerID,
                c.ContactTypeID,
                c.Status,
                c.Create_Date,
                Value = c.Total ?? c.ValueBefTax ?? 0,
            })
            .ToListAsync();

        var customerIds = contracts.Select(c => c.CustomerID).Distinct().ToList();
        var customers = await legacy.TCustomers.AsNoTracking()
            .Where(c => customerIds.Contains(c.CustomerID))
            .Select(c => new { c.CustomerID, c.CustomerName })
            .ToDictionaryAsync(c => c.CustomerID, c => c.CustomerName);

        var monthly = Enumerable.Range(1, 12)
            .Select(month => new
            {
                month = $"T{month}",
                value = contracts.Where(c => c.Create_Date?.Month == month).Sum(c => c.Value),
            })
            .ToList();

        var byStatus = contracts
            .GroupBy(c => MapContractStatus(c.Status))
            .Select(g => new { status = g.Key, count = g.Count(), value = g.Sum(x => x.Value) })
            .OrderByDescending(x => x.value)
            .ToList();

        var byType = contracts
            .GroupBy(c => c.ContactTypeID?.ToString() ?? "Khac")
            .Select(g => new { type = g.Key, count = g.Count(), value = g.Sum(x => x.Value) })
            .OrderByDescending(x => x.value)
            .Take(10)
            .ToList();

        var topCustomers = contracts
            .GroupBy(c => c.CustomerID)
            .Select(g => new
            {
                customerId = g.Key,
                customerName = customers.TryGetValue(g.Key, out var name) ? name : "",
                contractCount = g.Count(),
                totalValue = g.Sum(x => x.Value),
            })
            .OrderByDescending(x => x.totalValue)
            .Take(10)
            .ToList();

        return Ok(new { monthly, byStatus, byType, topCustomers });
    }

    [HttpGet("seo")]
    public async Task<IActionResult> GetSeo([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.Now.Year;
        var (start, end) = YearRange(year);

        var keywords = await legacy.TSeoKeywords.AsNoTracking()
            .Select(k => new { k.Keyword, k.Current_Index, k.Last_Index_Date, k.Status, k.Chi_Phi })
            .ToListAsync();

        var articles = await legacy.TSeoBaiViets.AsNoTracking()
            .Where(a => a.Create_Date >= start && a.Create_Date < end)
            .Select(a => new { a.Status, a.Create_Date, a.Str1 })
            .ToListAsync();

        var months = Enumerable.Range(0, 12)
            .Select(i => DateTime.UtcNow.AddMonths(-11 + i))
            .ToList();

        var rankingTrend = months.Select(m =>
        {
            var inMonth = keywords.Where(k => k.Last_Index_Date?.Year == m.Year && k.Last_Index_Date?.Month == m.Month).ToList();
            return new
            {
                month = $"T{m.Month}/{m.Year % 100:D2}",
                top3 = inMonth.Count(k => k.Current_Index <= 3),
                top10 = inMonth.Count(k => k.Current_Index <= 10),
                top20 = inMonth.Count(k => k.Current_Index <= 20),
            };
        }).ToList();

        var keywordTiers = new[]
        {
            new { tier = "Top 3", count = keywords.Count(k => k.Current_Index is >= 1 and <= 3) },
            new { tier = "Top 10", count = keywords.Count(k => k.Current_Index is >= 4 and <= 10) },
            new { tier = "Top 20", count = keywords.Count(k => k.Current_Index is >= 11 and <= 20) },
            new { tier = "Top 50", count = keywords.Count(k => k.Current_Index is >= 21 and <= 50) },
            new { tier = "Top 100", count = keywords.Count(k => k.Current_Index is >= 51 and <= 100) },
            new { tier = "Khac", count = keywords.Count(k => k.Current_Index == null || k.Current_Index > 100) },
        };

        var monthlyArticles = Enumerable.Range(1, 12)
            .Select(month => new
            {
                month = $"T{month}",
                total = articles.Count(a => a.Create_Date?.Month == month),
                ai = articles.Count(a => a.Create_Date?.Month == month && !string.IsNullOrWhiteSpace(a.Str1)),
            })
            .ToList();

        var articleByStatus = articles
            .GroupBy(a => MapArticleStatus(a.Status))
            .Select(g => new { status = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToList();

        var topKeywords = keywords
            .OrderBy(k => k.Current_Index ?? int.MaxValue)
            .Take(10)
            .Select(k => new
            {
                keyword = k.Keyword,
                volume = (int?)null,
                ranking = k.Current_Index,
                status = MapSeoStatus(k.Status),
            })
            .ToList();

        return Ok(new { rankingTrend, keywordTiers, monthlyArticles, articleByStatus, topKeywords });
    }

    [HttpGet("leads")]
    public async Task<IActionResult> GetLeads(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] string? search,
        [FromQuery] string? domain,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 5000);
        var start = from ?? DateTime.UtcNow.AddDays(-30);
        var end = to ?? DateTime.UtcNow;

        var projectsQuery =
            from project in legacy.TProjects.AsNoTracking()
            join customer in legacy.TCustomers.AsNoTracking()
                on (long?)project.CustomerID equals customer.CustomerID into customers
            from customer in customers.DefaultIfEmpty()
            where project.Domain != null && project.Domain != ""
            select new { project, customer };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            projectsQuery = projectsQuery.Where(x =>
                x.project.Name.Contains(s) ||
                (x.project.Domain != null && x.project.Domain.Contains(s)) ||
                (x.customer != null && x.customer.CustomerName.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(domain))
        {
            var d = domain.Trim();
            projectsQuery = projectsQuery.Where(x => x.project.Domain != null && x.project.Domain.Contains(d));
        }

        var projects = await projectsQuery.ToListAsync();
        var domains = projects.Select(x => NormalizeDomain(x.project.Domain)).Where(x => x.Length > 0).Distinct().ToList();
        var logs = await legacy.TLogWebs.AsNoTracking()
            .Where(l => l.Log_Date >= start && l.Log_Date <= end && l.Domain != null)
            .Select(l => new { l.Domain, l.IP, l.Log_Date })
            .ToListAsync();

        var logsByDomain = logs
            .GroupBy(l => NormalizeDomain(l.Domain))
            .ToDictionary(g => g.Key, g => g.ToList());

        var allItems = projects.Select(x =>
        {
            var cleanDomain = NormalizeDomain(x.project.Domain);
            var domainLogs = logsByDomain.TryGetValue(cleanDomain, out var found) ? found : [];
            return new
            {
                projectId = x.project.ProjectID,
                projectName = x.project.Name,
                domain = x.project.Domain ?? "",
                projectStatus = x.project.Status,
                customerId = x.customer?.CustomerID ?? 0,
                customerName = x.customer?.CustomerName ?? "",
                customerCode = x.customer?.CustomerCode ?? "",
                phone = x.customer?.Phone ?? "",
                email = x.customer?.Email ?? "",
                customerStatus = x.customer?.Status ?? 0,
                totalVisits = domainLogs.Count,
                uniqueIp = domainLogs.Select(l => l.IP).Where(ip => !string.IsNullOrWhiteSpace(ip)).Distinct().Count(),
                lastVisit = domainLogs.Max(l => l.Log_Date),
            };
        })
        .OrderByDescending(x => x.totalVisits)
        .ThenBy(x => x.projectName)
        .ToList();

        var totalVisits = allItems.Sum(x => x.totalVisits);
        var topDomains = allItems
            .Where(x => x.totalVisits > 0)
            .OrderByDescending(x => x.totalVisits)
            .Take(5)
            .Select(x => new { domain = x.domain, count = x.totalVisits })
            .ToList();

        var visitsByDay = logs
            .Where(l => l.Log_Date != null && domains.Contains(NormalizeDomain(l.Domain)))
            .GroupBy(l => l.Log_Date!.Value.Date)
            .OrderBy(g => g.Key)
            .Select(g => new { date = g.Key.ToString("dd/MM"), count = g.Count() })
            .ToList();

        var items = allItems.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new { total = allItems.Count, totalVisits, topDomains, visitsByDay, items, page, pageSize });
    }

    [HttpPost("send-email")]
    [RequirePermission("report.send")]
    public async Task<IActionResult> SendReportEmail([FromBody] SendReportEmailDto dto)
    {
        var emails = NormalizeEmails(dto);
        if (emails.Count == 0) return BadRequest(new { message = "Email khong duoc de trong" });

        var year = dto.Year == 0 ? DateTime.Now.Year : dto.Year;
        var overview = await GetOverview(year) as OkObjectResult;
        var html = $"<h2>BizManager AppClean report {year}</h2><pre>{System.Text.Json.JsonSerializer.Serialize(overview?.Value)}</pre>";

        foreach (var email in emails)
            await emailService.SendAsync(email, $"[BizManager] Bao cao AppClean {year}", html);

        return Ok(new { message = $"Bao cao da duoc gui den {string.Join(", ", emails)}" });
    }

    [HttpGet("history")]
    public IActionResult GetHistory([FromQuery] int page = 1, [FromQuery] int pageSize = 20)
        => Ok(new { total = 0, page, pageSize, items = Array.Empty<object>() });

    [HttpGet("email-schedule")]
    public IActionResult GetEmailSchedule()
        => Ok(new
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

    [HttpPost("email-schedule")]
    [RequirePermission("report.send")]
    public IActionResult SaveEmailSchedule([FromBody] ReportEmailScheduleDto dto)
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean khong co bang SystemSettings de luu lich gui bao cao." });

    private static (DateTime Start, DateTime End) YearRange(int year)
    {
        var start = new DateTime(year, 1, 1);
        return (start, start.AddYears(1));
    }

    private static string MapCustomerStatus(int status) => status switch
    {
        1 => "Active",
        2 => "Potential",
        3 => "Inactive",
        0 => "Lost",
        _ => "Potential",
    };

    private static string MapContractStatus(int status) => status switch
    {
        1 => "Active",
        2 => "Expired",
        3 => "Cancelled",
        _ => "Draft",
    };

    private static string MapArticleStatus(int? status) => status switch
    {
        1 => "Published",
        2 => "Review",
        3 => "Archived",
        _ => "Draft",
    };

    private static string MapSeoStatus(int? status) => status switch
    {
        1 => "Active",
        2 => "Paused",
        3 => "Archived",
        _ => "Active",
    };

    private static string NormalizeDomain(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var domain = value.Trim().ToLowerInvariant()
            .Replace("https://", "")
            .Replace("http://", "")
            .TrimEnd('/');
        return domain.StartsWith("www.") ? domain[4..] : domain;
    }

    private static List<string> NormalizeEmails(SendReportEmailDto dto)
    {
        var raw = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.Email)) raw.Add(dto.Email);
        if (dto.Emails != null) raw.AddRange(dto.Emails);
        return raw.Select(x => x.Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }
}

public class SendReportEmailDto
{
    public string? Email { get; set; }
    public string[]? Emails { get; set; }
    public int Year { get; set; }
    public int Month { get; set; }
    public int Day { get; set; }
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
