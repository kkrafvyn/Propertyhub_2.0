import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell } from "lucide-react";
import { Badge } from "./ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  communicationService,
  type NotificationRecord,
} from "../../lib/communication.service";
import { supabase } from "../../lib/supabase";
import { resolveDeepLinkPath } from "../../lib/deep-link";
import { toast } from "sonner";
interface NotificationBellProps {
  userId: string;
}

function formatRelativeTime(value?: string | null) {
  if (!value) return "Recently";

  const diffMs = new Date(value).getTime() - Date.now();
  if (!Number.isFinite(diffMs)) return "Recently";
  const diffMinutes = Math.round(diffMs / (1000 * 60));
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, "minute");

  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return formatter.format(diffHours, "hour");

  const diffDays = Math.round(diffHours / 24);
  return formatter.format(diffDays, "day");
}

export function NotificationBell({ userId }: NotificationBellProps) {
  return <ScopedNotificationBell key={userId} userId={userId} />;
}

function ScopedNotificationBell({ userId }: NotificationBellProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [acting, setActing] = useState(false);
  const actionPending = useRef(false);
  const mounted = useRef(true);
  const historyRequest = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; ++historyRequest.current; };
  }, []);

  const loadUnreadCount = async () => {
    try {
      const unreadCount = await communicationService.getUnreadCount(userId);
      if (mounted.current) setCount(unreadCount);
    } catch (error) {
      console.error("Failed to load unread notifications:", error);
    }
  };

  const loadNotifications = async () => {
    const requestId = ++historyRequest.current;
    try {
      setLoading(true);
      setLoadError(false);
      const [unreadCount, history] = await Promise.all([
        communicationService.getUnreadCount(userId),
        communicationService.getNotificationHistory(userId, 5),
      ]);

      if (!mounted.current || requestId !== historyRequest.current) return;
      setCount(unreadCount);
      setNotifications(history);
    } catch (error) {
      if (mounted.current && requestId === historyRequest.current) setLoadError(true);
    } finally {
      if (mounted.current && requestId === historyRequest.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadUnreadCount();
  }, [userId]);

  useEffect(() => {
    const channel = supabase
      .channel(`notification-bell:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notification_logs",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void loadUnreadCount();
          if (open) {
            void loadNotifications();
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, open]);

  useEffect(() => {
    if (!open) return;
    void loadNotifications();
  }, [open, userId]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
  };

  const handleSelectNotification = async (notification: NotificationRecord) => {
    if (actionPending.current) return;
    actionPending.current = true;
    setActing(true);
    try {
      if (!notification.read) {
        await communicationService.markAsRead(notification.id);
        if (!mounted.current) return;
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id
              ? {
                  ...item,
                  read: true,
                  read_at: new Date().toISOString(),
                }
              : item
          )
        );
        setCount((current) => Math.max(0, current - 1));
      }
    } catch (error) {
      if (mounted.current) toast.error("The notification could not be marked as read.");
    } finally {
      actionPending.current = false;
      if (mounted.current) {
        setActing(false);
        setOpen(false);
        navigate(resolveDeepLinkPath(notification.action_url, "/app/notifications"));
      }
    }
  };

  const handleMarkAllAsRead = async () => {
    if (actionPending.current) return;
    actionPending.current = true;
    setActing(true);
    try {
      await communicationService.markAllAsRead(userId);
      if (!mounted.current) return;
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          read: true,
          read_at: item.read_at || new Date().toISOString(),
        }))
      );
      setCount(0);
    } catch (error) {
      if (mounted.current) toast.error("Notifications could not be marked as read. Please try again.");
    } finally {
      actionPending.current = false;
      if (mounted.current) setActing(false);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          className="relative p-2 hover:bg-secondary rounded-full transition-colors"
          type="button"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="w-5 h-5" />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-primary text-primary-foreground rounded-full text-[10px] font-semibold flex items-center justify-center">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-2rem))] p-0">
        <div className="px-4 py-3 flex items-center justify-between">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {count > 0 && (
            <button
              type="button"
              disabled={acting || loading || loadError}
              className="text-xs text-primary hover:underline"
              onClick={() => void handleMarkAllAsRead()}
            >
              Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        {loading ? (
          <div className="px-4 py-6 text-sm text-muted-foreground text-center">
            Loading notifications...
          </div>
        ) : loadError ? (
          <div role="alert" className="px-4 py-5 text-sm text-destructive">
            Notifications could not be loaded.
            <button type="button" className="mt-2 block min-h-10 text-primary underline" onClick={() => void loadNotifications()}>Retry notifications</button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-4 py-6 text-sm text-muted-foreground text-center">
            You&apos;re all caught up.
          </div>
        ) : (
          notifications.map((notification) => (
            <DropdownMenuItem
              key={notification.id}
              disabled={acting}
              className="items-start px-4 py-3"
              onSelect={(event) => {
                event.preventDefault();
                void handleSelectNotification(notification);
              }}
            >
              <div className="flex w-full items-start gap-3">
                <div className="pt-1">
                  <span
                    className={`block w-2.5 h-2.5 rounded-full ${
                      notification.read ? "bg-border" : "bg-primary"
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium leading-5">{notification.subject || "Notification"}</p>
                    <Badge variant={notification.read ? "outline" : "default"}>
                      {notification.read ? "Read" : "New"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                    {notification.content || "Open BaytMiftah to see the latest update."}
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    {formatRelativeTime(notification.created_at)}
                  </p>
                </div>
              </div>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="justify-center py-3"
          onSelect={(event) => {
            event.preventDefault();
            setOpen(false);
            navigate("/app/notifications");
          }}
        >
          Open notification center
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
