// Chạy bộ kiểm thử tích hợp hiện có của backend Node theo kiểu hộp đen trên backend ASP.NET Core.
// Dùng: node --env-file=<env> --import ../backend-dotnet/tests/blackbox/register.mjs --test test/integration/*.test.js
import { register } from "node:module";

register("./hooks.mjs", import.meta.url);
