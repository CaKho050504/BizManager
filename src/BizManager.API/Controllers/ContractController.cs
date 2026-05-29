using BizManager.API.Authorization;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/contracts")]
[Authorize]
[RequirePermission("contract.view")]
public class ContractController(LegacyDbContext legacy) : ControllerBase
{
    private static string MapStatus(int status) => status switch
    {
        1 => "Active",
        2 => "Expired",
        3 => "Cancelled",
        _ => "Draft",
    };

    private static int ParseStatus(string? status) => status switch
    {
        "Active" => 1,
        "Expired" => 2,
        "Cancelled" => 3,
        _ => 0,
    };

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? customerId,
        [FromQuery] DateTime? startFrom,
        [FromQuery] DateTime? startTo,
        [FromQuery] DateTime? endFrom,
        [FromQuery] DateTime? endTo,
        [FromQuery] decimal? minValue,
        [FromQuery] decimal? maxValue,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var q =
            from contract in legacy.TContracts.AsNoTracking()
            join customer in legacy.TCustomers.AsNoTracking()
                on contract.CustomerID equals customer.CustomerID into customers
            from customer in customers.DefaultIfEmpty()
            select new { contract, customer };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(x =>
                (x.contract.ContractCode != null && x.contract.ContractCode.Contains(s)) ||
                (x.contract.Domain != null && x.contract.Domain.Contains(s)) ||
                (x.customer != null && x.customer.CustomerName.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusInt = ParseStatus(status);
            q = q.Where(x => x.contract.Status == statusInt);
        }

        if (!string.IsNullOrWhiteSpace(customerId) && long.TryParse(customerId, out var cid))
            q = q.Where(x => x.contract.CustomerID == cid);

        if (startFrom.HasValue) q = q.Where(x => x.contract.BeginDate >= startFrom.Value);
        if (startTo.HasValue) q = q.Where(x => x.contract.BeginDate <= startTo.Value);
        if (endFrom.HasValue) q = q.Where(x => x.contract.EndDate >= endFrom.Value);
        if (endTo.HasValue) q = q.Where(x => x.contract.EndDate <= endTo.Value);
        if (minValue.HasValue) q = q.Where(x => (x.contract.Total ?? x.contract.ValueBefTax ?? 0) >= minValue.Value);
        if (maxValue.HasValue) q = q.Where(x => (x.contract.Total ?? x.contract.ValueBefTax ?? 0) <= maxValue.Value);

        var total = await q.CountAsync();
        var rows = await q
            .OrderByDescending(x => x.contract.Create_Date)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new
            {
                x.contract.ContractID,
                x.contract.ContractCode,
                x.contract.ContactTypeID,
                x.contract.CustomerID,
                CustomerName = x.customer != null ? x.customer.CustomerName : "",
                x.contract.BeginDate,
                x.contract.EndDate,
                x.contract.ValueBefTax,
                x.contract.VAT,
                x.contract.Total,
                x.contract.Status,
                x.contract.SignDate,
                x.contract.Note,
                x.contract.Domain,
                x.contract.Expire_Date,
                x.contract.Create_Date,
            })
            .ToListAsync();

        var items = rows.Select(c => new
        {
            id = c.ContractID.ToString(),
            code = c.ContractCode ?? $"HD-{c.ContractID}",
            name = c.Domain,
            customerId = c.CustomerID.ToString(),
            customerName = c.CustomerName,
            contractTypeId = c.ContactTypeID?.ToString(),
            contractTypeName = c.ContactTypeID?.ToString() ?? "AppClean",
            startDate = c.BeginDate,
            endDate = c.EndDate ?? c.Expire_Date,
            value = c.ValueBefTax ?? c.Total ?? 0,
            taxRate = c.VAT,
            taxAmount = c.VAT.HasValue && c.ValueBefTax.HasValue ? c.ValueBefTax.Value * c.VAT.Value / 100m : (decimal?)null,
            totalValue = c.Total ?? c.ValueBefTax ?? 0,
            currency = "VND",
            status = MapStatus(c.Status),
            signedBy = (string?)null,
            signedDate = c.SignDate,
            signatureUrl = (string?)null,
            note = c.Note,
            createdAt = c.Create_Date,
        });

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var row = await (
            from contract in legacy.TContracts.AsNoTracking()
            join customer in legacy.TCustomers.AsNoTracking()
                on contract.CustomerID equals customer.CustomerID into customers
            from customer in customers.DefaultIfEmpty()
            where contract.ContractID == id
            select new { contract, customer }
        ).FirstOrDefaultAsync();

        if (row == null) return NotFound();

