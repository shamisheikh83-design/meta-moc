// Top bar badge: which of the users created in User Management have the app open right now.
// Tapping it lists them. App.tsx decides who gets to see it.

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { accessStore, type AppUser } from "@/lib/optivisit-access";
import { getPresenceUsers, PRESENCE_EVENT } from "@/lib/optivisit-presence";

export function OnlineUsers({ currentUser }: { currentUser: AppUser }) {
  const [present, setPresent] = useState(getPresenceUsers);

  useEffect(() => {
    const read = () => setPresent(getPresenceUsers());
    window.addEventListener(PRESENCE_EVENT, read);
    read();
    return () => window.removeEventListener(PRESENCE_EVENT, read);
  }, []);

  const users = accessStore.getUsers();
  // You are signed in even before (or without) the live connection answering.
  const onlineIds = new Set([currentUser.id, ...present.map((p) => p.userId)]);
  const online = users.filter((u) => onlineIds.has(u.id));
  const offline = users.filter((u) => !onlineIds.has(u.id));

  const list = (items: AppUser[], isOnline: boolean) => (
    <ul className="space-y-1.5">
      {items.map((u) => (
        <li key={u.id} className="flex items-start gap-2">
          <span
            aria-hidden
            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${isOnline ? "bg-emerald-500" : "bg-muted-foreground/30"}`}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium leading-tight">
              {u.name}
              {u.id === currentUser.id && <span className="text-muted-foreground"> (you)</span>}
            </span>
            <span className="block truncate text-[0.625rem] text-muted-foreground">
              @{u.username} · {u.role}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-7 shrink-0 items-center gap-1 rounded-full md:h-8 bg-white/15 px-1.5 sm:px-2 text-[0.6875rem] font-medium tabular-nums text-current hover:bg-white/25"
          title="Who is signed in"
          aria-label={`${online.length} of ${users.length} users signed in. Show who.`}
        >
          <Eye className="w-3.5 h-3.5" />
          {online.length}/{users.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 max-h-[70vh] overflow-y-auto p-3 space-y-3">
        <div className="space-y-2">
          <p className="text-xs font-semibold">
            Signed in now · {online.length} of {users.length}
          </p>
          {list(online, true)}
        </div>
        {offline.length > 0 && (
          <div className="space-y-2 border-t pt-2">
            <p className="text-xs font-semibold text-muted-foreground">Not signed in · {offline.length}</p>
            {list(offline, false)}
          </div>
        )}
        {present.length === 0 && (
          <p className="text-[0.625rem] text-muted-foreground">
            Live status is not connected, so only you are shown as signed in.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
