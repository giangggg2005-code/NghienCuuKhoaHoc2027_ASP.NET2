export const FIXTURE_SUBJECT = "befb0728-a306-4393-bff5-6707bc582a45";
export const FIXTURE_SEMESTER = "ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4";
export async function academicFixture(db) {
  if ((await db.one("SELECT DB_NAME() name")).name !== "ProjectDesign2027_Test")
    throw Error("Academic fixture requires Test database");
  await db.transaction(async (tx) => {
    await db.exec(
      "IF NOT EXISTS(SELECT 1 FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id) INSERT dbo.academic_subjects(id,code,name) VALUES(@id,N'FIXTURE-PD1',N'Project Design 1')",
      { id: FIXTURE_SUBJECT },
      tx,
    );
    await db.exec(
      "IF NOT EXISTS(SELECT 1 FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id) INSERT dbo.semesters(id,name,school_year,starts_at,ends_at) VALUES(@id,N'Academic integration fixture',N'1900–2200','1900-01-01','2200-01-01')",
      { id: FIXTURE_SEMESTER },
      tx,
    );
  });
  return db;
}
