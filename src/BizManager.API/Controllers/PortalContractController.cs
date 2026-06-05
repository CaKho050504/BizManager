using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/portal/contracts")]
[Authorize]
public class PortalContractController : ControllerBase
{
    // Portal customer auth (Login_UserName/Login_Password) has been removed from TCustomer.
    // All portal contract endpoints return 501 until a replacement auth mechanism is implemented.

    [HttpGet]
    public IActionResult GetList()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "Portal customer auth không còn được hỗ trợ." });

    [HttpGet("{id:int}")]
    public IActionResult GetDetail(int id)
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "Portal customer auth không còn được hỗ trợ." });

    [HttpPost("{id:int}/signature")]
    public IActionResult Sign(int id, [FromBody] PortalSignDto dto)
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean.TContract khong co cot luu chu ky so." });
}

public class PortalSignDto
{
    public string? Base64Image { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
}
