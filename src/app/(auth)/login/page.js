import { LoginForm } from "./login-form";

function getSafeNextPath(rawNext) {
  if (typeof rawNext === "string" && rawNext.startsWith("/") && !rawNext.startsWith("//")) {
    return rawNext;
  }
  return "/dashboard";
}

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const nextPath = getSafeNextPath(params?.next);
  return <LoginForm nextPath={nextPath} />;
}
