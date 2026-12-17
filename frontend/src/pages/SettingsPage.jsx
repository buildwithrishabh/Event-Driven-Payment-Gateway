import { useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, Code2, KeyRound, Landmark, Webhook } from "lucide-react";
import PageHeader from "../components/ui/PageHeader.jsx";
import GeneralSettingsSection from "../components/settings/GeneralSettingsSection.jsx";
import BankAccountSettingsSection from "../components/settings/BankAccountSettingsSection.jsx";
import ApiKeysSettingsSection from "../components/settings/ApiKeysSettingsSection.jsx";
import WebhooksSettingsSection from "../components/settings/WebhooksSettingsSection.jsx";
import ApiReferenceSettingsSection from "../components/settings/ApiReferenceSettingsSection.jsx";

const SETTINGS_TABS = [
  { id: "general", label: "General", icon: Building2 },
  { id: "bank", label: "Bank & KYC", icon: Landmark },
  { id: "webhooks", label: "Payment Notifications", icon: Webhook },
  { id: "api-keys", label: "API Keys (Developer)", icon: KeyRound },
  { id: "api-reference", label: "Developer Guide", icon: Code2 },
];

const VALID_TAB_IDS = new Set(SETTINGS_TABS.map((t) => t.id));

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabRefs = useRef([]);

  const rawTab = searchParams.get("tab") || "general";
  const activeTab = VALID_TAB_IDS.has(rawTab) ? rawTab : "general";

  function selectTab(tabId) {
    if (tabId === "general") {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: tabId }, { replace: true });
    }
  }

  function handleTabKeyDown(e, index) {
    let nextIndex = null;
    if (e.key === "ArrowRight") nextIndex = (index + 1) % SETTINGS_TABS.length;
    else if (e.key === "ArrowLeft")
      nextIndex = (index - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = SETTINGS_TABS.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      selectTab(SETTINGS_TABS[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your store profile, payment notifications, and developer integration tools."
      />

      {/* Contextual Settings Navigation Bar */}
      <div className="border-b border-fin-border">
        <nav
          role="tablist"
          aria-label="Settings sections"
          className="-mb-px flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {SETTINGS_TABS.map((tab, index) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`settings-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`settings-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`inline-flex min-h-[44px] sm:min-h-0 shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4338CA]/25 dark:focus-visible:ring-[#6366F1]/30 ${
                  isActive
                    ? "border-[#4338CA] text-fin-primary dark:border-[#6366F1]"
                    : "border-transparent text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isActive ? "text-[#4338CA] dark:text-[#6366F1]" : "text-fin-muted"
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Section Workspace */}
      <div
        id={`settings-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`settings-tab-${activeTab}`}
        className="rounded-xl border border-fin-border bg-fin-card p-5 sm:p-6"
      >
        {activeTab === "general" && (
          <GeneralSettingsSection onNavigateTab={selectTab} />
        )}
        {activeTab === "bank" && <BankAccountSettingsSection />}
        {activeTab === "api-keys" && <ApiKeysSettingsSection />}
        {activeTab === "webhooks" && <WebhooksSettingsSection />}
        {activeTab === "api-reference" && <ApiReferenceSettingsSection />}
      </div>
    </div>
  );
}
