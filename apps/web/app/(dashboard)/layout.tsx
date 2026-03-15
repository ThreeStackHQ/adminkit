import { redirect } from "next/navigation";
import { auth } from "@/auth";
import DashboardSidebar from "./components/DashboardSidebar";
import DashboardTopbar from "./components/DashboardTopbar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const userEmail = session.user.email ?? undefined;
  const userName = session.user.name ?? undefined;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <DashboardSidebar userEmail={userEmail} />
      <DashboardTopbar userEmail={userEmail} userName={userName} />
      <main className="ml-64 pt-14">
        {children}
      </main>
    </div>
  );
}
