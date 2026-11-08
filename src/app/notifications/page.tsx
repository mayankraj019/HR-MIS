"use client";

import React, { useState, useEffect, useCallback } from "react";
import { NotificationService } from "@/lib/services/notificationService";
import { NotificationRecord } from "@/types/notification";
import {
  Bell,
  CheckCheck,
  Check,
  AlertTriangle,
  AlertCircle,
  Info,
  Calendar,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [unreadOnly, setUnreadOnly] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const [list, count] = await Promise.all([
        NotificationService.getNotifications({ unreadOnly }),
        NotificationService.getUnreadCount(),
      ]);
      setNotifications(list);
      setUnreadCount(count);
    } catch (err) {
      console.error("Failed to load notifications:", err);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    try {
      setActionLoading(true);
      await NotificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error("Failed to mark notification as read:", err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      setActionLoading(true);
      await NotificationService.markAllAsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, read_at: new Date().toISOString() }))
      );
      setUnreadCount(0);
    } catch (err) {
      console.error("Failed to mark all as read:", err);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-bold text-[#122F53] flex items-center gap-2">
            <Bell className="w-6 h-6 text-[#122F53]" />
            In-App Notifications
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Real-time compliance alerts, submission reminders, and system notifications.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchNotifications}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#122F53] bg-[#EAF1F8] hover:bg-[#D5E4F2] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#122F53] hover:bg-[#0E2442] rounded-lg transition-colors shadow-xs"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark All as Read ({unreadCount})
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2">
        <button
          type="button"
          onClick={() => setUnreadOnly(false)}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            !unreadOnly
              ? "bg-[#122F53] text-white shadow-xs"
              : "text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
          }`}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => setUnreadOnly(true)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            unreadOnly
              ? "bg-[#122F53] text-white shadow-xs"
              : "text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
          }`}
        >
          Unread
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-bold">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Notifications List */}
      {loading ? (
        <div className="py-16 text-center text-[#64748B] text-sm">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#122F53]" />
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-12 text-center">
          <Bell className="w-10 h-10 text-[#94A3B8] mx-auto mb-3" />
          <h3 className="text-sm font-bold text-[#122F53]">No notifications found</h3>
          <p className="text-xs text-[#64748B] mt-1">
            {unreadOnly ? "You have no unread notifications." : "You're all caught up!"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const isCritical = n.severity === "CRITICAL";
            const isWarning = n.severity === "WARNING";

            return (
              <div
                key={n.id}
                className={`p-4 rounded-xl border transition-all ${
                  n.is_read
                    ? "bg-white border-[#E2E8F0] opacity-80"
                    : "bg-[#F8FAFC] border-[#CBD5E1] shadow-xs"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        isCritical
                          ? "bg-rose-100 text-rose-700"
                          : isWarning
                          ? "bg-amber-100 text-amber-700"
                          : "bg-blue-100 text-[#122F53]"
                      }`}
                    >
                      {isCritical ? (
                        <AlertCircle className="w-4 h-4" />
                      ) : isWarning ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <Info className="w-4 h-4" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[#122F53]">{n.title}</span>
                        {!n.is_read && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#122F53] text-white">
                            New
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isCritical
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : isWarning
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-blue-50 text-[#122F53] border border-blue-200"
                          }`}
                        >
                          {n.notification_type.replace(/_/g, " ")}
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] leading-relaxed">{n.message}</p>

                      <div className="flex items-center gap-3 text-[11px] text-[#64748B] pt-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(n.created_at).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>

                        {n.action_url && (
                          <Link
                            href={n.action_url}
                            className="inline-flex items-center gap-1 font-semibold text-[#122F53] hover:underline"
                          >
                            View Record
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkAsRead(n.id)}
                      disabled={actionLoading}
                      title="Mark as read"
                      className="p-1.5 text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] rounded-md transition-colors shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
