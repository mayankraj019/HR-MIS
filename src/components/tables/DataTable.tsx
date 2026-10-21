"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Download,
  Search,
  Filter,
} from "lucide-react";

export interface Column<T> {
  header: string;
  accessorKey?: keyof T;
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  searchPlaceholder?: string;
  onExportExcel?: () => void;
  onExportPdf?: () => void;
  filterOptions?: { label: string; value: string }[];
  onFilterChange?: (val: string) => void;
  keyExtractor: (item: T) => string;
}

export function DataTable<T>({
  columns,
  data,
  searchPlaceholder = "Search records...",
  onExportExcel,
  onExportPdf,
  filterOptions,
  onFilterChange,
  keyExtractor,
}: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Filter search
  const filteredData = data.filter((item) => {
    if (!searchTerm) return true;
    const str = JSON.stringify(item).toLowerCase();
    return str.includes(searchTerm.toLowerCase());
  });

  const totalPages = Math.ceil(filteredData.length / pageSize) || 1;
  const paginatedData = filteredData.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="w-full bg-white border border-[#E2E8F0] rounded-xl shadow-subtle flex flex-col text-left overflow-hidden">
      {/* Top Filter and Action Bar */}
      <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white">
        <div className="flex flex-1 items-center gap-2 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#122F53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#122F53] focus-visible:border-[#122F53] focus-visible:bg-white placeholder:text-[#64748B] transition-colors"
            />
          </div>

          {filterOptions && (
            <div className="shrink-0">
              <select
                onChange={(e) => onFilterChange?.(e.target.value)}
                className="h-9 px-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[#122F53] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#122F53] focus-visible:border-[#122F53] hover:border-[#87CEEB] transition-colors"
              >
                <option value="">All Filters</option>
                {filterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {onExportExcel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-[#122F53]" />}
              onClick={onExportExcel}
              className="text-xs border-[#E2E8F0] text-[#122F53] hover:bg-[#EAF1F8]"
            >
              Excel (XLSX)
            </Button>
          )}
          {onExportPdf && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-[#122F53]" />}
              onClick={onExportPdf}
              className="text-xs border-[#E2E8F0] text-[#122F53] hover:bg-[#EAF1F8]"
            >
              PDF
            </Button>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#EAF1F8] text-[11px] font-bold text-[#122F53] uppercase tracking-wider select-none">
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={cn("px-4 py-3 whitespace-nowrap", col.className)}
                >
                  <div className="flex items-center gap-1.5">
                    <span>{col.header}</span>
                    {col.sortable && (
                      <ArrowUpDown className="w-3 h-3 text-[#122F53]" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs text-[#122F53]">
            {paginatedData.length > 0 ? (
              paginatedData.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  className="hover:bg-[#EAF1F8]/40 transition-colors"
                >
                  {columns.map((col, idx) => (
                    <td
                      key={idx}
                      className={cn("px-4 py-3 whitespace-nowrap", col.className)}
                    >
                      {col.cell
                        ? col.cell(row)
                        : col.accessorKey
                          ? String(row[col.accessorKey] ?? "—")
                          : null}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[#64748B]"
                >
                  No matching records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B] bg-[#F8FAFC]">
        <div>
          Showing{" "}
          <span className="font-semibold text-[#122F53]">
            {filteredData.length === 0
              ? 0
              : (currentPage - 1) * pageSize + 1}
          </span>{" "}
          to{" "}
          <span className="font-semibold text-[#122F53]">
            {Math.min(currentPage * pageSize, filteredData.length)}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-[#122F53]">
            {filteredData.length}
          </span>{" "}
          records
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="h-7 w-7 p-0 border-[#E2E8F0] text-[#122F53] hover:border-[#87CEEB] hover:bg-[#EAF1F8] disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>

          <span className="px-2.5 py-1 text-xs font-semibold text-[#122F53] bg-[#EAF1F8] border border-[#87CEEB] rounded-md">
            Page {currentPage} of {totalPages}
          </span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="h-7 w-7 p-0 border-[#E2E8F0] text-[#122F53] hover:border-[#87CEEB] hover:bg-[#EAF1F8] disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
