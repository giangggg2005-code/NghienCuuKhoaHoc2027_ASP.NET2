export function demoProfile(user, index) {
  const student = user.roles.includes("student");
  return {
    user_id: user.id,
    phone: "090000" + String(index + 1).padStart(4, "0"),
    birth_date: student ? "2005-09-18" : "1990-06-12",
    gender: "Unspecified",
    institution_code:
      (student ? "235051" : "UEF-NS") + String(index + 1).padStart(3, "0"),
    faculty:
      student || user.roles.includes("lecturer") ? "Công nghệ thông tin" : "",
    major: student ? "Công nghệ phần mềm" : "",
    cohort: student ? "2024–2028" : "",
    class_name: student ? "24DTH01" : "",
    organization: "Project Design",
    job_title: student
      ? "Sinh viên"
      : user.roles.includes("lecturer")
        ? "Giảng viên"
        : user.roles.includes("expert")
          ? "Chuyên gia"
          : "Quản trị viên",
    contact_address: "TP. Hồ Chí Minh",
    biography: "",
  };
}