        var c = row.contract;
        return Ok(new
        {
            id = c.ContractID.ToString(),
            code = c.ContractCode ?? $"HD-{c.ContractID}",
            name = c.Domain,
            customerId = c.CustomerID.ToString(),
            customerName = row.customer?.CustomerName ?? "",
            contractTypeId = c.ContactTypeID?.ToString(),
            contractTypeName = c.ContactTypeID?.ToString() ?? "AppClean",
            startDate = c.BeginDate,
            endDate = c.EndDate ?? c.Expire_Date,
            value = c.ValueBefTax ?? c.Total ?? 0,
            taxRate = c.VAT,
            taxAmount = c.VAT.HasValue && c.ValueBefTax.HasValue ? c.ValueBefTax.Value * c.VAT.Value / 100m : (decimal?)null,
            totalValue = c.Total ?? c.ValueBefTax ?? 0,
            currency = "VND",
            status = MapStatus(c.Status),
            signedBy = (string?)null,
            signedDate = c.SignDate,
            signatureUrl = (string?)null,
            note = c.Note,
            createdAt = c.Create_Date,
            modifiedAt = (DateTime?)null,
        });
    }

    [HttpPost]
    [RequirePermission("contract.create")]
    public async Task<IActionResult> Create([FromBody] ContractUpsertDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.CustomerId) || !long.TryParse(dto.CustomerId, out var customerId))
            return BadRequest(new { message = "Vui lòng chọn khách hàng." });
        if (!await legacy.TCustomers.AnyAsync(c => c.CustomerID == customerId))
            return BadRequest(new { message = "Khách hàng không tồn tại trong AppClean." });

        if (string.IsNullOrWhiteSpace(dto.Code))
            return BadRequest(new { message = "Vui lòng nhập mã hợp đồng." });

        var code = dto.Code.Trim();
        if (await legacy.TContracts.AnyAsync(c => c.ContractCode == code))
            return BadRequest(new { message = $"Mã hợp đồng '{code}' đã tồn tại." });

        var contract = new TContract
        {
            ContractCode = code,
            CustomerID = customerId,
            ContactTypeID = ParseNullableInt(dto.ContractTypeId),
            BeginDate = dto.StartDate,
            EndDate = dto.EndDate,
            ValueBefTax = dto.Value,
            VAT = dto.TaxRate.HasValue ? (int)Math.Round(dto.TaxRate.Value) : null,
            Total = dto.Value + (dto.TaxRate.HasValue ? dto.Value * dto.TaxRate.Value / 100m : 0),
            Status = ParseStatus(dto.Status),
            SignDate = dto.SignedDate,
            Note = dto.Note?.Trim(),
            Domain = dto.Name?.Trim(),
            Create_Date = DateTime.UtcNow,
        };

        try
        {
            legacy.TContracts.Add(contract);
            await legacy.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Không thể lưu hợp đồng: {ex.InnerException?.Message ?? ex.Message}" });
        }
        return Ok(new { id = contract.ContractID.ToString(), code = contract.ContractCode });
    }

    [HttpPut("{id:int}")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> Update(int id, [FromBody] ContractUpsertDto dto)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        if (string.IsNullOrWhiteSpace(dto.CustomerId) || !long.TryParse(dto.CustomerId, out var customerId))
            return BadRequest(new { message = "Vui lòng chọn khách hàng." });
        if (!await legacy.TCustomers.AnyAsync(c => c.CustomerID == customerId))
            return BadRequest(new { message = "Khách hàng không tồn tại trong AppClean." });

        contract.CustomerID = customerId;
        contract.ContactTypeID = ParseNullableInt(dto.ContractTypeId);
        contract.BeginDate = dto.StartDate;
        contract.EndDate = dto.EndDate;
        contract.ValueBefTax = dto.Value;
        contract.VAT = dto.TaxRate.HasValue ? (int)Math.Round(dto.TaxRate.Value) : null;
        contract.Total = dto.Value + (dto.TaxRate.HasValue ? dto.Value * dto.TaxRate.Value / 100m : 0);
        contract.Status = ParseStatus(dto.Status);
        contract.SignDate = dto.SignedDate;
        contract.Note = dto.Note?.Trim();
        contract.Domain = dto.Name?.Trim();

        await legacy.SaveChangesAsync();
        return Ok(new { id = contract.ContractID.ToString() });
    }

    [HttpPatch("{id:int}/status")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] ContractStatusDto dto)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        contract.Status = ParseStatus(dto.Status);
        await legacy.SaveChangesAsync();
        return Ok(new { id = contract.ContractID.ToString(), status = MapStatus(contract.Status) });
    }

    [HttpDelete("{id:int}")]
    [RequirePermission("contract.delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        legacy.TContracts.Remove(contract);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("types")]
    public async Task<IActionResult> GetTypes()
    {
        var ids = await legacy.TContracts.AsNoTracking()
            .Where(c => c.ContactTypeID != null)
            .Select(c => c.ContactTypeID!.Value)
            .Distinct()
            .OrderBy(id => id)
            .ToListAsync();

        return Ok(ids.Select(id => new { id = id.ToString(), name = $"Loai {id}", description = (string?)null }));
    }

    [HttpPost("types")]
    [HttpPut("types/{typeId}")]
    [HttpDelete("types/{typeId}")]
    [RequirePermission("contract.edit")]
    public IActionResult ContractTypesNotSupported()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean khong co bang loai hop dong rieng de chinh sua." });

    [HttpPost("{id:int}/signature")]
    [HttpDelete("{id:int}/signature")]
    [RequirePermission("contract.edit")]
    public IActionResult SignaturesNotSupported()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean.TContract khong co cot luu chu ky so." });



    private static int? ParseNullableInt(string? value)
        => int.TryParse(value, out var id) ? id : null;
}

public class ContractUpsertDto
{
    public string Code { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string CustomerId { get; set; } = string.Empty;
    public string? ContractTypeId { get; set; }
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal Value { get; set; }
    public decimal? TaxRate { get; set; }
    public string? Currency { get; set; }
    public string? Status { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
    public string? Note { get; set; }
}

public record ContractStatusDto(string Status);
public record ContractTypeUpsertDto(string Name, string? Description);
public class ContractSignatureDto
{
    public string? Base64Image { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
}
