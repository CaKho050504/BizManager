using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/portal/contracts")]
[Authorize]
public class PortalContractController(LegacyDbContext legacy) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList()
    {
        var customer = await GetPortalCustomer();
        if (customer == null) return Forbid();

        var items = await legacy.TContracts.AsNoTracking()
            .Where(c => c.CustomerID == customer.CustomerID)
            .OrderByDescending(c => c.Create_Date)
            .Select(c => new
            {
                Id = c.ContractID.ToString(),
                Code = c.ContractCode ?? $"HD-{c.ContractID}",
                Name = c.Domain,
                StartDate = c.BeginDate,
                EndDate = c.EndDate ?? c.Expire_Date,
                value = c.ValueBefTax ?? c.Total ?? 0,
                totalValue = c.Total ?? c.ValueBefTax ?? 0,
                Currency = "VND",
                status = c.Status == 1 ? "Active" : c.Status == 2 ? "Expired" : c.Status == 3 ? "Cancelled" : "Draft",
                contractTypeName = c.ContactTypeID != null ? c.ContactTypeID.ToString() : null,
                SignedBy = (string?)null,
                SignedDate = c.SignDate,
                SignatureUrl = (string?)null,
                c.Note,
                CreatedAt = c.Create_Date,
            })
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetDetail(int id)
    {
        var customer = await GetPortalCustomer();
        if (customer == null) return Forbid();

        var c = await legacy.TContracts.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ContractID == id && x.CustomerID == customer.CustomerID);
        if (c == null) return NotFound();

        return Ok(new
        {
            Id = c.ContractID.ToString(),
            Code = c.ContractCode ?? $"HD-{c.ContractID}",
            Name = c.Domain,
            StartDate = c.BeginDate,
            EndDate = c.EndDate ?? c.Expire_Date,
            value = c.ValueBefTax ?? c.Total ?? 0,
            taxRate = c.VAT,
            taxAmount = c.VAT.HasValue && c.ValueBefTax.HasValue ? c.ValueBefTax.Value * c.VAT.Value / 100m : (decimal?)null,
            totalValue = c.Total ?? c.ValueBefTax ?? 0,
            Currency = "VND",
            status = c.Status == 1 ? "Active" : c.Status == 2 ? "Expired" : c.Status == 3 ? "Cancelled" : "Draft",
            contractTypeName = c.ContactTypeID != null ? c.ContactTypeID.ToString() : null,
            SignedBy = (string?)null,
            SignedDate = c.SignDate,
            SignatureUrl = (string?)null,
            c.Note,
            CreatedAt = c.Create_Date,
        });
    }

    [HttpPost("{id:int}/signature")]
    public IActionResult Sign(int id, [FromBody] PortalSignDto dto)
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean.TContract khong co cot luu chu ky so." });

    private Task<TCustomer?> GetPortalCustomer()
    {
        var username = User.Identity?.Name;
        return string.IsNullOrWhiteSpace(username)
            ? Task.FromResult<TCustomer?>(null)
            : legacy.TCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Login_UserName == username);
    }
}

public class PortalSignDto
{
    public string? Base64Image { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
}
