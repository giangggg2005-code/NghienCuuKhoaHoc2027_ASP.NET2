// courses remains the persisted class identity for existing enrollments, groups and grades.
export function classAliases(req, res, next) {
  req.classApi =
    /^\/(?:academic\/(?:admin\/(?:catalog\/)?)?)?classes(?:[/?]|$)/.test(
      req.url,
    );
  req.url = req.url
    .replace(
      /^\/academic\/admin\/catalog\/classes(?=[/?]|$)/,
      "/academic/admin/catalog/courses",
    )
    .replace(
      /^\/academic\/(admin\/)?classes(?=[/?]|$)/,
      (_, admin) => "/academic/" + (admin || "") + "courses",
    )
    .replace(/^\/classes(?=[/?]|$)/, "/courses");
  next();
}
