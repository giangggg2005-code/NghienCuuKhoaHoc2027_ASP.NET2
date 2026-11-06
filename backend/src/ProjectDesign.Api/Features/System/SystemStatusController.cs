using Microsoft.AspNetCore.Mvc;

namespace ProjectDesign.Api.Features.System;

[ApiController]
[Route("api/v1/system/status")]
public sealed class SystemStatusController : ControllerBase
{
    [HttpGet]
    public ActionResult<SystemStatusResponse> Get() =>
        new SystemStatusResponse("ProjectDesign.Api", "foundation", false, false);
}

public sealed record SystemStatusResponse(
    string Service,
    string Stage,
    bool AuthenticationConfigured,
    bool DatabaseConfigured);
