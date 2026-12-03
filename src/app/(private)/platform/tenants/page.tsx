"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Users,
  ExternalLink,
  Calendar,
  Search,
} from "lucide-react";
import { TenantOnboardingModal } from "@/components/tenant/tenant-onboarding-modal";

interface Tenant {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
}

export default function PlatformTenantsPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);

  const fetchTenants = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/platform/tenants");
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error("Access restricted to platform superadministrators.");
        }
        throw new Error("Failed to load institutions.");
      }
      const json = await res.json();
      const list = json.data as Tenant[];
      setTenants(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error loading tenants.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchTenants();
  }, []);

  const handleOnboardingSuccess = async () => {
    await fetchTenants();
  };

  const filteredTenants = useMemo(() => {
    if (!search.trim()) return tenants;
    const q = search.toLowerCase().trim();
    return tenants.filter(
      (t) => t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q)
    );
  }, [tenants, search]);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-bg-subtle">
      {/* Header */}
      <div className="p-6 bg-white border-b border-[#E3E5EC] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#2A3260]/10 text-[#2A3260]">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-text">
              Platform Institutions & Multi-Tenant Registry
            </h1>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            Provision, monitor, and govern collegiate tenants across the platform
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-52 sm:w-64">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-text-secondary pointer-events-none" />
            <input
              type="text"
              placeholder="Search institutions…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-bg-subtle border border-[#E3E5EC] rounded-lg text-text placeholder:text-text-secondary focus:outline-hidden focus:border-[#2A3260]"
            />
          </div>

          <button
            onClick={() => setIsOnboardingModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2A3260] hover:bg-[#1E2548] rounded-lg transition-colors cursor-pointer shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Register New Institution</span>
          </button>
        </div>
      </div>

      {/* Main Scoped Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {error ? (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center gap-3 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : isLoading ? (
          /* Content-matching card skeletons (<400ms Doherty threshold) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-52 rounded-xl bg-white border border-[#E3E5EC] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-neutral-200" />
                      <div className="space-y-1.5">
                        <div className="h-4 w-32 bg-neutral-200 rounded" />
                        <div className="h-3 w-16 bg-neutral-100 rounded" />
                      </div>
                    </div>
                    <div className="h-5 w-16 bg-neutral-200 rounded-full" />
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E3E5EC] space-y-2">
                    <div className="h-3 w-3/4 bg-neutral-100 rounded" />
                    <div className="h-3 w-1/2 bg-neutral-100 rounded" />
                  </div>
                </div>
                <div className="h-8 w-full bg-neutral-100 rounded-lg mt-4" />
              </div>
            ))}
          </div>
        ) : filteredTenants.length === 0 ? (
          tenants.length === 0 ? (
            /* Actionable empty state when zero tenants exist */
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-xl border border-[#E3E5EC]">
              <div className="w-12 h-12 rounded-xl bg-[#2A3260]/10 flex items-center justify-center text-[#2A3260] mb-3">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-text">No institutions registered yet</h3>
              <p className="text-xs text-text-secondary mt-1 max-w-sm">
                Onboard your first collegiate tenant to enable department provisioning and asset custody.
              </p>
              <button
                onClick={() => setIsOnboardingModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2A3260] hover:bg-[#1E2548] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Register First Institution</span>
              </button>
            </div>
          ) : (
            /* Filter empty state */
            <div className="h-48 flex flex-col items-center justify-center text-center p-6 bg-white rounded-xl border border-[#E3E5EC]">
              <p className="text-sm font-medium text-text">
                No institutions matching &ldquo;{search}&rdquo;
              </p>
              <button
                onClick={() => setSearch("")}
                className="mt-2 text-xs text-[#2A3260] hover:underline font-semibold cursor-pointer"
              >
                Clear search filter
              </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTenants.map((tenant) => {
              return (
                <div
                  key={tenant.id}
                  className="flex flex-col justify-between p-5 bg-white rounded-xl border border-[#E3E5EC] shadow-xs hover:border-[#2A3260]/40 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-[#2A3260]/10 flex items-center justify-center text-[#2A3260]">
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-text truncate max-w-45">
                            {tenant.name}
                          </h3>
                          <span className="inline-block text-[11px] font-mono text-text-secondary bg-bg-subtle px-1.5 py-0.5 rounded border border-[#E3E5EC] mt-0.5">
                            {tenant.slug}
                          </span>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Active
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E3E5EC] space-y-1.5 text-xs text-text-secondary">
                      <div className="flex justify-between items-center">
                        <span>Tenant ID:</span>
                        <span
                          className="font-mono text-[10px] text-text truncate max-w-37.5"
                          title={tenant.id}
                        >
                          {tenant.id}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Registered:</span>
                        </span>
                        <span>{new Date(tenant.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-[#E3E5EC]">
                    <Link
                      href={`/users?institution=${tenant.id}`}
                      className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[#2A3260] bg-neutral-50 hover:bg-[#2A3260] hover:text-white border border-[#E3E5EC] rounded-lg transition-colors cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>View & Manage Users</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-Step Onboarding Modal */}
      <TenantOnboardingModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        onSuccess={handleOnboardingSuccess}
      />
    </div>
  );
}
