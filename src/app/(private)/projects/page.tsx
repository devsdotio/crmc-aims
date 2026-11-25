"use client";

import { useMemo, useState } from "react";
import {
  FolderPlus,
  AlertCircle,
  Download,
  FolderKanban,
  Activity,
  DollarSign,
  Flag,
} from "lucide-react";
import type { Project, ProjectFilterState } from "@/types/projects";
import { ProjectFilters } from "@/components/projects/project-filters";
import { ProjectTable } from "@/components/projects/project-table";
import { ProjectDetailPanel } from "@/components/projects/project-detail-panel";
import {
  AddEditProjectDialog,
  type ProjectFormInput,
} from "@/components/projects/add-edit-project-dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatCard, StatCardGrid } from "@/components/ui/stat-card";
import { useMeQuery } from "@/features/users/client";
import {
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useProjectsProgressSummariesQuery,
  useProjectsQuery,
  useUpdateProjectMutation,
} from "@/features/projects/client";
import { getExportUrl } from "@/features/reports/client/reports-api";
import { formatAccountingPhp } from "@/lib/project-expense-accounting";
import { useToast } from "@/components/providers/toast-context";

export default function ProjectsPage() {
  const { data: me, error: meError } = useMeQuery();
  const {
    data: projects = [],
    isLoading: projectsLoading,
    error: projectsError,
    isFetching,
  } = useProjectsQuery();
  const { data: progressRows = [] } = useProjectsProgressSummariesQuery({
    enabled: !projectsLoading,
  });
  const progressByProjectId = useMemo(() => {
    const map: Record<
      string,
      (typeof progressRows)[number]
    > = {};
    for (const row of progressRows) {
      map[row.projectId] = row;
    }
    return map;
  }, [progressRows]);

  const createProject = useCreateProjectMutation();
  const updateProject = useUpdateProjectMutation();
  const deleteProject = useDeleteProjectMutation();
  const toast = useToast();

  const isManager = me?.role === "superadmin" || me?.role === "admin";
  const isLoading = projectsLoading;

  const [filters, setFilters] = useState<ProjectFilterState>({
    searchQuery: "",
    status: "all",
  });
  const [selected, setSelected] = useState<Project | null>(null);
  const [editTarget, setEditTarget] = useState<Project | null | undefined>(
    undefined
  );
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (filters.searchQuery?.trim()) {
        const q = filters.searchQuery.toLowerCase();
        const hay = [
          p.name,
          p.projectCode,
          p.location ?? "",
          p.department ?? "",
          p.description ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.status && filters.status !== "all" && p.status !== filters.status) {
        return false;
      }
      return true;
    });
  }, [projects, filters]);

  const selectedSynced = useMemo(() => {
    if (!selected) return null;
    return projects.find((p) => p.id === selected.id) ?? selected;
  }, [projects, selected]);

  const dialogOpen = editTarget !== undefined;
  const dialogProject = editTarget ?? null;

  const loadError =
    meError?.message ||
    projectsError?.message ||
    pageError ||
    (me && !isManager
      ? "Only admins can manage projects."
      : null);

  const handleFilterChange = (updated: Partial<ProjectFilterState>) => {
    setFilters((prev) => ({ ...prev, ...updated }));
  };

  const handleResetFilters = () => {
    setFilters({ searchQuery: "", status: "all" });
  };

  const handleSubmit = async (input: ProjectFormInput) => {
    setPageError(null);
    const payload = {
      name: input.name,
      description: input.description || null,
      status: input.status,
      location: input.location || null,
      department: input.department || null,
      startDate: input.startDate || null,
      endDate: input.endDate || null,
      budget: input.budget ? input.budget : null,
      notes: input.notes || null,
    };

    try {
      if (dialogProject) {
        const saved = await updateProject.mutateAsync({
          id: dialogProject.id,
          payload,
        });
        setSelected((prev) => (prev?.id === saved.id ? saved : prev));
        toast.success("Project updated successfully.");
      } else {
        await createProject.mutateAsync(payload);
        toast.success("Project created successfully.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save project.");
      throw err;
    }
  };

  const handleDelete = (project: Project) => {
    setDeleteTarget(project);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setPageError(null);
    try {
      await deleteProject.mutateAsync(deleteTarget.id);
      setSelected((prev) => (prev?.id === deleteTarget.id ? null : prev));
      toast.success(`Project "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete project.");
    }
  };

  const hasActiveFilters = Boolean(
    filters.searchQuery?.trim() || (filters.status && filters.status !== "all")
  );

  const portfolioStats = useMemo(() => {
    const activeCount = projects.filter((p) => p.status === "active").length;
    const completedCount = projects.filter((p) => p.status === "completed").length;
    const totalSpent = projects.reduce(
      (sum, p) => sum + (Number(p.totalSpent) || 0),
      0
    );
    const budgetedProjects = projects.filter((p) => p.budget != null && Number(p.budget) > 0);
    const totalBudget = budgetedProjects.reduce(
      (sum, p) => sum + (Number(p.budget) || 0),
      0
    );
    const withProgress = progressRows.filter((r) => r.totalIndicators > 0);
    const avgProgress =
      withProgress.length > 0
        ? Math.round(
            withProgress.reduce((s, r) => s + r.progressPercentage, 0) /
              withProgress.length
          )
        : 0;
    return {
      activeCount,
      completedCount,
      totalSpent,
      totalBudget,
      budgetedCount: budgetedProjects.length,
      avgProgress,
      trackedMilestones: withProgress.length,
    };
  }, [projects, progressRows]);

  return (
    <div
      className="h-full flex flex-col min-h-0 overflow-hidden bg-bg-subtle rounded-md print:block print:h-auto print:overflow-visible print:bg-white"
      data-theme="light"
    >
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden print:hidden">
        <div className="px-4 md:px-6 pt-5 pb-3 bg-bg shrink-0 flex flex-wrap items-center justify-between gap-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-text">
              Projects
            </h1>
            <span className="px-2 py-0.5 text-xs font-bold bg-bg-subtle text-text-secondary rounded-full border border-border">
              {isLoading
                ? "Loading projects…"
                : `${filtered.length} of ${projects.length}`}
              {isFetching && !isLoading ? " · updating…" : ""}
            </span>
          </div>
          <p className="text-xs text-text-secondary mt-0.5">
            Track work units, charge inventory materials, assign assets, and reconcile project accounting ledgers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={getExportUrl("projects", {}, "csv")}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg border border-border bg-bg text-text hover:bg-bg-subtle transition-colors"
            title="Download accounting breakdown CSV across all projects"
          >
            <Download className="h-3.5 w-3.5 text-text-secondary" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setEditTarget(null)}
            disabled={Boolean(loadError) || !isManager}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FolderPlus className="h-4 w-4" strokeWidth={2.5} />
            Create Project
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mx-4 md:mx-6 mt-3 flex items-start gap-2 rounded-lg border border-status-outofservice-bg/40 bg-status-outofservice-bg/10 px-3 py-2 text-xs text-status-outofservice-text">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      <ProjectFilters
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
      />

      <main className="flex-1 overflow-y-auto min-h-0 bg-bg">
        {!isLoading && !loadError && projects.length > 0 && (
          <div className="px-4 md:px-6 py-3.5 border-b border-border bg-bg-subtle/30">
            <StatCardGrid className="grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                size="sm"
                title="Portfolio Projects"
                value={projects.length}
                subtitle={`${portfolioStats.completedCount} completed`}
                icon={FolderKanban}
                tone="blue"
              />
              <StatCard
                size="sm"
                title="Active Workstreams"
                value={portfolioStats.activeCount}
                subtitle="Currently open for charges"
                icon={Activity}
                tone="emerald"
              />
              <StatCard
                size="sm"
                title="Portfolio Net Spend"
                value={formatAccountingPhp(portfolioStats.totalSpent, {
                  showCreditTag: true,
                })}
                subtitle={
                  portfolioStats.totalBudget > 0
                    ? `Across ₱${portfolioStats.totalBudget.toLocaleString("en-PH")} budgeted (${portfolioStats.budgetedCount})`
                    : "No budget ceiling set yet"
                }
                icon={DollarSign}
                tone="accent"
              />
              <StatCard
                size="sm"
                title="Avg Physical Progress"
                value={`${portfolioStats.avgProgress}%`}
                subtitle={`${portfolioStats.trackedMilestones} project(s) with milestones`}
                icon={Flag}
                tone="indigo"
              />
            </StatCardGrid>
          </div>
        )}

        <ProjectTable
          projects={filtered}
          progressByProjectId={progressByProjectId}
          loading={isLoading && !projectsError}
          hasActiveFilters={hasActiveFilters}
          canCreate={isManager}
          canManage={isManager}
          deletingProjectId={
            deleteProject.isPending ? deleteProject.variables : null
          }
          onSelect={setSelected}
          onEdit={(p) => setEditTarget(p)}
          onDelete={handleDelete}
          onResetFilters={handleResetFilters}
          onCreateProject={() => setEditTarget(null)}
        />
      </main>
      </div>

      <ProjectDetailPanel
        project={selectedSynced}
        isOpen={Boolean(selectedSynced)}
        onClose={() => setSelected(null)}
        onEdit={(p) => {
          setSelected(null);
          setEditTarget(p);
        }}
        canManage={isManager}
      />

      <AddEditProjectDialog
        isOpen={dialogOpen}
        project={dialogProject}
        onClose={() => setEditTarget(undefined)}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Project?"
        description={
          deleteTarget ? (
            <>
              Delete project{" "}
              <strong className="font-bold text-text">
                &ldquo;{deleteTarget.name}&rdquo; ({deleteTarget.projectCode})
              </strong>
              ? Status is{" "}
              <strong className="font-bold text-text">{deleteTarget.status}</strong>
              . Linked project assignments are removed. Expense and indicator
              lines are deleted. This cannot be undone.
            </>
          ) : (
            ""
          )
        }
        confirmLabel="Delete Project"
        variant="destructive"
        isLoading={deleteProject.isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
