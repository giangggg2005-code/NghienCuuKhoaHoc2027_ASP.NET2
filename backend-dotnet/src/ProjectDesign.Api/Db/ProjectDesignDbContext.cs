using Microsoft.EntityFrameworkCore;

namespace ProjectDesign.Api.Db;

/// <summary>
/// EF Core context for the Project Design SQL Server schema (migrations 001–024 in backend/migrations).
/// The schema is owned by the versioned SQL migrations, so this context never creates or alters tables.
/// </summary>
public sealed class ProjectDesignDbContext(DbContextOptions<ProjectDesignDbContext> options) : DbContext(options)
{
}
