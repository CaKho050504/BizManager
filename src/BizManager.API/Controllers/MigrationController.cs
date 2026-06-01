using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/migration")]
[Authorize(Roles = "Admin")]
public class MigrationController : ControllerBase
{
    [HttpPost("customers")]
    public IActionResult MigrateCustomers()
        => StatusCode(StatusCodes.Status410Gone, new { message = "Da tat migration sang table BizManager. API hien dung truc tiep du lieu AppClean." });
}
