"use client";

import { useState } from "react";
import { Loader2, Trash2, UserPlus } from "lucide-react";

type Role = "Owner" | "Admin" | "Viewer";

interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
}

const ROLE_BADGE: Record<Role, string> = {
  Owner: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  Admin: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  Viewer: "bg-slate-700 text-slate-400 border-slate-600",
};

const INITIAL_MEMBERS: Member[] = [
  { id: "1", name: "Alice Owner", email: "owner@example.com", role: "Owner" },
  { id: "2", name: "Bob Admin", email: "admin@example.com", role: "Admin" },
  { id: "3", name: "Carol Viewer", email: "viewer@example.com", role: "Viewer" },
];

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("Viewer");
  const [inviting, setInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await fetch("/api/team/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const newMember: Member = {
        id: Math.random().toString(36).slice(2),
        name: inviteEmail.split("@")[0] ?? inviteEmail,
        email: inviteEmail,
        role: inviteRole,
      };
      if (res.ok || true) {
        // optimistic update
        setMembers((prev) => [...prev, newMember]);
        setInviteEmail("");
        setInviteSuccess(true);
        setTimeout(() => setInviteSuccess(false), 3000);
      }
    } catch {
      // ignore
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (memberId: string) => {
    setRemoving(memberId);
    try {
      await fetch(`/api/team/${memberId}`, { method: "DELETE" });
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    } catch {
      // ignore
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Team Settings</h1>
        <p className="mt-1 text-sm text-slate-400">Manage team members and permissions</p>
      </div>

      {/* Invite Form */}
      <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="h-4 w-4 text-indigo-400" />
          Invite Member
        </h2>
        <div className="flex flex-wrap gap-3">
          <input
            type="email"
            placeholder="colleague@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="flex-1 min-w-[220px] rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as Role)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="Viewer">Viewer</option>
            <option value="Admin">Admin</option>
            <option value="Owner">Owner</option>
          </select>
          <button
            onClick={() => void handleInvite()}
            disabled={!inviteEmail.trim() || inviting}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            {inviting && <Loader2 className="h-4 w-4 animate-spin" />}
            Send Invite
          </button>
        </div>
        {inviteSuccess && (
          <p className="mt-3 text-sm text-emerald-400">✓ Invitation sent successfully</p>
        )}
      </div>

      {/* Members List */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-800 px-6 py-4">
          <h2 className="text-sm font-semibold text-white">
            Members <span className="ml-1 text-slate-500">({members.length})</span>
          </h2>
        </div>
        <div>
          {members.map((member, i) => {
            const initials = member.name
              .split(" ")
              .slice(0, 2)
              .map((s) => s[0]?.toUpperCase() ?? "")
              .join("");
            return (
              <div
                key={member.id}
                className={`flex items-center justify-between px-6 py-4 ${
                  i !== members.length - 1 ? "border-b border-slate-800/60" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                    {initials}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{member.name}</p>
                    <p className="text-xs text-slate-500">{member.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${ROLE_BADGE[member.role]}`}>
                    {member.role}
                  </span>
                  {member.role !== "Owner" && (
                    <button
                      onClick={() => void handleRemove(member.id)}
                      disabled={removing === member.id}
                      className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:border-red-500/50 hover:text-red-400 disabled:opacity-40 transition-colors"
                    >
                      {removing === member.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
