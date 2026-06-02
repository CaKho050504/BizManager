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

        // TContract.CustomerID (long) no longer maps to TCustomer.Id (Guid) — query contracts only.
        var cq = legacy.TContracts.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            cq = cq.Where(x =>
                (x.ContractCode != null && x.ContractCode.Contains(s)) ||
                (x.Domain != null && x.Domain.Contains(s)));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusInt = ParseStatus(status);
            cq = cq.Where(x => x.Status == statusInt);
        }

        if (!string.IsNullOrWhiteSpace(customerId) && long.TryParse(customerId, out var cid))
            cq = cq.Where(x => x.CustomerID == cid);

        if (startFrom.HasValue) cq = cq.Where(x => x.BeginDate >= startFrom.Value);
        if (startTo.HasValue) cq = cq.Where(x => x.BeginDate <= startTo.Value);
        if (endFrom.HasValue) cq = cq.Where(x => x.EndDate >= endFrom.Value);
        if (endTo.HasValue) cq = cq.Where(x => x.EndDate <= endTo.Value);
        if (minValue.HasValue) cq = cq.Where(x => (x.Total ?? x.ValueBefTax ?? 0) >= minValue.Value);
        if (maxValue.HasValue) cq = cq.Where(x => (x.Total ?? x.ValueBefTax ?? 0) <= maxValue.Value);

        var total = await cq.CountAsync();
        var rows = await cq
            .OrderByDescending(x => x.Create_Date)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new
            {
                x.ContractID,
                x.ContractCode,
                x.ContactTypeID,
                x.CustomerID,
                CustomerName = "",
                x.BeginDate,
                x.EndDate,
                x.ValueBefTax,
                x.VAT,
                x.Total,
                x.Status,
                x.SignDate,
                x.Note,
                x.Domain,
                x.Expire_Date,
                x.Create_Date,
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
        // TContract.CustomerID (long) no longer maps to TCustomer.Id (Guid) — no join.
        var c = await legacy.TContracts.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ContractID == id);

        if (c == null) return NotFound();

        return Ok(new
        {
            id = c.ContractID.ToString(),
            code = c.ContractCode ?? $"HD-{c.ContractID}",
            name = c.Domain,
            customerId = c.CustomerID.ToString(),
            customerName = "",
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
        // Customer existence check skipped: TCustomer.Id is Guid, TContract.CustomerID is long — no FK.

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
        // Customer existence check skipped: TCustomer.Id is Guid, TContract.CustomerID is long — no FK.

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
