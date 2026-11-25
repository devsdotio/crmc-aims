"use client";

import { FolderKanban, FilterX, FolderPlus } from "lucide-react";
import type { Project } from "@/types/projects";
import { ProjectTableRow } from "./project-table-row";

export interface ProjectTableProps {
  projects: Project[];
  progressByProjectId?: Record<string, import("@/features/projects/client/use-projects").ProjectProgressCounts>;
  loading?: boolean;
  hasActiveFilters?: boolean;
  canCreate?: boolean;
  deletingProjectId?: string | null;
  onSelect: (project: Project) => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
  onResetFilters?: () => void;
  onCreateProject?: () => void;
  canManage?: boolean;
}

function SkeletonTableRow() {
  return (
    <tr className="border-b border-border bg-bg animate-pulse">
      <td className="px-5 py-4">
        <div className="h-4 w-40 bg-border rounded mb-1" />
        <div className="h-3 w-28 bg-border rounded" />
      </td>
      <td className="px-3 py-4">
        <div className="h-5 w-16 bg-border rounded-full" />
      </td>
      <td className="px-3 py-4 hidden md:table-cell">
        <div className="h-3.5 w-24 bg-border rounded" />
      </td>
      <td className="px-3 py-4 hidden lg:table-cell">
        <div className="h-3.5 w-20 bg-border rounded" />
      </td>
      <td className="px-3 py-4 hidden sm:table-cell">
        <div className="h-3.5 w-16 bg-border rounded" />
      </td>
      <td className="px-3 py-4 hidden xl:table-cell">
        <div className="h-3.5 w-24 bg-border rounded" />
      </td>
      <td className="px-5 py-4 text-right">
        <div className="flex justify-end gap-2">
          <div className="h-7 w-14 bg-border rounded" />
          <div className="h-7 w-14 bg-border rounded" />
        </div>
      </td>
    </tr>
  );
}

const COLUMN_HEADERS = (
  <tr className="border-b border-border bg-bg-subtle text-[11px] font-bold uppercase tracking-wider text-text-secondary">
    <th scope="col" className="px-5 py-3">
      Project
    </th>
    <th scope="col" className="px-3 py-3">
      Status
    </th>
    <th scope="col" className="px-3 py-3 hidden md:table-cell">
      Location
    </th>
    <th scope="col" className="px-3 py-3 hidden lg:table-cell">
      Department
    </th>
    <th scope="col" className="px-3 py-3 hidden sm:table-cell">
      Spent
    </th>
    <th scope="col" className="px-3 py-3 hidden xl:table-cell">
      Progress
    </th>
    <th scope="col" className="px-5 py-3 text-right">
      <span className="sr-only">Actions</span>
    </th>
  </tr>
);

export function ProjectTable({
  projects,
  progressByProjectId = {},
  loading = false,
  hasActiveFilters = false,
  canCreate = false,
  deletingProjectId = null,
  onSelect,
  onEdit,
  onDelete,
  onResetFilters,
  onCreateProject,
  canManage = false,
}: ProjectTableProps) {
  if (loading) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-label="Projects loading">
          <thead>{COLUMN_HEADERS}</thead>

          <tbody>
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonTableRow key={i} />
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/10 border border-purple-500/25 text-purple-600 dark:text-purple-400 shadow-xs mb-3">
          <FolderKanban className="h-7 w-7" strokeWidth={1.8} />
        </span>
        <p className="text-base font-bold text-text">
          {hasActiveFilters ? "No matching projects found" : "No projects created yet"}
        </p>
        <p className="text-xs text-text-secondary mt-1 max-w-sm leading-relaxed">
          {hasActiveFilters
            ? "No projects match your current search or status filters. Clear filters to view all workstreams."
            : "Create a project to allocate dedicated fixed assets, charge inventory materials, and maintain an itemized cost ledger."}
        </p>
        <div className="mt-4 flex items-center gap-2">
          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold rounded-lg border border-border bg-bg text-text hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              <FilterX className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
          {!hasActiveFilters && canCreate && onCreateProject && (
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
            >
              <FolderPlus className="h-4 w-4" />
              Create First Project
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm" aria-label="Projects table">
        <thead>{COLUMN_HEADERS}</thead>
        <tbody className="divide-y divide-border">
          {projects.map((project) => (
            <ProjectTableRow
              key={project.id}
              project={project}
              progress={progressByProjectId[project.id] ?? null}
              deleting={deletingProjectId === project.id}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
              canManage={canManage}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
