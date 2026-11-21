export async function sampleMailAllowed(db, email, tx) {
  const settings = await db.one(
    "SELECT sample_recipients_json FROM dbo.mail_settings WHERE id=1",
    {},
    tx,
  );
  return settings
    ? JSON.parse(settings.sample_recipients_json).includes(email.toLowerCase())
    : false;
}
