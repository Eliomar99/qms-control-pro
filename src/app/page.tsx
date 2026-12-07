import { redirect } from "next/navigation";

// O proxy já redireciona visitantes não autenticados para /login.
export default function Home() {
  redirect("/dashboard");
}
